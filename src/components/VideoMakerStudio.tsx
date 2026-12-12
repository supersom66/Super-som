import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Download,
  Film,
  Loader2,
  Lock,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { auth } from '../firebase';
import { renderVideoFromPlan, type VideoPlan } from '../lib/videoRenderer';
import type { PlanTier } from '../types/chat';

interface VideoMakerStudioProps {
  languagePreference: string;
  plan: PlanTier;
  proEntitlementToken?: string | null;
  onOpenSubscription: (reason?: string) => void;
}

const VIDEO_STYLES = [
  'Cosmic Cinematic',
  'Neon Future Grid',
  'Oceanic Waves',
  'Minimalist Editorial',
  'Particle Symphony',
];

const VIDEO_DURATIONS = [
  { seconds: 5, label: '5 Seconds', tag: 'FREE', isPaid: false },
  { seconds: 10, label: '10 Seconds', tag: 'PRO', isPaid: true },
  { seconds: 15, label: '15 Seconds', tag: 'PRO', isPaid: true },
  { seconds: 30, label: '30 Seconds', tag: 'PRO', isPaid: true },
];

export function VideoMakerStudio({
  languagePreference,
  plan,
  proEntitlementToken,
  onOpenSubscription,
}: VideoMakerStudioProps) {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(VIDEO_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [durationSeconds, setDurationSeconds] = useState(5);
  const [includeVoiceover, setIncludeVoiceover] = useState(true);

  const [phase, setPhase] = useState<'idle' | 'planning' | 'rendering'>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [videoPlan, setVideoPlan] = useState<VideoPlan | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [renderedDuration, setRenderedDuration] = useState<number>(5);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleSelectDuration = (seconds: number, isPaid: boolean) => {
    if (isPaid && plan !== 'pro') {
      onOpenSubscription(
        `Short 5-second AI videos are always 100% FREE! To create longer ${seconds}-second HD videos (10s, 15s, 30s), upgrade to Super SOM Pro.`
      );
      return;
    }
    setDurationSeconds(seconds);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || phase !== 'idle') return;

    if (durationSeconds > 5 && plan !== 'pro') {
      onOpenSubscription(
        `Short 5-second AI videos are always 100% FREE. Upgrade to Super SOM Pro to create ${durationSeconds}-second long AI videos.`
      );
      return;
    }

    setError(null);
    setProgress(0);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }

    setPhase('planning');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (durationSeconds > 5 && auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
        if (proEntitlementToken) {
          headers['x-pro-token'] = proEntitlementToken;
        }
      }
      const res = await fetch('/api/video/plan', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          style,
          aspectRatio,
          durationSeconds,
          includeVoiceover,
          languagePreference,
        }),
      });
      const data = (await res.json()) as {
        plan?: VideoPlan;
        voiceoverBase64?: string | null;
        error?: string;
      };

      if (res.status === 402) {
        onOpenSubscription(data.error || 'Real payment confirmation required for long videos (>5s).');
        return;
      }
      if (!res.ok || !data.plan) {
        throw new Error(data.error || 'Failed to generate video storyboard.');
      }

      setVideoPlan(data.plan);
      setPhase('rendering');

      const { url, actualDurationSeconds } = await renderVideoFromPlan({
        plan: data.plan,
        voiceoverBase64: data.voiceoverBase64 ?? null,
        aspectRatio,
        durationSeconds,
        previewCanvas: previewCanvasRef.current,
        onProgress: setProgress,
      });

      setRenderedDuration(actualDurationSeconds);
      setVideoUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate video right now.'
      );
    } finally {
      setPhase('idle');
    }
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Film className="h-4 w-4" />
              <span>5s Video Always FREE · Longer Videos (10s–30s) Paid Pro</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
              AI Video Maker
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Create unlimited 5-second AI motion videos for FREE, or unlock long
              10s–30s cinematic videos with Super SOM Pro.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {plan === 'pro' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-100">
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>Pro · Long Videos Unlocked</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenSubscription(
                    'Short 5-second AI videos are always 100% FREE. Subscribe to Super SOM Pro to unlock Long AI Videos (10s, 15s, 30s)!'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>Unlock Long Videos (10s–30s)</span>
              </button>
            )}
          </div>
        </div>

        {/* Clear Free vs Paid Video Tier Notice */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/25 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-bold text-emerald-300">
                Short Video (5 Seconds) — 100% FREE
              </div>
              <div className="text-[11px] text-slate-300">
                Unlimited 5-second videos with voiceover &amp; HD export at zero cost.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (plan !== 'pro') {
                onOpenSubscription(
                  'Upgrade to Super SOM Pro to unlock Long AI Videos (10s, 15s, and 30s HD).'
                );
              }
            }}
            className="flex items-center gap-3 rounded-2xl border border-indigo-400/25 bg-indigo-950/30 px-4 py-3 text-left transition-colors hover:border-indigo-400/45"
          >
            {plan === 'pro' ? (
              <Crown className="h-5 w-5 shrink-0 text-amber-300" />
            ) : (
              <Lock className="h-5 w-5 shrink-0 text-amber-300" />
            )}
            <div>
              <div className="text-xs font-bold text-indigo-200">
                Long Video (10s / 15s / 30s) — {plan === 'pro' ? 'Unlocked' : 'Paid Pro'}
              </div>
              <div className="text-[11px] text-slate-300">
                {plan === 'pro'
                  ? 'All extended multi-scene HD durations active on your Pro plan.'
                  : 'Pay safely using your country’s local payment methods — auto-settled.'}
              </div>
            </div>
          </button>
        </div>

        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
        >
          <div>
            <label
              htmlFor="video-prompt"
              className="mb-2 block text-xs font-medium text-slate-300"
            >
              Video prompt
            </label>
            <textarea
              id="video-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. A journey through the Rings of Saturn at twilight with glowing cosmic stars..."
              className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
            />
          </div>

          {/* Duration selector: 5s FREE vs 10s/15s/30s PAID */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Video Duration (5s Free · Longer Paid)
              </span>
              <span className="font-mono text-[11px] text-emerald-300">
                Selected: {durationSeconds}s {durationSeconds <= 5 ? '(FREE)' : '(PRO)'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {VIDEO_DURATIONS.map((opt) => {
                const locked = opt.isPaid && plan !== 'pro';
                const selected = durationSeconds === opt.seconds;
                return (
                  <button
                    key={opt.seconds}
                    type="button"
                    onClick={() => handleSelectDuration(opt.seconds, opt.isPaid)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
                      selected
                        ? 'border-emerald-400 bg-emerald-500/15 text-white ring-1 ring-emerald-400/40'
                        : locked
                          ? 'border-amber-400/25 bg-[#070B1E] text-slate-300 hover:border-amber-400/50'
                          : 'border-indigo-400/20 bg-[#070B1E] text-slate-200 hover:border-indigo-400/45'
                    }`}
                  >
                    <span className="text-xs font-semibold">{opt.label}</span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        PAY
                      </span>
                    ) : (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          opt.isPaid
                            ? 'bg-indigo-500/25 text-indigo-200'
                            : 'bg-emerald-500/25 text-emerald-300'
                        }`}
                      >
                        {opt.tag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="video-style"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Visual style
              </label>
              <select
                id="video-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
              >
                {VIDEO_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="video-aspect"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Aspect ratio
              </label>
              <select
                id="video-aspect"
                value={aspectRatio}
                onChange={(e) =>
                  setAspectRatio(e.target.value === '9:16' ? '9:16' : '16:9')
                }
                className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Vertical</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setIncludeVoiceover((v) => !v)}
                aria-pressed={includeVoiceover}
                className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors ${
                  includeVoiceover
                    ? 'border-violet-400/40 bg-violet-500/20 text-violet-100'
                    : 'border-indigo-400/20 bg-[#070B1E] text-slate-400'
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0" />
                <span>Voiceover {includeVoiceover ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              {durationSeconds <= 5
                ? 'Creating 5-second Short Video · 100% FREE'
                : `Creating ${durationSeconds}-second Long Video · Super SOM Pro`}
            </span>
            <button
              type="submit"
              disabled={phase !== 'idle' || !prompt.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {phase !== 'idle' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {phase === 'planning'
                      ? 'Directing scenes...'
                      : `Rendering ${durationSeconds}s video (${progress}%)...`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    Create {durationSeconds}s Video {durationSeconds <= 5 ? '(Free)' : ''}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>

        <div className={phase === 'rendering' ? 'block' : 'hidden'}>
          <div className="rounded-3xl border border-indigo-400/20 bg-[#0A0F26] p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
              <span>Rendering live preview...</span>
              <span className="font-mono tabular-nums">{progress}%</span>
            </div>
            <canvas
              ref={previewCanvasRef}
              className="mx-auto max-h-[420px] w-auto rounded-2xl border border-indigo-400/20"
            />
          </div>
        </div>

        {videoUrl && videoPlan && (
          <div className="space-y-4 rounded-3xl border border-indigo-400/25 bg-[#0D132E]/90 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {videoPlan.title}
                </h2>
                <p className="text-xs text-slate-400">
                  {aspectRatio} · {renderedDuration}s · {videoPlan.scenes.length} scenes · WebM Video
                </p>
              </div>
              <a
                href={videoUrl}
                download={`${videoPlan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-video'}.webm`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/30"
              >
                <Download className="h-4 w-4" />
                <span>Download Video</span>
              </a>
            </div>

            <video
              src={videoUrl}
              controls
              playsInline
              className="mx-auto max-h-[460px] w-full rounded-2xl border border-indigo-400/20 bg-black"
            />

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
              {videoPlan.scenes.map((scene, idx) => (
                <div
                  key={`${scene.heading}-${idx}`}
                  className="rounded-2xl border border-indigo-400/15 bg-[#080C22] p-3.5"
                >
                  <div className="text-xs font-medium text-indigo-300">
                    Scene {idx + 1} · {scene.mood}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">
                    {scene.heading}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {scene.caption}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
