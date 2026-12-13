import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Check,
  Code2,
  Compass,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Languages,
  Loader2,
  Music,
  Pencil,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FitaOrb } from './FitaOrb';
import { MarkdownContent } from './MarkdownContent';
import { SongTrackPlayer } from './SongTrackPlayer';
import type { RegionalPricing } from '../lib/pricing';
import {
  CHAT_PERSONAS,
  type ChatMessage,
  type ChatPersonaId,
  type PlanTier,
  type SongTrackData,
  type WorkspaceMode,
} from '../types/chat';

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  isLoadingMessages: boolean;
  speakingMessageId: string | null;
  persona: ChatPersonaId;
  plan: PlanTier;
  pricing: RegionalPricing;
  onOpenSubscription: () => void;
  onChangePersona: (persona: ChatPersonaId) => void;
  onOpenVoiceMode: () => void;
  onSelectMode: (mode: WorkspaceMode) => void;
  onSpeakMessage: (id: string, text: string) => void;
  onStopSpeaking: () => void;
  onSelectStarter: (prompt: string) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onUpdateSongTrack?: (messageId: string, patch: Partial<SongTrackData>) => void;
  onRegenerate: () => void;
}

const STARTER_PROMPTS = [
  {
    icon: Compass,
    title: 'Explore the Universe',
    prompt:
      'Explain how black holes bend spacetime and what happens at the event horizon in clear, vivid detail.',
  },
  {
    icon: Languages,
    title: 'Speak Any Language',
    prompt:
      'Teach me how to introduce myself naturally in Japanese, Arabic, Spanish, and French with pronunciation.',
  },
  {
    icon: Sparkles,
    title: 'World History & Science',
    prompt:
      'What are the biggest unsolved mysteries in physics and astronomy right now?',
  },
  {
    icon: Code2,
    title: 'Build & Reason',
    prompt:
      'Design a clean, fast algorithm to search through millions of multilingual documents.',
  },
];

