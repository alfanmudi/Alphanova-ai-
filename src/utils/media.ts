import type { Language, MediaAttachment, MediaKind } from '../types/chat';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const;

export const ACCEPTED_IMAGE_ATTR = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
export const ACCEPTED_VIDEO_ATTR = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';
export const ACCEPTED_TEXT_FILE_ATTR =
  '.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.xml,.sql,.log,.yml,.yaml,text/plain,text/markdown,text/csv,application/json';
export const ACCEPTED_MEDIA_ATTR = `${ACCEPTED_IMAGE_ATTR},${ACCEPTED_VIDEO_ATTR},${ACCEPTED_TEXT_FILE_ATTR}`;

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_TEXT_FILE_SIZE_BYTES = 512 * 1024; // 512 KB
export const MAX_TEXT_CONTENT_CHARS = 24_000;

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  js: 'text/javascript',
  jsx: 'text/javascript',
  ts: 'text/typescript',
  tsx: 'text/typescript',
  py: 'text/x-python',
  html: 'text/html',
  css: 'text/css',
  xml: 'application/xml',
  sql: 'text/sql',
  log: 'text/plain',
  yml: 'text/yaml',
  yaml: 'text/yaml',
};

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'csv',
  'json',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'html',
  'css',
  'xml',
  'sql',
  'log',
  'yml',
  'yaml',
]);

export function resolveMediaType(file: File): { kind: MediaKind; mimeType: string } | null {
  const rawType = (file.type || '').toLowerCase().trim();
  const normalizedType = rawType === 'image/jpg' ? 'image/jpeg' : rawType;

  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedType)) {
    return { kind: 'image', mimeType: normalizedType };
  }
  if ((ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(normalizedType)) {
    return { kind: 'video', mimeType: normalizedType };
  }

  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx !== -1 ? file.name.slice(dotIdx + 1).toLowerCase() : '';

  if (
    normalizedType.startsWith('text/') ||
    normalizedType === 'application/json' ||
    normalizedType === 'application/xml' ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    return { kind: 'file', mimeType: normalizedType || EXT_TO_MIME[ext] || 'text/plain' };
  }

  if (ext && EXT_TO_MIME[ext]) {
    const mapped = EXT_TO_MIME[ext];
    return {
      kind: mapped.startsWith('image/') ? 'image' : mapped.startsWith('video/') ? 'video' : 'file',
      mimeType: mapped,
    };
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read failed.'));
    reader.readAsDataURL(file);
  });
}

function readAsText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read text file.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read failed.'));
    reader.readAsText(file);
  });
}

function extractBase64(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

async function optimizeImageIfNeeded(
  file: File,
  mimeType: string
): Promise<{ dataUrl: string; finalMime: string }> {
  const originalDataUrl = await readAsDataUrl(file);
  if (file.size <= 1.8 * 1024 * 1024) {
    return { dataUrl: originalDataUrl, finalMime: mimeType };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale >= 1 && file.size <= 3.5 * 1024 * 1024) {
        resolve({ dataUrl: originalDataUrl, finalMime: mimeType });
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: originalDataUrl, finalMime: mimeType });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const targetMime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressed = canvas.toDataURL(targetMime, 0.88);
      resolve({
        dataUrl: compressed.length < originalDataUrl.length ? compressed : originalDataUrl,
        finalMime: compressed.length < originalDataUrl.length ? targetMime : mimeType,
      });
    };
    img.onerror = () => resolve({ dataUrl: originalDataUrl, finalMime: mimeType });
    img.src = originalDataUrl;
  });
}

export async function prepareMediaAttachment(
  file: File,
  language: Language
): Promise<{ ok: true; attachment: MediaAttachment } | { ok: false; error: string }> {
  const resolved = resolveMediaType(file);
  if (!resolved) {
    return {
      ok: false,
      error:
        language === 'sw'
          ? 'Aina hii ya faili haiungwi mkono bado. Tumia picha (JPG, PNG, WEBP), video (MP4, MOV, WEBM), au faili za maandishi (.txt, .md, .csv, .json, code).'
          : 'This file type is not supported yet. Please upload images (JPG, PNG, WEBP), videos (MP4, MOV, WEBM), or text/code files (.txt, .md, .csv, .json, code).',
    };
  }

  if (resolved.kind === 'image' && file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      ok: false,
      error:
        language === 'sw'
          ? `Picha "${file.name}" ni kubwa mno (${formatFileSize(file.size)}). Kikomo ni MB 10.`
          : `Image "${file.name}" is too large (${formatFileSize(file.size)}). Maximum allowed size is 10 MB.`,
    };
  }

  if (resolved.kind === 'video' && file.size > MAX_VIDEO_SIZE_BYTES) {
    return {
      ok: false,
      error:
        language === 'sw'
          ? `Video "${file.name}" ni kubwa mno (${formatFileSize(file.size)}). Kikomo ni MB 20.`
          : `Video "${file.name}" is too large (${formatFileSize(file.size)}). Maximum allowed size is 20 MB.`,
    };
  }

  if (resolved.kind === 'file' && file.size > MAX_TEXT_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error:
        language === 'sw'
          ? `Faili "${file.name}" ni kubwa mno (${formatFileSize(file.size)}). Kikomo cha faili ya maandishi ni KB 512.`
          : `Text file "${file.name}" is too large (${formatFileSize(file.size)}). Maximum text file size is 512 KB.`,
    };
  }

  try {
    if (resolved.kind === 'image') {
      const { dataUrl, finalMime } = await optimizeImageIfNeeded(file, resolved.mimeType);
      return {
        ok: true,
        attachment: {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          kind: 'image',
          name: file.name,
          mimeType: finalMime,
          sizeBytes: file.size,
          url: dataUrl,
          base64Data: extractBase64(dataUrl),
        },
      };
    }

    if (resolved.kind === 'file') {
      const rawText = await readAsText(file);
      return {
        ok: true,
        attachment: {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          kind: 'file',
          name: file.name,
          mimeType: resolved.mimeType,
          sizeBytes: file.size,
          textContent: rawText.slice(0, MAX_TEXT_CONTENT_CHARS),
        },
      };
    }

    const dataUrl = await readAsDataUrl(file);
    return {
      ok: true,
      attachment: {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        kind: 'video',
        name: file.name,
        mimeType: resolved.mimeType,
        sizeBytes: file.size,
        url: dataUrl,
        base64Data: extractBase64(dataUrl),
      },
    };
  } catch {
    return {
      ok: false,
      error:
        language === 'sw'
          ? 'Imeshindwa kusoma faili hilo. Tafadhali jaribu faili jingine.'
          : 'Could not read that file. Please try selecting another file.',
    };
  }
}

export function downloadMediaUrl(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'alphanova-media';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
