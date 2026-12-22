export type VoiceProfileId = 'tz_warm' | 'tz_sanifu' | 'en_global';

export interface VoiceProfileMeta {
  id: VoiceProfileId;
  labelEn: string;
  labelSw: string;
  badgeEn: string;
  badgeSw: string;
  descriptionEn: string;
  descriptionSw: string;
  language: 'sw' | 'en';
}

export const VOICE_PROFILES: Record<VoiceProfileId, VoiceProfileMeta> = {
  tz_warm: {
    id: 'tz_warm',
    labelEn: 'Kiswahili (TZ Natural)',
    labelSw: 'Kiswahili (TZ Asili)',
    badgeEn: 'KISWAHILI (TZ) ACTIVATED',
    badgeSw: 'KISWAHILI (TZ) IMEWASHWA',
    descriptionEn: 'Warm conversational Tanzanian Swahili rhythm, relatable & lively.',
    descriptionSw: 'Lafudhi laini ya Kitanzania, ya kirafiki, asili na yenye uchangamfu.',
    language: 'sw',
  },
  tz_sanifu: {
    id: 'tz_sanifu',
    labelEn: 'Kiswahili Sanifu',
    labelSw: 'Kiswahili Sanifu',
    badgeEn: 'SANIFU PROFILE READY',
    badgeSw: 'SANIFU IMEWASHWA',
    descriptionEn: 'Polished formal Tanzanian Swahili for business, school & reports.',
    descriptionSw: 'Kiswahili rasmi na fasaha kwa biashara, shule na taarifa.',
    language: 'sw',
  },
  en_global: {
    id: 'en_global',
    labelEn: 'English (Clear)',
    labelSw: 'Kiingereza (Safi)',
    badgeEn: 'ENGLISH PROFILE READY',
    badgeSw: 'KIINGEREZA KIMEWASHWA',
    descriptionEn: 'Clear, natural, calm English speaking voice.',
    descriptionSw: 'Sauti safi, tulivu na inayoeleweka ya Kiingereza.',
    language: 'en',
  },
};

export const VOICE_PROFILE_LIST: VoiceProfileMeta[] = [
  VOICE_PROFILES.tz_warm,
  VOICE_PROFILES.tz_sanifu,
  VOICE_PROFILES.en_global,
];

export type ScanPlatformId = 'instagram' | 'tiktok' | 'facebook' | 'linkedin' | 'youtube';

export const SCAN_PLATFORMS: Array<{
  id: ScanPlatformId;
  label: string;
  accent: string;
  shortCode: string;
}> = [
  { id: 'instagram', label: 'Instagram', accent: 'from-pink-500 via-rose-500 to-amber-400', shortCode: 'IG' },
  { id: 'tiktok', label: 'TikTok', accent: 'from-cyan-400 via-slate-900 to-rose-500', shortCode: 'TT' },
  { id: 'facebook', label: 'Facebook', accent: 'from-blue-600 to-blue-400', shortCode: 'FB' },
  { id: 'linkedin', label: 'LinkedIn', accent: 'from-sky-700 to-sky-500', shortCode: 'in' },
  { id: 'youtube', label: 'YouTube', accent: 'from-red-600 to-red-500', shortCode: 'YT' },
];

export interface PlatformScanInput {
  platform: ScanPlatformId;
  likes: number;
  rawComments: string;
}

export interface PlatformScanSummary {
  platform: ScanPlatformId;
  label: string;
  status: 'scanned' | 'no_data';
  commentCount: number;
  likes: number;
  comments: string[];
}

export interface TotalScanSummary {
  totalLikes: number;
  totalComments: number;
  scannedPlatforms: number;
  missingPlatforms: number;
  platforms: PlatformScanSummary[];
}

const MAX_COMMENTS_PER_PLATFORM = 60;
const MAX_COMMENT_LENGTH = 280;

/**
 * Parse raw newline-separated comments pasted from social apps.
 * Cleans bullet markers and blank lines without inventing fake comments.
 */
export function parsePastedComments(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const cleaned: string[] = [];
  for (const line of lines) {
    const trimmed = line
      .replace(/^\s*[-*•\d.)]+\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (trimmed.length >= 2) {
      cleaned.push(trimmed.slice(0, MAX_COMMENT_LENGTH));
      if (cleaned.length >= MAX_COMMENTS_PER_PLATFORM) break;
    }
  }
  return cleaned;
}

/**
 * Compute real totals across user-provided platform inputs, honestly marking
 * empty platforms as `no_data` (never generating fake engagement counts).
 */
export function computePlatformScanSummary(inputs: PlatformScanInput[]): TotalScanSummary {
  let totalLikes = 0;
  let totalComments = 0;
  let scannedPlatforms = 0;
  let missingPlatforms = 0;

  const platforms: PlatformScanSummary[] = inputs.map((item) => {
    const meta = SCAN_PLATFORMS.find((p) => p.id === item.platform);
    const label = meta?.label ?? item.platform;
    const safeLikes =
      Number.isFinite(item.likes) && item.likes > 0 ? Math.min(100_000_000, Math.floor(item.likes)) : 0;
    const comments = parsePastedComments(item.rawComments);
    const hasData = comments.length > 0 || safeLikes > 0;

    if (hasData) {
      scannedPlatforms += 1;
      totalLikes += safeLikes;
      totalComments += comments.length;
    } else {
      missingPlatforms += 1;
    }

    return {
      platform: item.platform,
      label,
      status: hasData ? 'scanned' : 'no_data',
      commentCount: comments.length,
      likes: safeLikes,
      comments,
    };
  });

  return {
    totalLikes,
    totalComments,
    scannedPlatforms,
    missingPlatforms,
    platforms,
  };
}

/**
 * Detect conversational wake-word greetings for hands-free voice entry.
 */
export function detectWakeWord(transcript: string): boolean {
  const cleaned = transcript.trim().toLowerCase();
  if (!cleaned) return false;
  return /\b(hey|hi|hello|habari|mambo|ok|okay|sawa)\s+alphanova\b/i.test(cleaned) ||
    /^alphanova\b/i.test(cleaned);
}

export type TutorSubject = 'math' | 'science' | 'english' | 'kiswahili' | 'coding' | 'general';

/**
 * Identify study/homework tutor subject from a bilingual student message.
 */
export function detectTutorSubject(text: string): TutorSubject {
  const lower = text.trim().toLowerCase();
  if (/\b(math|hesabu|algebra|geometry|fraction|equation|hisabati|namba|sehemu|milinganyo)\b/.test(lower)) {
    return 'math';
  }
  if (/\b(science|sayansi|physics|chemistry|biology|fizikia|kemia|biolojia|atom|cell)\b/.test(lower)) {
    return 'science';
  }
  if (/\b(english|kiingereza|grammar|essay|vocabulary|sarufi ya kiingereza|tense)\b/.test(lower)) {
    return 'english';
  }
  if (/\b(kiswahili|swahili|insha|fasihi|sarufi|methali|nahau|ngeli)\b/.test(lower)) {
    return 'kiswahili';
  }
  if (/\b(code|coding|program|python|javascript|html|css|kodi|tehama|react|api)\b/.test(lower)) {
    return 'coding';
  }
  return 'general';
}

export function resolveDefaultVoiceProfile(language: 'en' | 'sw'): VoiceProfileId {
  return language === 'sw' ? 'tz_warm' : 'en_global';
}
