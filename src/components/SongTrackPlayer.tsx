import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Disc3,
  Download,
  Loader2,
  Music2,
  Pause,
  Play,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { synthesizeMusicToWav } from '../lib/musicSynth';
import { renderSongCoverImageUrl } from '../lib/songCover';
import type { SongTrackData } from '../types/chat';

interface SongTrackPlayerProps {
  track: SongTrackData;
  onUpdateAudioUrl?: (audioUrl: string, durationSeconds?: number) => void;
  onUpdateCoverUrl?: (coverUrl: string) => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SongTrackPlayer({
  track,
  onUpdateAudioUrl,
  onUpdateCoverUrl,
}: SongTrackPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.durationSeconds || 166);
  const [showLyrics, setShowLyrics] = useState(true);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | undefined>(track.audioUrl);
  const [localCoverUrl, setLocalCoverUrl] = useState<string | undefined>(track.coverImageUrl);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    if (track.audioUrl) {
      setLocalAudioUrl(track.audioUrl);
    }
  }, [track.audioUrl]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    if (track.coverImageUrl) {
      setLocalCoverUrl(track.coverImageUrl);
      setCoverFailed(false);
    } else if (track.status === 'ready' && !localCoverUrl) {
      let cancelled = false;
      void renderSongCoverImageUrl(undefined, track.mood).then((url) => {
        if (!cancelled) {
          setLocalCoverUrl(url);
          onUpdateCoverUrl?.(url);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [localCoverUrl, onUpdateCoverUrl, track.coverImageUrl, track.mood, track.status]);

  useEffect(() => {
    if (track.durationSeconds && track.durationSeconds > 0) {
      setDuration(track.durationSeconds);
    }
  }, [track.durationSeconds]);

  // Split playable lyrics lines (excluding [Verse]/[Chorus] labels) for live sync
  const singableLines = useMemo(() => {
    return (track.lyrics || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));
  }, [track.lyrics]);

  const activeLyricIndex = useMemo(() => {
    if (singableLines.length === 0 || duration <= 0) return -1;
    if (currentTime < 2) return 0;
    const activeWindow = Math.max(1, duration - 5);
    const ratio = Math.min(0.999, Math.max(0, (currentTime - 2) / activeWindow));
    return Math.min(singableLines.length - 1, Math.floor(ratio * singableLines.length));
  }, [currentTime, duration, singableLines.length]);

  const activeLyricLine =
    activeLyricIndex >= 0 ? singableLines[activeLyricIndex] : '';

  const ensureAudioReady = async (): Promise<string | null> => {
    if (localAudioUrl) return localAudioUrl;
    if (!track.score) return null;
    setIsPreparingAudio(true);
    try {
      const { url, durationSeconds } = await synthesizeMusicToWav(
        {
          title: track.title,
          genre: track.genre || track.mood,
          scale: track.mood,
          bpm: track.score.bpm,
          instrumentLead: track.score.instrumentLead,
          drumStyle: track.score.drumStyle,
          lyrics: track.lyrics,
          chords: track.score.chords,
          melody: track.score.melody,
          bassline: track.score.bassline,
        },
        track.durationSeconds || 166
      );
      setLocalAudioUrl(url);
      onUpdateAudioUrl?.(url, Math.round(durationSeconds));
      return url;
    } catch {
      return null;
    } finally {
      setIsPreparingAudio(false);
    }
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    let playableSrc = localAudioUrl;
    if (!playableSrc) {
      playableSrc = (await ensureAudioReady()) ?? undefined;
      if (playableSrc && audio) {
        audio.src = playableSrc;
      }
    }
    if (!playableSrc) return;

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextSec;
    setCurrentTime(nextSec);
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleShare = async () => {
    const shareText = `${track.title}${track.mood ? ` (${track.mood})` : ''}\n\n${track.lyrics}\n\nCreated with Super SOM`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (localAudioUrl && typeof navigator.canShare === 'function') {
          const blob = await fetch(localAudioUrl).then((r) => r.blob());
          const file = new File(
            [blob],
            `${track.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'super-som-track'}.wav`,
            { type: blob.type || 'audio/wav' }
          );
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: track.title,
              text: `${track.title} — Created on Super SOM`,
              files: [file],
            });
            return;
          }
        }
        await navigator.share({
          title: track.title,
          text: shareText,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to share menu
      }
    }
    setIsShareOpen((prev) => !prev);
  };

  const handleCopySong = async () => {
    const shareText = `${track.title}${track.mood ? ` (${track.mood})` : ''}\n\n${track.lyrics}\n\nCreated with Super SOM`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadAudio = async () => {
    const url = await ensureAudioReady();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'super-som-song'}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (track.status === 'generating') {
    return (
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-indigo-400/25 bg-[#0B112B] p-5 shadow-lg shadow-indigo-950/50">
        <div className="flex items-center gap-4">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15">
            <Disc3 className="h-6 w-6 animate-spin text-indigo-300" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-violet-300 shrink-0" />
              <h3 className="font-display text-base font-semibold text-white">
                Generating your track
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Composing {track.mood.toLowerCase()} lyrics, music, vocals, and cover art...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (track.status === 'error') {
    return (
      <div className="w-full max-w-xl rounded-2xl border border-rose-400/30 bg-rose-950/30 p-4 text-sm text-rose-200">
        {track.error || 'Could not generate your song track right now. Please try again.'}
      </div>
    );
  }

  const effectiveDuration = Math.max(duration || 166, currentTime || 0);
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;

  return (
    <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-indigo-400/25 bg-[#0A0F27] shadow-xl shadow-black/50">
      <audio
        ref={audioRef}
        src={localAudioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Video Player Cover Stage */}
      <div className="relative aspect-video w-full overflow-hidden bg-[#06091A]">
        {localCoverUrl && !coverFailed ? (
          <img
            src={localCoverUrl}
            alt={`${track.title} cover art`}
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className={`h-full w-full object-cover transition-transform duration-700 ease-out motion-reduce:transform-none ${
              isPlaying ? 'scale-105' : 'scale-100'
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#12193f] via-[#1f1c54] to-[#0b0f26]">
            <Music2 className="h-14 w-14 text-indigo-300/60" />
          </div>
        )}

        {/* Measured Contrast Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/30" />

        {/* Top Song Title & Quiet Unboxed Metadata */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-semibold text-white drop-shadow sm:text-xl">
              {track.title}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-200/90">
              <span>{track.mood}</span>
              <span aria-hidden="true">·</span>
              <span>{track.genre || 'Super SOM Music'}</span>
              {track.language && track.language !== 'Auto-detect' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{track.language}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label="Share song"
            title="Share song"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/20 bg-black/45 px-3 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <span>Share</span>
          </button>
        </div>

        {/* Center Play/Pause Overlay Button */}
        <div className="absolute inset-0 flex items-center justify-center">
          <button
            type="button"
            onClick={() => void togglePlay()}
            disabled={isPreparingAudio}
            aria-label={isPlaying ? 'Pause song' : 'Play song'}
            className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white shadow-xl backdrop-blur-md transition-transform hover:scale-105 hover:bg-indigo-600/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            {isPreparingAudio ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-6 w-6 fill-current" />
            ) : (
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            )}
          </button>
        </div>

        {/* Bottom Live Lyric Caption & Animated Equalizer */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
          <div className="min-w-0 flex-1">
            {activeLyricLine && (
              <p className="line-clamp-2 text-sm font-medium leading-snug text-white drop-shadow">
                {activeLyricLine}
              </p>
            )}
          </div>
          {isPlaying && (
            <div className="flex h-5 items-end gap-1 shrink-0" aria-hidden="true">
              {[0, 1.4, 2.7, 4.1].map((phase, idx) => {
                const heightPx = Math.round(
                  6 + Math.abs(Math.sin(currentTime * 5 + phase)) * 14
                );
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPx}px` }}
                    className="w-1 rounded-full bg-indigo-300 transition-[height] duration-150"
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Player Scrubber & Transport Controls */}
      <div className="space-y-2.5 border-t border-indigo-400/15 bg-[#0D1330] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            aria-label="Seek song position"
            min={0}
            max={Math.max(1, effectiveDuration)}
            step={0.5}
            value={Math.min(currentTime, effectiveDuration)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, #6366f1 ${progressPct}%, rgba(99, 102, 241, 0.22) ${progressPct}%)`,
            }}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-indigo-400"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void togglePlay()}
              disabled={isPreparingAudio}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap shrink-0"
            >
              {isPreparingAudio ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <span
              className="font-mono text-xs tabular-nums text-slate-200 whitespace-nowrap"
              aria-label="Song timer"
            >
              {formatClock(currentTime)} / {formatClock(effectiveDuration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute song' : 'Mute song'}
              title={isMuted ? 'Unmute' : 'Mute'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/20 bg-[#080C22] text-slate-300 transition-colors hover:text-white"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadAudio()}
              aria-label="Download audio"
              title="Download audio track"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/20 bg-[#080C22] text-slate-300 transition-colors hover:text-white"
            >
              <Download className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowLyrics((v) => !v)}
              aria-expanded={showLyrics}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-indigo-400/20 bg-[#080C22] px-3 text-xs font-medium text-slate-200 transition-colors hover:text-white whitespace-nowrap"
            >
              <span>Lyrics</span>
              {showLyrics ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {isShareOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-indigo-400/15 pt-2.5">
            <button
              type="button"
              onClick={() => void handleCopySong()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs font-medium text-slate-100 hover:bg-indigo-500/20 whitespace-nowrap"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied song &amp; lyrics</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy song &amp; lyrics</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadAudio()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs font-medium text-slate-100 hover:bg-indigo-500/20 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save Audio (.wav)</span>
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Song Lyrics */}
      {showLyrics && track.lyrics && (
        <div className="border-t border-indigo-400/15 bg-[#080C22]/90 px-4 py-3.5">
          <div className="mb-2 text-xs font-semibold text-slate-300">Lyrics</div>
          <div className="fita-scroll max-h-64 space-y-1 overflow-y-auto pr-1 text-[13px] leading-relaxed text-slate-200">
            {track.lyrics.split('\n').map((line, i) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return <div key={i} className="h-2" />;
              }
              if (/^\[.*\]$/.test(trimmed)) {
                return (
                  <div
                    key={i}
                    className="pt-1.5 text-[11px] font-semibold text-indigo-300"
                  >
                    {trimmed.replace(/^\[|\]$/g, '')}
                  </div>
                );
              }
              const isHighlighted =
                isPlaying && activeLyricLine && trimmed === activeLyricLine;
              return (
                <p
                  key={i}
                  className={
                    isHighlighted
                      ? 'font-semibold text-white'
                      : 'text-slate-300'
                  }
                >
                  {trimmed}
                </p>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
