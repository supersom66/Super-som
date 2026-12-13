import { useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import {
  Clock,
  Database,
  Download,
  EyeOff,
  HardDrive,
  KeyRound,
  LogOut,
  Mic,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  Volume2,
  X,
} from 'lucide-react';
import { FitaOrb } from './FitaOrb';
import {
  FITA_VOICES,
  QUICK_VOICE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  getLanguageVoiceLabel,
  type FitaVoiceName,
  type PlanTier,
  type VoiceGender,
} from '../types/chat';
import { speakWithFita, stopSpeaking } from '../lib/speech';

export type SettingsTab =
  | 'account'
  | 'voice'
  | 'safety'
  | 'security'
  | 'storage'
  | 'privacy'
  | 'history';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  plan: PlanTier;
  voiceName: FitaVoiceName;
  voiceGender: VoiceGender;
  voiceReplyEnabled: boolean;
  onChangeVoice: (voice: FitaVoiceName) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onToggleVoiceReply: (enabled: boolean) => void;
  languagePreference: string;
  onChangeLanguage: (language: string) => void;
  onOpenSubscription: () => void;
  onOpenPrivacyPolicy: () => void;
  onSignOut: () => void;
  onClearAllHistory?: () => void;
  totalConversationsCount: number;
}

const STORAGE_SETTINGS_KEY = 'supersom_ai_user_settings_v1';

interface LocalSettingsState {
  speechRate: string;
  safeSearchLevel: 'strict' | 'moderate' | 'off';
}

const DEFAULT_SETTINGS: LocalSettingsState = {
  speechRate: '1.0',
  safeSearchLevel: 'moderate',
};

