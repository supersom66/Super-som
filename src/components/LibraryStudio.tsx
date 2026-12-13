import { useState } from 'react';
import {
  BookOpen,
  Code2,
  Image as ImageIcon,
  MessageSquare,
  Music,
  Trash2,
} from 'lucide-react';
import type { Conversation } from '../types/chat';

interface LibraryStudioProps {
  conversations: Conversation[];
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
}

function isMediaConversation(c: Conversation): boolean {
  const t = c.title.toLowerCase();
  if (/\b(image|song|music|track|video|art|poster|cover|album|gaana|gana)\b/.test(t)) {
    return true;
  }
  return c.messages.some((m) => Boolean(m.songTrack || m.image));
}

function isSongConversation(c: Conversation): boolean {
  const t = c.title.toLowerCase();
  if (/\b(song|music|track|album|gaana|gana)\b/.test(t)) {
    return true;
  }
  return c.messages.some((m) => Boolean(m.songTrack));
}

function isCodeConversation(c: Conversation): boolean {
  const t = c.title.toLowerCase();
  if (/\b(code|script|python|typescript|javascript|html|css|react|fix|debug|api|sql|bug)\b/.test(t)) {
    return true;
  }
  return c.messages.some((m) => m.text.includes('```'));
}

export function LibraryStudio({
  conversations,
  onSelectConversation,
  onDeleteConversation,
}: LibraryStudioProps) {
  const [filterTab, setFilterTab] = useState<'all' | 'chats' | 'media' | 'code'>('all');

  const filteredConversations = conversations.filter((c) => {
    if (filterTab === 'chats') return true;
    if (filterTab === 'media') return isMediaConversation(c);
    if (filterTab === 'code') return isCodeConversation(c);
    return true;
  });

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-300">
            <BookOpen className="h-4 w-4" />
            <span>Super SOM Workspace Library</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
            My Library
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Browse and manage your saved chats, media generations, code projects, and creative artifacts.
          </p>
        </div>

        {/* Filter tabs */}
        <div className="flex flex-wrap gap-1 rounded-2xl bg-[#090F28] p-1.5 border border-indigo-400/20 max-w-md">
          {(
            [
              { id: 'all', label: 'All Items' },
              { id: 'chats', label: 'Conversations' },
              { id: 'media', label: 'Media & Art' },
              { id: 'code', label: 'Code & Dev' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`flex-1 rounded-xl px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                filterTab === tab.id
                  ? 'bg-indigo-500/25 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content list */}
        {filteredConversations.length === 0 ? (
          <div className="rounded-3xl border border-indigo-400/20 bg-[#0D132E]/80 p-8 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-indigo-300/60 mb-2" />
            <h3 className="font-semibold text-white text-base">
              {filterTab === 'all' ? 'Your library is fresh' : 'No matching items yet'}
            </h3>
            <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
              Start chatting, generating songs, creating art, or writing code to build your personalized Super SOM library.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredConversations.map((conv) => {
              const dateStr = new Date(conv.updatedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              const isCode = isCodeConversation(conv);
              const isSong = isSongConversation(conv);
              const isMedia = isMediaConversation(conv);

              const Icon = isSong
                ? Music
                : isMedia
                  ? ImageIcon
                  : isCode
                    ? Code2
                    : MessageSquare;
              const categoryLabel = isSong
                ? 'Song & Music'
                : isMedia
                  ? 'Media Session'
                  : isCode
                    ? 'Code Project'
                    : 'Chat Session';

              return (
                <div
                  key={conv.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-indigo-400/20 bg-[#0D132E]/90 p-4 transition-all hover:border-indigo-400/40 hover:bg-[#121A3D]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-indigo-300">
                        <Icon className="h-4 w-4" />
                        <span>{categoryLabel}</span>
                      </div>
                      <span className="text-[11px] text-slate-500">{dateStr}</span>
                    </div>

                    <h3 className="font-semibold text-white text-sm line-clamp-2">
                      {conv.title}
                    </h3>

                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {conv.messages[0]?.text || 'Tap to open and continue in Super SOM'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between pt-3 border-t border-indigo-400/10">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="text-xs font-semibold text-indigo-300 hover:text-white transition-colors"
                    >
                      Open in Super SOM →
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label="Delete item"
                      className="text-slate-500 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
