import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Clock,
  Compass,
  CreditCard,
  Crown,
  Film,
  FolderCode,
  Globe,
  Image as ImageIcon,
  Inbox,
  Info,
  LogOut,
  MessageCircle,
  MessageSquare,
  Music,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FitaOrb } from './FitaOrb';
import type { RegionalPricing } from '../lib/pricing';
import {
  FREE_DAILY_CODE_LIMIT,
  QUICK_VOICE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  getLanguageVoiceLabel,
  type BillingCycle,
  type Conversation,
  type FitaVoiceName,
  type PlanTier,
  type VoiceGender,
  type WorkspaceMode,
} from '../types/chat';

interface SidebarProps {
  user: User;
  conversations: Conversation[];
  activeId: string | null;
  isOpen: boolean;
  languagePreference: string;
  voiceGender: VoiceGender;
  voiceName: FitaVoiceName;
  workspaceMode: WorkspaceMode;
  plan: PlanTier;
  billingCycle: BillingCycle;
  pricing: RegionalPricing;
  dailyCodeCount: number;
  isOwnerAdmin?: boolean;
  pendingOrdersCount?: number;
  supportUnreadCount?: number;
  onSelectMode: (mode: WorkspaceMode) => void;
  onOpenSubscription: (reason?: string) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onChangeLanguage: (language: string) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onSignOut: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenAbout: () => void;
  onOpenSettings: () => void;
  onCloseMobile: () => void;
}

function getBucketLabel(timestamp: number): 'Today' | 'Yesterday' | 'Previous' {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 86_400_000;

  if (timestamp >= startOfToday) return 'Today';
  if (timestamp >= startOfYesterday) return 'Yesterday';
  return 'Previous';
}

function formatChatTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function Sidebar({
  user,
  conversations,
  activeId,
  isOpen,
  languagePreference,
  voiceGender,
  voiceName,
  workspaceMode,
  plan,
  billingCycle,
  pricing,
  dailyCodeCount,
  isOwnerAdmin = false,
  pendingOrdersCount = 0,
  supportUnreadCount = 0,
  onSelectMode,
  onOpenSubscription,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onChangeLanguage,
  onChangeVoiceGender,
  onSignOut,
  onOpenPrivacyPolicy,
  onOpenAbout,
  onOpenSettings,
  onCloseMobile,
}: SidebarProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const grouped = useMemo(() => {
    const buckets: Record<'Today' | 'Yesterday' | 'Previous', Conversation[]> = {
      Today: [],
      Yesterday: [],
      Previous: [],
    };
    for (const conv of filtered) {
      buckets[getBucketLabel(conv.updatedAt)].push(conv);
    }
    return buckets;
  }, [filtered]);

  const remainingCode = Math.max(0, FREE_DAILY_CODE_LIMIT - dailyCodeCount);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#030510]/70 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col border-r border-indigo-400/15 bg-[#090D23] transition-transform duration-200 ease-out lg:static lg:z-auto ${
          isOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:hidden'
        }`}
        aria-label="Navigation and conversation history"
      >
        {/* Top brand bar */}
        <div className="flex shrink-0 items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              onSelectMode('chat');
              onNewChat();
            }}
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <FitaOrb size={28} />
            <div className="flex flex-col text-left">
              <span className="font-display text-base font-bold tracking-[0.06em] text-white whitespace-nowrap shrink-0">
                Super SOM
              </span>
              <span className="-mt-0.5 text-[10px] font-medium text-indigo-300">
                Super Saad Osman Mughal
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* New Chat + Always-Visible Subscription buttons */}
        <div className="shrink-0 space-y-2 px-3 pb-2.5">
          <button
            type="button"
            onClick={() => {
              onSelectMode('chat');
              onNewChat();
              if (window.innerWidth < 1024) onCloseMobile();
            }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 text-sm font-semibold text-white shadow-sm shadow-indigo-950/60 transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenSubscription();
              if (window.innerWidth < 1024) onCloseMobile();
            }}
            className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl px-3.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap shrink-0 ${
              plan === 'pro'
                ? 'border border-emerald-400/40 bg-emerald-600/90'
                : 'border border-amber-300/30 bg-gradient-to-r from-amber-500/90 via-indigo-600 to-violet-600'
            }`}
          >
            <span className="flex items-center gap-2">
              <Crown className="h-4 w-4 shrink-0 text-amber-200" />
              <span>
                {plan === 'pro' ? 'Pro Subscription' : 'Subscription · Upgrade Pro'}
              </span>
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-100">
              {plan === 'pro' ? 'Active' : pricing.monthlyShort}
            </span>
          </button>
        </div>

        {/* Scrollable Menu + All Separate Chat History */}
        <div className="fita-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
          {/* Left menu items */}
          <nav className="space-y-0.5 px-0.5 pb-3" aria-label="Studio modes">
            <button
              type="button"
              onClick={() => {
                onSelectMode('chat');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'chat'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="h-4 w-4 shrink-0 text-blue-300" />
                <span>Super SOM Chat</span>
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Free
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('image');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'image'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ImageIcon className="h-4 w-4 shrink-0 text-sky-300" />
                <span>Images</span>
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Free
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('video');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'video'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Film className="h-4 w-4 shrink-0 text-violet-300" />
                <span>Video Maker</span>
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                5s Free
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('music');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'music'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Music className="h-4 w-4 shrink-0 text-indigo-300" />
                <span>Music Maker</span>
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                30s Free
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('library');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'library'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 shrink-0 text-indigo-300" />
                <span>Library</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('customize');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'customize'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Sliders className="h-4 w-4 shrink-0 text-violet-300" />
                <span>Customize</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('projects');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'projects' || workspaceMode === 'code'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderCode className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>Projects</span>
              </span>
              {plan === 'free' && (
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {remainingCode}/{FREE_DAILY_CODE_LIMIT}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('finances');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'finances'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="h-4 w-4 shrink-0 text-amber-300" />
                <span>Finances</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('support');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'support'
                  ? 'bg-[#00a884]/25 text-white'
                  : 'text-emerald-200/90 hover:bg-[#00a884]/12 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle className="h-4 w-4 shrink-0 text-[#25d366]" />
                <span>Admin Support Chat</span>
              </span>
              {supportUnreadCount > 0 ? (
                <span className="rounded-full bg-[#00a884] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#111b21]">
                  {supportUnreadCount}
                </span>
              ) : (
                <span className="font-mono text-[10px] font-semibold text-[#25d366]">
                  Live
                </span>
              )}
            </button>

            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => {
                  onSelectMode('admin_inbox');
                  if (window.innerWidth < 1024) onCloseMobile();
                }}
                className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  workspaceMode === 'admin_inbox'
                    ? 'bg-amber-500/20 text-white'
                    : 'text-amber-200/90 hover:bg-amber-500/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Inbox className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>Admin Inbox</span>
                </span>
                {pendingOrdersCount > 0 && (
                  <span className="rounded-md bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onSelectMode('explore');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'explore'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Compass className="h-4 w-4 shrink-0 text-pink-300" />
                <span>Explore</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectMode('history');
                if (window.innerWidth < 1024) onCloseMobile();
              }}
              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                workspaceMode === 'history'
                  ? 'bg-indigo-500/20 text-white'
                  : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-indigo-300" />
                <span>Chat History</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-indigo-300">
                {conversations.length}
              </span>
            </button>
          </nav>

          {/* Chat History Section (All Separate Chats Always Visible) */}
          <div className="border-t border-indigo-400/15 pt-3">
            <div className="flex items-center justify-between px-1.5 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                All Separate Chats ({conversations.length})
              </span>
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectMode('history');
                    if (window.innerWidth < 1024) onCloseMobile();
                  }}
                  className="text-[11px] font-medium text-indigo-300 hover:text-white"
                >
                  Open all
                </button>
              )}
            </div>

            <div className="px-0.5 pb-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search separate chats..."
                  aria-label="Search separate chats"
                  className="h-8.5 w-full rounded-xl border border-indigo-400/15 bg-[#0E1433] pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 transition-colors focus:border-indigo-400/45 focus:outline-none"
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-indigo-400/15 px-3 py-6 text-center text-xs text-slate-500">
                {conversations.length === 0
                  ? 'Every separate chat you start with Super SOM will appear here.'
                  : 'No matching separate chats found.'}
              </div>
            ) : (
              <div className="space-y-3">
                {(['Today', 'Yesterday', 'Previous'] as const).map((bucket) => {
                  const items = grouped[bucket];
                  if (items.length === 0) return null;
                  return (
                    <div key={bucket}>
                      <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500">
                        {bucket} ({items.length})
                      </div>
                      <div className="space-y-1.5">
                        {items.map((conv) => {
                          const isActive =
                            workspaceMode === 'chat' && conv.id === activeId;
                          return (
                            <div
                              key={conv.id}
                              className={`group flex items-center gap-1 rounded-xl border transition-all ${
                                isActive
                                  ? 'border-indigo-400/50 bg-indigo-500/25 text-white shadow-xs'
                                  : 'border-indigo-400/10 bg-[#0D1330]/60 text-slate-300 hover:border-indigo-400/30 hover:bg-indigo-500/12 hover:text-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectMode('chat');
                                  onSelectConversation(conv.id);
                                  if (window.innerWidth < 1024) onCloseMobile();
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                              >
                                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-300/80" />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-medium">
                                    {conv.title}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                                    <span>{formatChatTime(conv.updatedAt)}</span>
                                    {conv.messages.length > 0 && (
                                      <span>· {conv.messages.length} msgs</span>
                                    )}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteConversation(conv.id);
                                }}
                                aria-label={`Delete ${conv.title}`}
                                className="mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 opacity-75 transition-all hover:bg-rose-500/20 hover:text-rose-300 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Compact Footer (Free Unlimited Chat + Language + Settings + User) */}
        <div className="shrink-0 space-y-2 border-t border-indigo-400/15 bg-[#080C21] p-2.5">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/20 bg-emerald-950/20 px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-emerald-300">
              Chat: 100% Free &amp; Unlimited
            </span>
            {plan === 'pro' ? (
              <button
                type="button"
                onClick={() => onOpenSubscription()}
                className="inline-flex items-center gap-1 font-medium text-violet-300 hover:text-white"
              >
                <Sparkles className="h-3 w-3" />
                <span>Pro ({billingCycle === 'yearly' ? 'Yr' : 'Mo'})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenSubscription()}
                className="font-medium text-indigo-300 hover:text-white"
                title={`Optional Super SOM Pro Studios (${pricing.monthlyShort})`}
              >
                Pro Studios
              </button>
            )}
          </div>

          <div className="space-y-1.5 rounded-2xl border border-indigo-400/15 bg-[#0A0F29] p-2">
            <div className="grid grid-cols-3 gap-1">
              {QUICK_VOICE_LANGUAGES.map((lang) => {
                const active = languagePreference === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onChangeLanguage(lang)}
                    className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-[#10173B] text-slate-300 hover:bg-indigo-500/20 hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onChangeVoiceGender('male')}
                aria-pressed={voiceGender === 'male'}
                className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                  voiceGender === 'male'
                    ? 'border border-sky-400/50 bg-sky-500/25 text-sky-100'
                    : 'border border-indigo-400/10 bg-[#10173B] text-slate-300 hover:text-white'
                }`}
              >
                Male Voice
              </button>
              <button
                type="button"
                onClick={() => onChangeVoiceGender('female')}
                aria-pressed={voiceGender === 'female'}
                className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                  voiceGender === 'female'
                    ? 'border border-violet-400/50 bg-violet-500/25 text-violet-100'
                    : 'border border-indigo-400/10 bg-[#10173B] text-slate-300 hover:text-white'
                }`}
              >
                Female Voice
              </button>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <Globe className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
              <select
                id="fita-language-select"
                aria-label="Reply language"
                value={languagePreference}
                onChange={(e) => onChangeLanguage(e.target.value)}
                className="h-8 w-full rounded-xl border border-indigo-400/20 bg-[#0E1433] px-2 text-xs text-slate-100 transition-colors focus:border-indigo-400/50 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.label} value={lang.label}>
                    {lang.label === 'Auto-detect'
                      ? 'Auto-detect (All languages)'
                      : `${lang.label} — ${lang.nativeName}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="truncate px-0.5 text-[10px] text-slate-400">
              Active:{' '}
              <span className="font-medium text-indigo-200">
                {getLanguageVoiceLabel(languagePreference, voiceGender)} ({voiceName})
              </span>
            </div>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onOpenPrivacyPolicy}
              className="flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border border-indigo-400/15 bg-[#0E1433] text-[11px] font-medium text-slate-300 transition-colors hover:border-indigo-400/40 hover:text-white"
            >
              <Shield className="h-3 w-3 text-indigo-300" />
              <span>Privacy</span>
            </button>

            <button
              type="button"
              onClick={onOpenAbout}
              className="flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border border-indigo-400/15 bg-[#0E1433] text-[11px] font-medium text-slate-300 transition-colors hover:border-indigo-400/40 hover:text-white"
            >
              <Info className="h-3 w-3 text-indigo-300" />
              <span>About (Saad)</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-400/15 bg-[#0E1433]/80 px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Gmail user'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full border border-indigo-400/30 object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-100">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-100">
                  {user.displayName || 'User'}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {user.email}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Settings"
                title="Settings"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
