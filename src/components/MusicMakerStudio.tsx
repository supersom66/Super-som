import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Download,
  Loader2,
  Lock,
  Mic,
  Music,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import { synthesizeMusicToWav, type MusicScore } from '../lib/musicSynth';
import {
  SUPPORTED_LANGUAGES,
  getLanguageVoiceLabel,
  type FitaVoiceName,
  type PlanTier,
  type VoiceGender,
} from '../types/chat';

interface MusicMakerStudioProps {
  languagePreference: string;
  voiceGender: VoiceGender;
  voiceName: FitaVoiceName;
  plan: PlanTier;
  proEntitlementToken?: string | null;
  onChangeLanguage: (language: string) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onOpenSubscription: (reason?: string) => void;
}

const GENRES = [
  'Ambient Electronic',
  'Synthwave & Retro',
  'Lo-Fi Chill',
  'Cinematic Orchestral',
  'Afrobeats Groove',
  'Acoustic Pop',
];

const MOODS = [
  'Dreamy & Cosmic',
  'Uplifting & Energetic',
  'Calm Focus',
  'Epic & Dramatic',
  'Warm & Nostalgic',
];

const VOCAL_STYLES = [
  'Melodic Pop & Ballad',
  'Operatic & Soulful',
  'Acoustic Serenade',
  'Upbeat Rhythm & Dance',
  'Traditional Folk & Ghazal',
  'Spiritual & Devotional',
  'Hip-Hop / Rap Flow',
];

const VOICES = [
  { id: 'Auto', label: 'Auto (Language-matched intelligent voice)' },
  { id: 'Charon', label: 'Charon — Deep & Warm (Male)' },
  { id: 'Aoede', label: 'Aoede — Warm & Graceful (Female)' },
  { id: 'Puck', label: 'Puck — Expressive & Bright (Male)' },
  { id: 'Leda', label: 'Leda — Sweet & Melodic (Female)' },
  { id: 'Fenrir', label: 'Fenrir — Crisp & Energetic (Male)' },
  { id: 'Kore', label: 'Kore — Clear & Smooth (Female)' },
];

const MUSIC_DURATIONS = [
  { seconds: 30, label: '30 Seconds', tag: 'FREE', isPaid: false },
  { seconds: 60, label: '60 Seconds', tag: 'PRO', isPaid: true },
  { seconds: 90, label: '90 Seconds', tag: 'PRO', isPaid: true },
  { seconds: 120, label: '120 Seconds', tag: 'PRO', isPaid: true },
];

const FREE_LYRICS_CHAR_LIMIT = 450;

