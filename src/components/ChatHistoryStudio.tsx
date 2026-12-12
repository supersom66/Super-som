import { useMemo, useState } from 'react';
import {
  Clock,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Conversation } from '../types/chat';

interface ChatHistoryStudioProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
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

export function ChatHistoryStudio({
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
}: ChatHistoryStudioProps) {
  const [query, setQuery] = useState('');

  const sortedAndFiltered = useMemo(() => {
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
    for (const conv of sortedAndFiltered) {
      buckets[getBucketLabel(conv.updatedAt)].push(conv);
    }
    return buckets;
  }, [sortedAndFiltered]);

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
              <Clock className="h-4 w-4" />
              <span>All Separate Chats · 100% Free &amp; Unlimited</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
              Chat History ({conversations.length})
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Every conversation is saved separately. Click any chat to continue it, or start a brand-new separate chat.
            </p>
          </div>

          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 text-xs font-bold text-white shadow-lg shadow-indigo-950/60 transition-opacity hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>New Separate Chat</span>
          </button>
        </div>

        {/* Search bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all separate chats..."
            aria-label="Search all separate chats"
            className="h-11 w-full rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 pr-4 pl-11 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
          />
        </div>

        {/* Separate Chats List */}
        {sortedAndFiltered.length === 0 ? (
          <div className="rounded-3xl border border-indigo-400/20 bg-[#0D132E]/85 p-10 text-center">
            <MessageSquare className="mx-auto mb-3 h-10 w-10 text-indigo-300/60" />
            <h2 className="font-display text-lg font-semibold text-white">
              {conversations.length === 0
                ? 'No chats saved yet'
                : 'No chats matched your search'}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              {conversations.length === 0
                ? 'Start a free, unlimited conversation with Super SOM and it will appear here separately.'
                : 'Try a different keyword or clear your search filter.'}
            </p>
            <button
              type="button"
              onClick={onNewChat}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Sparkles className="h-4 w-4" />
              <span>Start Free Chat</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {(['Today', 'Yesterday', 'Previous'] as const).map((bucket) => {
              const items = grouped[bucket];
              if (items.length === 0) return null;

              return (
                <section key={bucket} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {bucket} ({items.length})
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {items.map((conv) => {
                      const isActive = conv.id === activeId;
                      const timeStr = new Date(conv.updatedAt).toLocaleString(
                        undefined,
                        {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        }
                      );
                      const lastMsg =
                        conv.messages[conv.messages.length - 1]?.text ||
                        conv.messages[0]?.text ||
                        'Tap to load & continue this separate chat';

                      return (
                        <div
                          key={conv.id}
                          className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                            isActive
                              ? 'border-indigo-400/60 bg-indigo-500/20 ring-1 ring-indigo-400/40'
                              : 'border-indigo-400/20 bg-[#0D132E]/90 hover:border-indigo-400/45 hover:bg-[#131B42]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectConversation(conv.id)}
                            className="text-left focus-visible:outline-none"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span>Separate Chat</span>
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {timeStr}
                              </span>
                            </div>

                            <h3 className="line-clamp-1 font-display text-base font-semibold text-white">
                              {conv.title}
                            </h3>

                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                              {lastMsg}
                            </p>
                          </button>

                          <div className="mt-4 flex items-center justify-between border-t border-indigo-400/10 pt-3">
                            <button
                              type="button"
                              onClick={() => onSelectConversation(conv.id)}
                              className="text-xs font-semibold text-indigo-300 transition-colors hover:text-white"
                            >
                              Open chat →
                            </button>

                            <div className="flex items-center gap-3">
                              {conv.messages.length > 0 && (
                                <span className="font-mono text-[11px] text-slate-500">
                                  {conv.messages.length} msgs
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteConversation(conv.id)}
                                aria-label={`Delete ${conv.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