function sanitizeHttpUrl(uri: string): string | null {
  try {
    const parsed = new URL(uri.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return null;
}

function formatDomain(uri: string): string {
  try {
    return new URL(uri).hostname.replace(/^www\./, '');
  } catch {
    return uri;
  }
}

export function MessageList({
  messages,
  isStreaming,
  isLoadingMessages,
  speakingMessageId,
  persona,
  plan,
  pricing,
  onOpenSubscription,
  onChangePersona,
  onOpenVoiceMode,
  onSelectMode,
  onSpeakMessage,
  onStopSpeaking,
  onSelectStarter,
  onEditMessage,
  onUpdateSongTrack,
  onRegenerate,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, messages[messages.length - 1]?.text]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (isLoadingMessages) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-8 text-sm text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        <span>Loading conversation...</span>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="fita-scroll flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-6">
        <div className="flex w-full max-w-2xl flex-col items-center text-center">
          <FitaOrb size={76} className="mb-5" />

          <h1 className="font-display text-3xl font-semibold tracking-tight text-white text-balance sm:text-4xl">
            Ask Super SOM anything
          </h1>
          <p className="mt-2.5 max-w-lg text-[15px] leading-relaxed text-slate-300">
            Super Saad Osman Mughal — chat in any language, talk
            live in Voice Mode, or build code, images, videos, and music in one
            AI workspace.
          </p>

          <div
            className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
            role="group"
            aria-label="Assistant mode"
          >
            {CHAT_PERSONAS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangePersona(item.id)}
                title={item.description}
                className={`h-9 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  persona === item.id
                    ? 'border-violet-400/50 bg-indigo-500/25 text-white'
                    : 'border-indigo-400/15 bg-[#0D132E]/70 text-slate-300 hover:border-indigo-400/35 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-6 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-5">
            <button
              type="button"
              onClick={onOpenVoiceMode}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-400/45 hover:bg-[#141D44] whitespace-nowrap"
            >
              <AudioLines className="h-4 w-4 text-violet-300 shrink-0" />
              <span>Voice Mode</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('code')}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-400/45 hover:bg-[#141D44] whitespace-nowrap"
            >
              <Code2 className="h-4 w-4 text-blue-300 shrink-0" />
              <span>Coding Helper</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('image')}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-400/45 hover:bg-[#141D44] whitespace-nowrap"
            >
              <ImageIcon className="h-4 w-4 text-sky-300 shrink-0" />
              <span>Image Maker</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('video')}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-400/45 hover:bg-[#141D44] whitespace-nowrap"
            >
              <Film className="h-4 w-4 text-violet-300 shrink-0" />
              <span>Video Maker</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('music')}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-400/45 hover:bg-[#141D44] whitespace-nowrap col-span-2 sm:col-span-1"
            >
              <Music className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>Music Maker</span>
            </button>
          </div>
          <div className="mt-3 flex w-full flex-col items-center justify-between gap-3 rounded-2xl border border-indigo-400/25 bg-[#0E1538]/90 px-4 py-3 text-left sm:flex-row">
            <div className="min-w-0 text-xs leading-relaxed text-slate-300">
              <div className="font-semibold text-white">
                <span className="text-emerald-400">FREE:</span> Chat, Pro HD Images, 5s Video &amp; 30s Music
              </div>
              <div className="text-slate-400">
                Long Video (10s–30s) &amp; Long Music (60s–120s) Paid ·{' '}
                <span className="font-mono font-semibold tabular-nums text-indigo-200">
                  {pricing.monthlyShort}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSubscription}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-bold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap ${
                plan === 'pro'
                  ? 'border border-emerald-400/40 bg-emerald-600/90'
                  : 'bg-gradient-to-r from-amber-500 via-indigo-600 to-violet-600 shadow-md shadow-indigo-950/60'
              }`}
            >
              <Crown className="h-4 w-4 shrink-0 text-amber-200" />
              <span>
                {plan === 'pro'
                  ? 'Pro Subscription'
                  : 'Pro · Subscription · Upgrade'}
              </span>
            </button>
          </div>

          <div className="mt-5 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {STARTER_PROMPTS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSelectStarter(item.prompt)}
                  className="group flex flex-col items-start rounded-2xl border border-indigo-400/15 bg-[#0D132E]/85 p-4 text-left transition-all duration-150 hover:border-indigo-400/40 hover:bg-[#131B40] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-indigo-200">
                    <Icon className="h-4 w-4 text-violet-400 transition-colors group-hover:text-blue-300" />
                    <span>{item.title}</span>
                  </div>
                  <p className="line-clamp-2 text-[13px] leading-relaxed text-slate-400 group-hover:text-slate-300">
                    {item.prompt}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const lastMessage = messages[messages.length - 1];

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-4">
        {messages.map((msg, index) => {
          const isUser = msg.role === 'user';
          const isLastModel = !isUser && index === messages.length - 1;
          const isCurrentlyThinking =
            isLastModel && isStreaming && msg.text.length === 0 && !msg.songTrack;
          const isSpeakingThis = speakingMessageId === msg.id;
          const isEditingThis = editingId === msg.id;

          if (isUser) {
            return (
              <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                {isEditingThis ? (
                  <div className="w-full max-w-[85%] space-y-2.5 rounded-2xl border border-indigo-400/40 bg-[#12193B] p-3.5 sm:max-w-[75%]">
                    <textarea
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="fita-scroll w-full resize-none rounded-xl border border-indigo-400/20 bg-[#080C22] px-3 py-2 text-sm text-white focus:border-indigo-400/60 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft('');
                        }}
                        className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-indigo-500/15"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!editDraft.trim() || isStreaming}
                        onClick={() => {
                          const next = editDraft.trim();
                          if (!next) return;
                          setEditingId(null);
                          setEditDraft('');
                          onEditMessage(msg.id, next);
                        }}
                        className="inline-flex h-8 items-center rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Save & Send
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="max-w-[85%] space-y-2.5 rounded-2xl rounded-br-sm border border-indigo-400/25 bg-gradient-to-br from-[#192352] to-[#231D54] px-4 py-3 text-[15px] leading-relaxed text-slate-100 shadow-sm sm:max-w-[75%]">
                      {msg.image?.previewUrl && (
                        <img
                          src={msg.image.previewUrl}
                          alt={msg.image.name || 'Uploaded attachment'}
                          referrerPolicy="no-referrer"
                          className="max-h-64 w-auto rounded-xl border border-indigo-300/20 object-contain"
                        />
                      )}
                      {msg.attachment && (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-300/25 bg-[#0A0F28]/80 px-3 py-1.5 text-xs text-indigo-100">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span className="truncate font-medium">
                            {msg.attachment.name}
                          </span>
                        </div>
                      )}
                      {msg.text && (
                        <p className="whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      )}
                    </div>

                    {!isStreaming && (
                      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-slate-400 hover:bg-indigo-500/15 hover:text-slate-100"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-indigo-300" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditDraft(msg.text);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-slate-400 hover:bg-indigo-500/15 hover:text-slate-100"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex items-start gap-3.5">
              <div className="mt-0.5 shrink-0">
                <FitaOrb
                  size={28}
                  isThinking={(isLastModel && isStreaming) || isSpeakingThis}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                {msg.isError ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-rose-400/25 bg-rose-950/30 p-4 text-sm text-rose-200">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={onRegenerate}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Try again</span>
                      </button>
                    </div>
                  </div>
                ) : isCurrentlyThinking ? (
                  <div className="py-1 text-sm text-indigo-200/80">
                    Thinking...
                  </div>
                ) : (
                  <>
                    {msg.text.trim().length > 0 && (
                      <MarkdownContent content={msg.text} />
                    )}
                    {msg.songTrack && (
                      <SongTrackPlayer
                        track={msg.songTrack}
                        onUpdateAudioUrl={(audioUrl, durationSeconds) =>
                          onUpdateSongTrack?.(msg.id, {
                            audioUrl,
                            ...(durationSeconds ? { durationSeconds } : {}),
                          })
                        }
                        onUpdateCoverUrl={(coverImageUrl) =>
                          onUpdateSongTrack?.(msg.id, { coverImageUrl })
                        }
                      />
                    )}
                  </>
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="pt-1">
                    <div className="mb-1.5 text-xs font-medium text-slate-400">
                      Sources
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                      {msg.sources.map((source) => {
                        const safeUri = sanitizeHttpUrl(source.uri);
                        if (!safeUri) return null;
                        return (
                          <a
                            key={safeUri}
                            href={safeUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[260px] items-center gap-1.5 text-indigo-300 transition-colors hover:text-indigo-200"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {source.title || formatDomain(safeUri)}
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!msg.isError &&
                  msg.text.length > 0 &&
                  !(isLastModel && isStreaming) && (
                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-400 transition-colors hover:bg-indigo-500/15 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-indigo-300" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingThis
                            ? onStopSpeaking()
                            : onSpeakMessage(msg.id, msg.text)
                        }
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap ${
                          isSpeakingThis
                            ? 'bg-violet-500/20 text-violet-200'
                            : 'text-slate-400 hover:bg-indigo-500/15 hover:text-slate-100'
                        }`}
                      >
                        {isSpeakingThis ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5 text-violet-300" />
                            <span>Stop voice</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>Speak</span>
                          </>
                        )}
                      </button>

                      {isLastModel && lastMessage?.id === msg.id && (
                        <button
                          type="button"
                          onClick={onRegenerate}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-400 transition-colors hover:bg-indigo-500/15 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>
                  )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
