import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { ChatImage } from '../types/chat';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptureImage: (image: ChatImage) => void;
}

export function CameraCaptureModal({
  isOpen,
  onClose,
  onCaptureImage,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isStarting, setIsStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      stopStream();
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setError('Live camera preview is unavailable here. Use Take Photo below.');
        return;
      }

      setIsStarting(true);
      setError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);
      } catch {
        setError(
          'Could not access live camera. You can allow camera permission or pick a photo directly below.'
        );
      } finally {
        if (!cancelled) setIsStarting(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, isOpen]);

  if (!isOpen) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return;

    onCaptureImage({
      mimeType: 'image/jpeg',
      data: dataUrl.slice(commaIdx + 1),
      previewUrl: dataUrl,
      name: `camera-${Date.now()}.jpg`,
    });
    stopStream();
    onClose();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return;
      onCaptureImage({
        mimeType: file.type || 'image/jpeg',
        data: result.slice(commaIdx + 1),
        previewUrl: result,
        name: file.name || `camera-${Date.now()}.jpg`,
      });
      stopStream();
      onClose();
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supersom-camera-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-400/25 bg-[#0A0F26] shadow-2xl shadow-indigo-950/80">
        <div className="flex items-center justify-between border-b border-indigo-400/15 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Camera className="h-5 w-5 text-emerald-400" />
            <h2 id="supersom-camera-title" className="font-display text-lg font-semibold text-white">
              Camera Capture
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-indigo-500/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#050817]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraReady ? 'block' : 'hidden'}`}
            />
            {isStarting && (
              <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                <span>Starting camera...</span>
              </div>
            )}
            {!isStarting && !cameraReady && (
              <div className="flex flex-col items-center gap-2 px-6 text-center text-xs text-slate-400">
                <Camera className="h-8 w-8 text-slate-500" />
                <span>{error || 'Camera preview inactive'}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-950/25 px-3 py-2 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{error}</span>
            </div>
          )}

          <input
            ref={fallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFallbackFile}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) =>
                    prev === 'user' ? 'environment' : 'user'
                  )
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-400/20 bg-[#0E1433] px-3.5 text-xs font-medium text-slate-200 hover:border-indigo-400/45 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Flip</span>
              </button>

              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-400/20 bg-[#0E1433] px-3.5 text-xs font-medium text-slate-200 hover:border-indigo-400/45 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Device Camera / Photo</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCapture}
              disabled={!cameraReady}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>Capture Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