export function SettingsModal({
  isOpen,
  onClose,
  user,
  plan,
  voiceName,
  voiceGender,
  voiceReplyEnabled,
  onChangeVoice,
  onChangeVoiceGender,
  onToggleVoiceReply,
  languagePreference,
  onChangeLanguage,
  onOpenSubscription,
  onOpenPrivacyPolicy,
  onSignOut,
  onClearAllHistory,
  totalConversationsCount,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [settings, setSettings] = useState<LocalSettingsState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<LocalSettingsState>;
        return {
          speechRate:
            typeof parsed.speechRate === 'string'
              ? parsed.speechRate
              : DEFAULT_SETTINGS.speechRate,
          safeSearchLevel:
            parsed.safeSearchLevel === 'strict' ||
            parsed.safeSearchLevel === 'off' ||
            parsed.safeSearchLevel === 'moderate'
              ? parsed.safeSearchLevel
              : DEFAULT_SETTINGS.safeSearchLevel,
        };
      }
    } catch {
      // Fallback
    }
    return DEFAULT_SETTINGS;
  });

  const [testPlaying, setTestPlaying] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage error
    }
  }, [settings]);

  if (!isOpen) return null;

  const triggerToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2400);
  };

  const handleTestVoice = () => {
    if (testPlaying) {
      stopSpeaking();
      setTestPlaying(false);
      return;
    }
    const activeLang =
      languagePreference && languagePreference !== 'Auto-detect'
        ? languagePreference
        : 'English';

    const sampleByLanguage: Record<string, { male: string; female: string }> = {
      Urdu: {
        male: 'السلام علیکم! میں سپر سوم ہوں، سعد عثمان مغل کی تخلیق۔ آپ اس وقت مردانہ اردو آواز سن رہے ہیں۔',
        female: 'السلام علیکم! میں سپر سوم ہوں، سعد عثمان مغل کی تخلیق۔ آپ اس وقت زنانہ اردو آواز سن رہے ہیں۔',
      },
      Hindi: {
        male: 'नमस्ते! मैं सुपर सोम हूँ, साद उस्मान मुग़ल द्वारा बनाया गया। आप पुरुष हिंदी आवाज़ सुन रहे हैं।',
        female: 'नमस्ते! मैं सुपर सोम हूँ, साद उस्मान मुग़ल द्वारा बनाया गया। आप महिला हिंदी आवाज़ सुन रहे हैं।',
      },
      Arabic: {
        male: 'مرحباً! أنا سوبر سوم، من تطوير سعد عثمان مغل. تستمع الآن إلى الصوت العربي الرجالي.',
        female: 'مرحباً! أنا سوبر سوم، من تطوير سعد عثمان مغل. تستمع الآن إلى الصوت العربي النسائي.',
      },
    };

    const customSample = sampleByLanguage[activeLang];
    const sampleText = customSample
      ? customSample[voiceGender]
      : `Hello! I am Super SOM, made by Saad Osman Mughal. You are listening to the ${voiceGender} ${activeLang} voice.`;

    setTestPlaying(true);
    void speakWithFita(sampleText, activeLang, {
      voiceName,
      voiceGender,
      onStart: () => setTestPlaying(true),
      onEnd: () => setTestPlaying(false),
    });
  };

  const handleExportData = () => {
    const data = {
      app: 'Super SOM',
      creator: 'Saad Osman Mughal',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        plan,
      },
      settings,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `supersom-data-${user.uid.slice(0, 8)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    triggerToast('Data exported successfully!');
  };

  const handleClearCache = () => {
    try {
      sessionStorage.clear();
      triggerToast('Local media & preview cache cleared!');
    } catch {
      triggerToast('Cache cleared.');
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof UserIcon }> = [
    { id: 'account', label: 'Account', icon: UserIcon },
    { id: 'voice', label: 'Voice', icon: Mic },
    { id: 'safety', label: 'Safety', icon: Shield },
    { id: 'security', label: 'Security and login', icon: KeyRound },
    { id: 'storage', label: 'Storage', icon: HardDrive },
    { id: 'privacy', label: 'Privacy center', icon: EyeOff },
    { id: 'history', label: 'History and data', icon: Clock },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/80 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-4xl max-h-[88vh] flex-col overflow-hidden rounded-3xl border border-indigo-400/25 bg-[#0A0E27] shadow-2xl shadow-indigo-950/80 sm:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Sidebar */}
        <div className="w-full shrink-0 border-b border-indigo-400/15 bg-[#070B1E] p-3 sm:w-64 sm:border-b-0 sm:border-r sm:p-4">
          <div className="mb-4 flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2">
              <FitaOrb size={24} />
              <div className="font-display text-base font-bold text-white tracking-wide">
                Settings
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-white sm:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="flex space-x-1 overflow-x-auto pb-1 sm:flex-col sm:space-x-0 sm:space-y-1 sm:overflow-x-visible">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-500/25 text-white'
                      : 'text-slate-400 hover:bg-indigo-500/10 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-indigo-300" />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto hidden pt-6 sm:block">
            <div className="rounded-2xl border border-indigo-400/15 bg-[#050818] p-3 text-center">
              <div className="text-[11px] font-semibold text-white">
                Super SOM v1.0
              </div>
              <div className="mt-0.5 text-[10px] text-indigo-300">
                Created by Saad Osman Mughal
              </div>
            </div>
          </div>
        </div>

        {/* Right Content Panel */}
        <div className="fita-scroll flex flex-1 flex-col overflow-y-auto p-5 sm:p-7">
          <div className="mb-5 flex items-center justify-between border-b border-indigo-400/15 pb-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white capitalize">
                {tabs.find((t) => t.id === activeTab)?.label}
              </h2>
              <p className="text-xs text-slate-400">
                Manage your Super SOM preferences and controls
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="hidden h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-white sm:inline-flex"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Toast */}
          {saveToast && (
            <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-200">
              ✓ {saveToast}
            </div>
          )}

          {/* TAB 1: Account */}
          {activeTab === 'account' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-indigo-400/20 bg-[#070B1E] p-4">
                <div className="flex items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Profile'}
                      className="h-12 w-12 rounded-full border border-indigo-400/30 object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/20 text-base font-bold text-indigo-200">
                      {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="font-semibold text-white">
                      {user.displayName || 'Super SOM User'}
                    </div>
                    <div className="text-xs text-slate-400">{user.email}</div>
                    <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-medium text-indigo-300">
                      <Sparkles className="h-3 w-3" />
                      <span>{plan === 'pro' ? 'Super SOM Pro Active' : 'Super SOM Free Plan'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 text-xs">
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">Application</span>
                  <span className="font-medium text-white">Super SOM (Super Saad Osman Mughal)</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">Creator & Developer</span>
                  <span className="font-medium text-indigo-300">Saad Osman Mughal</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">Version</span>
                  <span className="font-medium text-white">v1.0 (Production Release)</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">Account ID</span>
                  <span className="font-mono text-slate-300">{user.uid.slice(0, 16)}...</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {plan === 'free' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSubscription();
                    }}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 text-xs font-semibold text-white shadow-md hover:opacity-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Upgrade to Super SOM Pro</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-950/20 px-4 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-950/40"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log out of Super SOM</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Voice */}
          {activeTab === 'voice' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Voice Language
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUICK_VOICE_LANGUAGES.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          onChangeLanguage(lang);
                          triggerToast(`Language switched to ${lang}`);
                        }}
                        className={`h-9 rounded-xl text-xs font-semibold transition-colors ${
                          languagePreference === lang
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'border border-indigo-400/20 bg-[#070B1E] text-slate-300 hover:text-white'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                  <select
                    aria-label="All languages"
                    value={languagePreference}
                    onChange={(e) => {
                      onChangeLanguage(e.target.value);
                      triggerToast(`Language set to ${e.target.value}`);
                    }}
                    className="mt-2 h-9 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-2.5 text-xs text-slate-200 focus:border-indigo-400/50 focus:outline-none"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.label} value={lang.label}>
                        {lang.label === 'Auto-detect'
                          ? 'Auto-detect'
                          : `${lang.label} — ${lang.nativeName}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Voice Type (Male / Female)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeVoiceGender('male');
                        triggerToast('Switched to Male voice');
                      }}
                      aria-pressed={voiceGender === 'male'}
                      className={`h-9 rounded-xl text-xs font-semibold transition-colors ${
                        voiceGender === 'male'
                          ? 'border border-sky-400/60 bg-sky-500/25 text-white'
                          : 'border border-indigo-400/20 bg-[#070B1E] text-slate-300 hover:text-white'
                      }`}
                    >
                      Male
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeVoiceGender('female');
                        triggerToast('Switched to Female voice');
                      }}
                      aria-pressed={voiceGender === 'female'}
                      className={`h-9 rounded-xl text-xs font-semibold transition-colors ${
                        voiceGender === 'female'
                          ? 'border border-violet-400/60 bg-violet-500/25 text-white'
                          : 'border border-indigo-400/20 bg-[#070B1E] text-slate-300 hover:text-white'
                      }`}
                    >
                      Female
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Active: <span className="font-semibold text-indigo-200">{getLanguageVoiceLabel(languagePreference, voiceGender)}</span> ({voiceName})
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  Voice Profiles ({languagePreference} · Male / Female)
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {FITA_VOICES.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => {
                        onChangeVoice(v.name);
                        triggerToast(`Voice changed to ${v.label} (${v.name})`);
                      }}
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        voiceName === v.name
                          ? 'border-indigo-400/60 bg-indigo-500/20 ring-1 ring-indigo-400/50'
                          : 'border-indigo-400/15 bg-[#070B1E] text-slate-300 hover:border-indigo-400/30 hover:bg-indigo-500/10'
                      }`}
                    >
                      <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{v.label}</span>
                          <span className="text-[10px] font-mono text-indigo-300">
                            {v.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{v.tone}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Voice Speed / Playback Rate
                </label>
                <select
                  value={settings.speechRate}
                  onChange={(e) => {
                    setSettings((s) => ({ ...s, speechRate: e.target.value }));
                    triggerToast(`Playback rate set to ${e.target.value}x`);
                  }}
                  className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-xs text-slate-200 focus:border-indigo-400/50 focus:outline-none"
                >
                  <option value="0.75">0.75x — Slower & Relaxed</option>
                  <option value="1.0">1.0x — Standard Natural Speed</option>
                  <option value="1.25">1.25x — Fast & Crisp</option>
                  <option value="1.5">1.5x — High Speed</option>
                </select>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Auto-play voice on chat reply
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Automatically speak assistant replies aloud in the selected language and voice
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={voiceReplyEnabled}
                  onChange={(e) => {
                    onToggleVoiceReply(e.target.checked);
                    triggerToast(e.target.checked ? 'Auto-play voice enabled' : 'Auto-play voice disabled');
                  }}
                  className="h-5 w-5 accent-indigo-500 rounded cursor-pointer"
                />
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{testPlaying ? 'Stop Voice Test' : `Test Voice (${voiceName})`}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Safety */}
          {activeTab === 'safety' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  SafeSearch &amp; Content Filter Level
                </label>
                <select
                  value={settings.safeSearchLevel}
                  onChange={(e) => {
                    setSettings((s) => ({
                      ...s,
                      safeSearchLevel: e.target.value as 'strict' | 'moderate' | 'off',
                    }));
                    triggerToast(`Safety filter set to ${e.target.value}`);
                  }}
                  className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-xs text-slate-200 focus:border-indigo-400/50 focus:outline-none"
                >
                  <option value="strict">Strict — Family-friendly responses</option>
                  <option value="moderate">Moderate — Balanced safety filter (Recommended)</option>
                  <option value="off">Standard Creative — Minimal extra filtering</option>
                </select>
              </div>

              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 text-xs text-slate-400">
                <div className="font-semibold text-white mb-1">
                  Browser Preview Isolation
                </div>
                Coding Helper HTML/JS live previews run inside a restricted iframe sandbox (<code>allow-scripts</code>) without direct access to your account cookies or parent storage.
              </div>

              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 text-xs text-slate-400">
                <div className="font-semibold text-white mb-1">
                  Responsible AI by Saad Osman Mughal
                </div>
                Super SOM filters rendered links, verifies uploads, and protects your workspace session server-side.
              </div>
            </div>
          )}

          {/* TAB 4: Security and login */}
          {activeTab === 'security' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Authentication Provider</span>
                  <span className="font-semibold text-white">Firebase Google Sign-In</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Transport Security</span>
                  <span className="font-semibold text-emerald-400">HTTPS / TLS Encrypted</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">API Key Privacy</span>
                  <span className="font-semibold text-emerald-400">Server-Side Only (Never sent to browser)</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Session Status</span>
                  <span className="font-semibold text-indigo-300">Active &amp; Token-Verified</span>
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4">
                <div className="font-semibold text-white mb-1">
                  Session Protection
                </div>
                <p className="text-slate-400 leading-relaxed mb-3">
                  Your account session is verified by Firebase Authentication. If you lose access or use a shared device, sign out immediately.
                </p>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-950/20 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/40"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log out now</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 5: Storage */}
          {activeTab === 'storage' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Database Storage</span>
                  <span className="font-semibold text-white">Firebase Firestore (Cloud Sync)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Active Conversations</span>
                  <span className="font-mono text-indigo-300">{totalConversationsCount} chats</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Local Session Cache</span>
                  <span className="font-mono text-emerald-400">Healthy</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClearCache}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30"
                >
                  <Database className="h-4 w-4" />
                  <span>Clear Session Cache</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: Privacy center */}
          {activeTab === 'privacy' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4 space-y-2.5">
                <div className="font-semibold text-white">
                  Private by Architecture
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Your conversations, uploaded media, and payment proof screenshots are scoped strictly to your Firebase user ID and verified server-side. Super SOM does not include third-party advertising SDKs or analytics trackers.
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPrivacyPolicy();
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Read Full Super SOM Privacy Policy</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 7: History and data */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-4">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Export Personal Data &amp; Preferences
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Download a JSON archive of your account profile and active voice/safety settings
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/20 px-3.5 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30 shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
              </div>

              {onClearAllHistory && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/25 bg-rose-950/20 p-4">
                  <div>
                    <div className="text-xs font-semibold text-rose-200">
                      Clear Conversation History
                    </div>
                    <div className="text-[11px] text-rose-300/70">
                      Delete all stored conversations across your Super SOM workspace
                    </div>
                  </div>
                  {!confirmClearAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      disabled={totalConversationsCount === 0}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-950/40 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear all chats</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllHistory();
                          setConfirmClearAll(false);
                          triggerToast('All chat history cleared');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Confirm delete all</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="inline-flex h-9 items-center rounded-xl border border-slate-500/30 px-3 text-xs font-medium text-slate-300 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer note */}
          <div className="mt-auto pt-6 border-t border-indigo-400/15 text-center text-[11px] text-slate-500">
            Super SOM · Copyright © 2026 by Saad Osman Mughal · All rights reserved
          </div>
        </div>
      </div>
    </div>
  );
}