export function MusicMakerStudio({
  languagePreference,
  voiceGender,
  voiceName,
  plan,
  proEntitlementToken,
  onChangeLanguage,
  onChangeVoiceGender,
  onOpenSubscription,
}: MusicMakerStudioProps) {
  const [activeTab, setActiveTab] = useState<'sing' | 'compose'>('sing');
  const [durationSeconds, setDurationSeconds] = useState(30);

  // Compose state
  const [prompt, setPrompt] = useState('');
  const [genre, setGenre] = useState(GENRES[0]);
  const [mood, setMood] = useState(MOODS[0]);
  const [includeLyrics, setIncludeLyrics] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<MusicScore | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [generatedDuration, setGeneratedDuration] = useState<number>(30);

  // Sing Song Maker state
  const [songTitle, setSongTitle] = useState('');
  const [songLyrics, setSongLyrics] = useState('');
  const [vocalStyle, setVocalStyle] = useState(VOCAL_STYLES[0]);
  const [selectedVoice, setSelectedVoice] = useState('Auto');
  const [isSinging, setIsSinging] = useState(false);
  const [singError, setSingError] = useState<string | null>(null);
  const [singResult, setSingResult] = useState<{
    title: string;
    lyrics: string;
    audioUrl: string;
    voiceName: string;
    durationTier: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      if (singResult?.audioUrl) URL.revokeObjectURL(singResult.audioUrl);
    };
  }, [singResult]);

  const handleSelectDuration = (seconds: number, isPaid: boolean) => {
    if (isPaid && plan !== 'pro') {
      onOpenSubscription(
        `Short 30-second AI Music & Songs are always 100% FREE! To create longer ${seconds}-second tracks (60s, 90s, 120s), upgrade to Super SOM Pro.`
      );
      return;
    }
    setDurationSeconds(seconds);
  };

  const handleCompose = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;

    if (durationSeconds > 30 && plan !== 'pro') {
      onOpenSubscription(
        `Short 30-second AI Music is always 100% FREE. Upgrade to Super SOM Pro for longer ${durationSeconds}-second tracks.`
      );
      return;
    }

    setError(null);
    setIsGenerating(true);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      if (durationSeconds > 30 && proEntitlementToken) {
        headers['x-pro-token'] = proEntitlementToken;
      }
      const res = await fetch('/api/music/compose', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          genre,
          mood,
          includeLyrics,
          durationSeconds,
          languagePreference,
        }),
      });
      const data = (await res.json()) as {
        score?: MusicScore;
        error?: string;
      };
      if (res.status === 402) {
        onOpenSubscription(data.error || 'Real payment confirmation required for long music (>30s).');
        return;
      }
      if (!res.ok || !data.score) {
        throw new Error(data.error || 'Failed to compose music.');
      }

      setScore(data.score);
      const { url, durationSeconds: actualDur } = await synthesizeMusicToWav(
        data.score,
        durationSeconds
      );
      setGeneratedDuration(Math.round(actualDur));
      setAudioUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to compose music right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSingSong = async (e: FormEvent) => {
    e.preventDefault();
    if (!songLyrics.trim() || isSinging) return;

    if (durationSeconds > 30 && plan !== 'pro') {
      onOpenSubscription(
        `Short 30-second AI Songs are always 100% FREE. Upgrade to Super SOM Pro to sing longer ${durationSeconds}-second songs.`
      );
      return;
    }

    if (plan !== 'pro' && songLyrics.trim().length > FREE_LYRICS_CHAR_LIMIT) {
      onOpenSubscription(
        `Your lyrics exceed the 30-second Free limit (${FREE_LYRICS_CHAR_LIMIT} characters). Upgrade to Super SOM Pro for full long songs (60s–120s), or shorten your lyrics to 450 characters for Free.`
      );
      return;
    }

    setSingError(null);
    setIsSinging(true);
    if (singResult?.audioUrl) {
      URL.revokeObjectURL(singResult.audioUrl);
      setSingResult(null);
    }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      if ((durationSeconds > 30 || songLyrics.trim().length > FREE_LYRICS_CHAR_LIMIT) && proEntitlementToken) {
        headers['x-pro-token'] = proEntitlementToken;
      }
      const res = await fetch('/api/music/sing', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: songTitle.trim() || 'My Super SOM Song',
          lyrics: songLyrics.trim(),
          vocalStyle,
          languagePreference,
          voiceName: selectedVoice === 'Auto' ? voiceName : selectedVoice,
          voiceGender,
          durationSeconds,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        lyrics?: string;
        audioBase64?: string;
        mimeType?: string;
        voiceName?: string;
        error?: string;
      };

      if (res.status === 402) {
        onOpenSubscription(data.error || 'Real payment confirmation required for long songs (>30s).');
        return;
      }
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Failed to generate song vocal performance.');
      }

      const binaryString = atob(data.audioBase64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);

      setSingResult({
        title: data.title || 'My Super SOM Song',
        lyrics: data.lyrics || songLyrics,
        audioUrl: url,
        voiceName: data.voiceName || 'Fenrir',
        durationTier: durationSeconds,
      });
    } catch (err) {
      setSingError(
        err instanceof Error ? err.message : 'Unable to sing song right now.'
      );
    } finally {
      setIsSinging(false);
    }
  };

  const renderDurationSelector = () => (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">
          Music Duration (30s Free · Longer Paid)
        </span>
        <span className="font-mono text-[11px] text-emerald-300">
          Selected: {durationSeconds}s {durationSeconds <= 30 ? '(FREE)' : '(PRO)'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {MUSIC_DURATIONS.map((opt) => {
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
  );

  const lyricsExceedFreeLimit =
    plan !== 'pro' && songLyrics.trim().length > FREE_LYRICS_CHAR_LIMIT;

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Music className="h-4 w-4" />
              <span>30s Music Always FREE · Longer Music (60s–120s) Paid Pro</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
              AI Music &amp; Universal Song Maker
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Generate unlimited 30-second AI songs and music tracks for FREE, or
              unlock extended 60s–120s songs with Super SOM Pro.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {plan === 'pro' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-100">
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>Pro · Long Music Unlocked</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenSubscription(
                    'Short 30-second AI Music & Songs are always 100% FREE. Subscribe to Super SOM Pro to unlock Long Music (60s, 90s, 120s)!'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>Unlock Long Music (60s–120s)</span>
              </button>
            )}
          </div>
        </div>

        {/* Clear Free vs Paid Music Tier Notice */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/25 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-bold text-emerald-300">
                Short Music (30 Seconds) — 100% FREE
              </div>
              <div className="text-[11px] text-slate-300">
                Unlimited 30s singing songs &amp; instrumentals in every voice &amp; language.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (plan !== 'pro') {
                onOpenSubscription(
                  'Upgrade to Super SOM Pro to unlock Long AI Music & Full Songs (60s, 90s, and 120s).'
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
                Long Music (60s / 90s / 120s) — {plan === 'pro' ? 'Unlocked' : 'Paid Pro'}
              </div>
              <div className="text-[11px] text-slate-300">
                {plan === 'pro'
                  ? 'Full-length multi-verse tracks and extended audio active on your Pro plan.'
                  : 'Pay safely using your country’s local payment methods — auto-settled.'}
              </div>
            </div>
          </button>
        </div>

        {/* Song Language & Voice Gender Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="studio-song-language"
              className="text-xs font-semibold text-slate-300"
            >
              Song Language:
            </label>
            <select
              id="studio-song-language"
              value={languagePreference}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="h-9 max-w-full min-w-0 rounded-xl border border-indigo-400/25 bg-[#070B1E] px-3 text-xs font-medium text-slate-100 focus:border-indigo-400/55 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.label} value={lang.label}>
                  {lang.label === 'Auto-detect'
                    ? 'Auto-detect (All Languages)'
                    : `${lang.label} — ${lang.nativeName}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300">Voice:</span>
            <div className="inline-flex rounded-xl border border-indigo-400/20 bg-[#070B1E] p-0.5">
              <button
                type="button"
                onClick={() => onChangeVoiceGender('male')}
                aria-pressed={voiceGender === 'male'}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  voiceGender === 'male'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Male
              </button>
              <button
                type="button"
                onClick={() => onChangeVoiceGender('female')}
                aria-pressed={voiceGender === 'female'}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  voiceGender === 'female'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Female
              </button>
            </div>
            <span className="hidden text-[11px] font-mono text-indigo-300 sm:inline">
              {getLanguageVoiceLabel(languagePreference, voiceGender)} ({voiceName})
            </span>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-2xl border border-indigo-400/20 bg-[#090F28] p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('sing')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === 'sing'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>Universal Song Maker (Singing Voice)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('compose')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === 'compose'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Beat &amp; Melody Composer</span>
          </button>
        </div>

        {activeTab === 'sing' ? (
          <div className="space-y-6">
            <form
              onSubmit={handleSingSong}
              className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
            >
              <div>
                <label
                  htmlFor="song-title"
                  className="mb-1.5 block text-xs font-medium text-slate-300"
                >
                  Song Title (Optional)
                </label>
                <input
                  id="song-title"
                  type="text"
                  value={songTitle}
                  onChange={(e) => setSongTitle(e.target.value)}
                  placeholder="e.g. Dil Ki Awaz, Midnight Symphony, World Anthem..."
                  className="h-11 w-full rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
                />
              </div>

              {renderDurationSelector()}

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="song-lyrics"
                    className="text-xs font-medium text-slate-300"
                  >
                    Song Words / Lyrics ({languagePreference === 'Auto-detect' ? 'Any of 29+ languages' : languagePreference}){' '}
                    <span className="text-indigo-400">*</span>
                  </label>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      lyricsExceedFreeLimit ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {songLyrics.trim().length} /{' '}
                    {plan === 'pro' && durationSeconds > 30 ? '2400' : FREE_LYRICS_CHAR_LIMIT}{' '}
                    chars ({durationSeconds <= 30 ? '30s Free' : `${durationSeconds}s Pro`})
                  </span>
                </div>
                <textarea
                  id="song-lyrics"
                  rows={5}
                  value={songLyrics}
                  onChange={(e) => setSongLyrics(e.target.value)}
                  placeholder="Type your song lyrics here... Up to 450 characters (~30s) is 100% FREE. Upgrade to Pro for full multi-verse long songs!"
                  className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
                />
              </div>

              {lyricsExceedFreeLimit && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
                  <span>
                    Lyrics exceed the 30s Free limit ({FREE_LYRICS_CHAR_LIMIT} chars). Unlock Long Songs (60s–120s) with Super SOM Pro!
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSubscription(
                        'Your lyrics require a longer song! Upgrade to Super SOM Pro to sing full-length 60s–120s songs.'
                      )
                    }
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400"
                  >
                    Pay for Long Song
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="vocal-style"
                    className="mb-1.5 block text-xs font-medium text-slate-400"
                  >
                    Song / Singing Style
                  </label>
                  <select
                    id="vocal-style"
                    value={vocalStyle}
                    onChange={(e) => setVocalStyle(e.target.value)}
                    className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                  >
                    {VOCAL_STYLES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="voice-select"
                    className="mb-1.5 block text-xs font-medium text-slate-400"
                  >
                    Singer Voice ({getLanguageVoiceLabel(languagePreference, voiceGender)})
                  </label>
                  <select
                    id="voice-select"
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                  >
                    <option value="Auto">
                      Auto ({getLanguageVoiceLabel(languagePreference, voiceGender)} — {voiceName})
                    </option>
                    {VOICES.filter((v) => v.id !== 'Auto').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {singError && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{singError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  {durationSeconds <= 30
                    ? 'Short Song (30s tier) · 100% FREE'
                    : `Long Song (${durationSeconds}s tier) · Super SOM Pro`}
                </span>
                <button
                  type="submit"
                  disabled={isSinging || !songLyrics.trim()}
                  className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSinging ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Super SOM is singing your song...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      <span>
                        Sing {durationSeconds}s Song {durationSeconds <= 30 ? '(Free)' : ''}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {singResult && (
              <div className="space-y-4 rounded-3xl border border-indigo-400/25 bg-[#0D132E]/90 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      🎵 {singResult.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Sung by Super SOM · {singResult.durationTier}s Tier · Voice:{' '}
                      <span className="font-medium text-indigo-300">
                        {singResult.voiceName}
                      </span>{' '}
                      · Style: {vocalStyle}
                    </p>
                  </div>
                  <a
                    href={singResult.audioUrl}
                    download={`${singResult.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-song'}.wav`}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/30"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Song WAV</span>
                  </a>
                </div>

                <audio src={singResult.audioUrl} controls className="w-full" />

                <div className="rounded-2xl border border-indigo-400/15 bg-[#080C22] p-4">
                  <div className="mb-1.5 text-xs font-medium text-indigo-300">
                    Song Lyrics Performed
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                    {singResult.lyrics}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <form
              onSubmit={handleCompose}
              className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
            >
              <div>
                <label
                  htmlFor="music-prompt"
                  className="mb-2 block text-xs font-medium text-slate-300"
                >
                  Song or beat description
                </label>
                <textarea
                  id="music-prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. A midnight synthwave track driving past glowing city lights under a purple sky..."
                  className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
                />
              </div>

              {renderDurationSelector()}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="music-genre"
                    className="mb-1.5 block text-xs font-medium text-slate-400"
                  >
                    Genre
                  </label>
                  <select
                    id="music-genre"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="music-mood"
                    className="mb-1.5 block text-xs font-medium text-slate-400"
                  >
                    Mood
                  </label>
                  <select
                    id="music-mood"
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                  >
                    {MOODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setIncludeLyrics((v) => !v)}
                    aria-pressed={includeLyrics}
                    className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors ${
                      includeLyrics
                        ? 'border-violet-400/40 bg-violet-500/20 text-violet-100'
                        : 'border-indigo-400/20 bg-[#070B1E] text-slate-400'
                    }`}
                  >
                    <span>Lyrics {includeLyrics ? 'Included' : 'Instrumental'}</span>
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
                  {durationSeconds <= 30
                    ? 'Creating 30-second Short Track · 100% FREE'
                    : `Creating ${durationSeconds}-second Long Track · Super SOM Pro`}
                </span>
                <button
                  type="submit"
                  disabled={isGenerating || !prompt.trim()}
                  className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Composing {durationSeconds}s track...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>
                        Compose {durationSeconds}s Music{' '}
                        {durationSeconds <= 30 ? '(Free)' : ''}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {audioUrl && score && (
              <div className="space-y-4 rounded-3xl border border-indigo-400/25 bg-[#0D132E]/90 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      {score.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {score.genre} · {score.scale} ·{' '}
                      <span className="font-mono tabular-nums">
                        {generatedDuration}s · {score.bpm} BPM
                      </span>
                    </p>
                  </div>
                  <a
                    href={audioUrl}
                    download={`${score.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-track'}.wav`}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/30"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download WAV</span>
                  </a>
                </div>

                <audio src={audioUrl} controls className="w-full" />

                {score.lyrics && (
                  <div className="rounded-2xl border border-indigo-400/15 bg-[#080C22] p-4">
                    <div className="mb-1.5 text-xs font-medium text-indigo-300">
                      Generated Lyrics
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                      {score.lyrics}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
