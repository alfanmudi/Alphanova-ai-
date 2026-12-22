import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  RefreshCw,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import type { Language, MediaAttachment } from '../types/chat';
import { prepareMediaAttachment } from '../utils/media';

interface CameraCaptureModalProps {
  open: boolean;
  language: Language;
  onClose: () => void;
  onCapture: (attachment: MediaAttachment) => void;
}

export function CameraCaptureModal({
  open,
  language,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const isSw = language === 'sw';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCaptureRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setErrorMsg(null);
      setPreviewDataUrl(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setErrorMsg(
          isSw
            ? 'Kamera ya moja kwa moja haipatikani kwenye kivinjari hiki. Tumia kitufe cha kamera ya simu hapa chini.'
            : 'Live camera preview is not supported in this browser. Use your device camera button below.'
        );
        return;
      }

      setIsStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg(
            isSw
              ? 'Ruhusa ya kamera imekataliwa. Washa ruhusa ya kamera kwenye kivinjari au tumia kamera ya simu hapa chini.'
              : 'Camera permission was denied. Allow camera access in your browser settings or use the device camera button below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg(
            isSw
              ? 'Hakuna kamera iliyopatikana kwenye kifaa hiki. Unaweza kupakia picha badala yake.'
              : 'No camera was found on this device. You can upload an image file instead.'
          );
        } else {
          setErrorMsg(
            isSw
              ? 'Imeshindwa kufungua kamera ya moja kwa moja. Tumia kitufe cha kamera ya simu hapa chini.'
              : 'Could not start the live camera preview. You can still use your device camera below.'
          );
        }
      } finally {
        setIsStarting(false);
      }
    },
    [isSw, stopCamera]
  );

  useEffect(() => {
    if (open) {
      void startCamera(facingMode);
    } else {
      stopCamera();
      setPreviewDataUrl(null);
      setErrorMsg(null);
    }
    return () => stopCamera();
  }, [open, facingMode, startCamera, stopCamera]);

  if (!open) return null;

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPreviewDataUrl(dataUrl);
    stopCamera();
  };

  const handleConfirmPhoto = () => {
    if (!previewDataUrl) return;
    const commaIdx = previewDataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;
    const approxBytes = Math.round((base64Data.length * 3) / 4);
    onCapture({
      id: `cam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      kind: 'image',
      name: `camera-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes: approxBytes,
      url: previewDataUrl,
      base64Data,
    });
    onClose();
  };

  const handleNativeCapture = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await prepareMediaAttachment(file, language);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    onCapture(res.attachment);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#070E22]/85 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-lg max-h-[94dvh] rounded-t-2xl sm:rounded-2xl bg-[#101B3D] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/12 bg-[#0B1430] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-[#3978F6]" aria-hidden="true" />
            <h2 id="camera-modal-title" className="font-display text-base font-bold">
              {isSw ? 'Kamera' : 'Camera Capture'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isSw ? 'Funga kamera' : 'Close camera'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="relative rounded-xl overflow-hidden bg-[#070E22] border border-white/12 aspect-[4/3] flex items-center justify-center">
            {previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt={isSw ? 'Picha iliyopigwa' : 'Captured photo preview'}
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${errorMsg ? 'hidden' : 'block'}`}
              />
            )}

            {isStarting && !previewDataUrl && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#070E22]/70 text-sm text-slate-200">
                <span>{isSw ? 'Inafungua kamera...' : 'Starting camera...'}</span>
              </div>
            )}

            {errorMsg && !previewDataUrl && (
              <div className="p-5 text-center space-y-3 max-w-xs">
                <AlertCircle className="w-8 h-8 text-amber-300 mx-auto" aria-hidden="true" />
                <p className="text-xs text-slate-200 leading-relaxed">{errorMsg}</p>
              </div>
            )}
          </div>

          <input
            ref={nativeCaptureRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleNativeCapture(e)}
            className="hidden"
          />

          {previewDataUrl ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="min-h-[46px] px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{isSw ? 'Piga Tena' : 'Retake'}</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmPhoto}
                className="min-h-[46px] px-4 rounded-xl bg-[#19BFA5] hover:bg-[#16A690] text-[#071024] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isSw ? 'Tumia Picha' : 'Use Photo'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  aria-label={isSw ? 'Badili kamera' : 'Switch camera'}
                  className="min-h-[46px] px-3.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-2 shrink-0 transition-colors"
                >
                  <SwitchCamera className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
                  <span>{isSw ? 'Badili' : 'Flip'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTakeSnapshot}
                  disabled={Boolean(errorMsg) || isStarting}
                  className="flex-1 min-h-[46px] px-4 rounded-xl alphanova-gradient hover:opacity-95 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-opacity"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>{isSw ? 'Piga Picha' : 'Capture Photo'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => nativeCaptureRef.current?.click()}
                className="w-full min-h-[42px] px-4 rounded-xl border border-white/15 bg-[#16244E] hover:bg-[#1D2F64] text-xs font-medium text-slate-100 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-[#3978F6]" aria-hidden="true" />
                <span>
                  {isSw
                    ? 'Fungua Kamera ya Simu / Chagua Picha'
                    : 'Open Device Camera / Pick Photo'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
