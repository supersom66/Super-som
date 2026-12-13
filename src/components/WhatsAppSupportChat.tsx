import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Play,
  Reply,
  Search,
  SendHorizontal,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CameraCaptureModal } from './CameraCaptureModal';
import {
  SUPPORT_STICKERS,
  SupportStickerArt,
  WHATSAPP_EMOJI_GROUPS,
} from './SupportStickers';
import {
  deleteSupportMessage,
  downloadSupportMediaFile,
  ensureSupportThreadForUser,
  fetchSupportMediaBlobUrl,
  markSupportMessageStatus,
  resetSupportUnreadCount,
  sendSupportMessage,
  setSupportPresence,
  setSupportTyping,
  subscribeAllSupportThreadsAdmin,
  subscribeSupportMessages,
  subscribeUserSupportThread,
  uploadSupportMedia,
} from '../lib/firestoreSupport';
import type {
  ChatImage,
  SupportMessage,
  SupportMessageKind,
  SupportReplyRef,
  SupportSenderRole,
  SupportThread,
} from '../types/chat';

interface WhatsAppSupportChatProps {
  user: User;
  isOwnerAdmin: boolean;
  initialThreadId?: string | null;
  onBackToStudio?: () => void;
}

interface PendingMediaDraft {
  kind: 'image' | 'video' | 'document';
  blob: Blob;
  previewUrl: string;
  fileName: string;
  mimeType: string;
  size: number;
  caption: string;
}

function formatMessageTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatThreadTime(ms: number): string {
  if (!ms) return '';
  const date = new Date(ms);
  const now = new Date();
  const startToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startYesterday = startToday - 86_400_000;
  if (ms >= startToday) {
    return formatMessageTime(ms);
  }
  if (ms >= startYesterday) {
    return 'Yesterday';
  }
  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function getDateSeparatorLabel(ms: number): string {
  const date = new Date(ms);
  const now = new Date();
  const startToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startYesterday = startToday - 86_400_000;
  if (ms >= startToday) return 'Today';
  if (ms >= startYesterday) return 'Yesterday';
  return date.toLocaleDateString([], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatDurationClock(sec: number): string {
  const clean = Math.max(0, Math.floor(sec));
  const m = Math.floor(clean / 60);
  const s = clean % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'File';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getExtensionBadge(name?: string, mime?: string): string {
  if (name && name.includes('.')) {
    const ext = name.split('.').pop()?.trim().toUpperCase();
    if (ext && ext.length <= 5) return ext;
  }
  if (mime) {
    const part = mime.split('/').pop()?.split(';')[0].trim().toUpperCase();
    if (part && part.length <= 5) return part;
  }
  return 'FILE';
}

function base64ImageToBlob(img: ChatImage): Blob {
  const bin = atob(img.data);
  const len = bin.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return new Blob([arr], { type: img.mimeType || 'image/jpeg' });
}

function renderMessageStatusTicks(
  status: SupportMessage['status'],
  sizeClass = 'h-3.5 w-3.5'
) {
  if (status === 'seen') {
    return (
      <CheckCheck
        className={`${sizeClass} shrink-0 text-[#53bdeb]`}
        aria-label="Seen"
      />
    );
  }
  if (status === 'delivered') {
    return (
      <CheckCheck
        className={`${sizeClass} shrink-0 text-[#8696a0]`}
        aria-label="Delivered"
      />
    );
  }
  return (
    <Check
      className={`${sizeClass} shrink-0 text-[#8696a0]`}
      aria-label="Sent"
    />
  );
}

function buildWaveformHeights(seedId: string, count = 24): number[] {
  const heights: number[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seedId.length; i++) {
    hash ^= seedId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = 0; i < count; i++) {
    hash ^= i * 31 + 7;
    hash = Math.imul(hash, 16777619);
    const val = Math.abs(hash % 100);
    heights.push(24 + (val % 72));
  }
  return heights;
}

function AuthenticatedImageView({
  mediaId,
  alt,
  onOpenFull,
}: {
  mediaId: string;
  alt: string;
  onOpenFull: (url: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void fetchSupportMediaBlobUrl(mediaId)
      .then((blobUrl) => {
        if (!cancelled) setUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (failed) {
    return (
      <div className="flex h-44 w-64 items-center justify-center rounded-lg bg-black/30 text-xs text-[#8696a0]">
        Photo unavailable
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex h-48 w-64 items-center justify-center rounded-lg bg-black/25">
        <Loader2 className="h-5 w-5 animate-spin text-[#00a884]" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenFull(url)}
      className="block w-full overflow-hidden rounded-lg focus:outline-none"
    >
      <img
        src={url}
        alt={alt}
        className="max-h-72 w-full min-w-[210px] rounded-lg object-cover transition-opacity hover:opacity-95"
      />
    </button>
  );
}

function AuthenticatedVideoView({ mediaId }: { mediaId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void fetchSupportMediaBlobUrl(mediaId)
      .then((blobUrl) => {
        if (!cancelled) setUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (failed) {
    return (
      <div className="flex h-44 w-64 items-center justify-center rounded-lg bg-black/30 text-xs text-[#8696a0]">
        Video unavailable
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex h-48 w-64 items-center justify-center rounded-lg bg-black/25">
        <Loader2 className="h-5 w-5 animate-spin text-[#00a884]" />
      </div>
    );
  }

  return (
    <video
      src={url}
      controls
      playsInline
      preload="metadata"
      className="max-h-72 w-full min-w-[230px] rounded-lg bg-black"
    />
  );
}

function VoiceNoteBubble({
  message,
  isMine,
}: {
  message: SupportMessage;
  isMine: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(message.voiceDurationSec || 0);
  const [error, setError] = useState(false);

  const bars = useMemo(
    () => buildWaveformHeights(message.messageId, 24),
    [message.messageId]
  );

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const ensureAudioAndToggle = async () => {
    if (!message.mediaId) return;
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioRef.current.play().catch(() => setError(true));
        setIsPlaying(true);
      }
      return;
    }

    setIsLoading(true);
    setError(false);
    try {
      const url = audioUrl || (await fetchSupportMediaBlobUrl(message.mediaId));
      setAudioUrl(url);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(Math.round(audio.duration));
        }
      };
      audio.ontimeupdate = () => {
        setElapsed(audio.currentTime);
      };
      audio.onended = () => {
        setIsPlaying(false);
        setElapsed(0);
      };
      audio.onerror = () => {
        setIsPlaying(false);
        setError(true);
      };
      await audio.play();
      setIsPlaying(true);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const totalSec = duration > 0 ? duration : message.voiceDurationSec || 1;
  const progress = totalSec > 0 ? Math.min(1, elapsed / totalSec) : 0;

  return (
    <div className="flex min-w-[235px] max-w-[290px] items-center gap-2.5 py-0.5">
      <button
        type="button"
        onClick={() => void ensureAudioAndToggle()}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
          isMine
            ? 'bg-[#02735e] text-white hover:bg-[#02846c]'
            : 'bg-[#2a3942] text-[#e9edef] hover:bg-[#374852]'
        }`}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          className="flex h-7 cursor-pointer items-center gap-[2px]"
          onClick={(e) => {
            if (!audioRef.current || !totalSec) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            audioRef.current.currentTime = ratio * (audioRef.current.duration || totalSec);
            setElapsed(audioRef.current.currentTime);
          }}
        >
          {bars.map((h, idx) => {
            const filled = idx / bars.length <= progress;
            return (
              <span
                key={idx}
                className={`w-[3px] flex-1 rounded-full transition-colors ${
                  filled
                    ? isMine
                      ? 'bg-[#53bdeb]'
                      : 'bg-[#00a884]'
                    : 'bg-[#8696a0]/45'
                }`}
                style={{ height: `${Math.round((h / 100) * 22)}px` }}
              />
            );
          })}
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#8696a0]">
          <span>
            {error
              ? 'Playback error'
              : isPlaying
                ? formatDurationClock(elapsed)
                : formatDurationClock(totalSec)}
          </span>
          <Mic
            className={`h-3 w-3 ${
              message.status === 'seen' ? 'text-[#53bdeb]' : 'text-[#00a884]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

function linkifySafeText(text: string) {
  const parts = text.split(/(https:\/\/[^\s<>"']+)/g);
  return parts.map((part, idx) => {
    if (/^https:\/\/[^\s<>"']+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#53bdeb] underline decoration-[#53bdeb]/50 hover:decoration-[#53bdeb]"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function WhatsAppSupportChat({
  user,
  isOwnerAdmin,
  initialThreadId = null,
  onBackToStudio,
}: WhatsAppSupportChatProps) {
  const myRole: SupportSenderRole = isOwnerAdmin ? 'admin' : 'user';

  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    isOwnerAdmin ? initialThreadId : user.uid
  );
  const [threadSearch, setThreadSearch] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [showMessageSearch, setShowMessageSearch] = useState(false);

  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [replyTarget, setReplyTarget] = useState<SupportReplyRef | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiDrawer, setShowEmojiDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'emoji' | 'stickers'>('emoji');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<PendingMediaDraft | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [downloadingMediaId, setDownloadingMediaId] = useState<string | null>(null);

  // Voice Hold-to-Record state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceLockedMode, setVoiceLockedMode] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceSlideCancel, setVoiceSlideCancel] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const recordPointerStartXRef = useRef<number>(0);
  const recordCancelFlagRef = useRef<boolean>(false);
  const recordLockedRef = useRef<boolean>(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageDomRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingStateRef = useRef<boolean>(false);
  const patchedReceiptIdsRef = useRef<Set<string>>(new Set());

  // Ensure user's own thread exists & sync initialThreadId for admin
  useEffect(() => {
    if (!isOwnerAdmin) {
      setSelectedThreadId(user.uid);
      void ensureSupportThreadForUser(user).catch((err) => {
        console.error('Failed to initialize support thread:', err);
      });
    } else if (initialThreadId) {
      setSelectedThreadId(initialThreadId);
    }
  }, [initialThreadId, isOwnerAdmin, user]);

  // Subscribe to thread(s)
  useEffect(() => {
    if (isOwnerAdmin) {
      return subscribeAllSupportThreadsAdmin((list) => {
        setThreads(list);
      });
    } else {
      return subscribeUserSupportThread(user.uid, (thread) => {
        setThreads(thread ? [thread] : []);
      });
    }
  }, [isOwnerAdmin, user.uid]);

  const activeThread = useMemo(
    () =>
      threads.find((t) => t.threadId === selectedThreadId) ||
      (!isOwnerAdmin ? threads[0] || null : null),
    [isOwnerAdmin, selectedThreadId, threads]
  );

  const activeThreadId = activeThread?.threadId || selectedThreadId;

  // Subscribe to messages for active thread
  useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }
    setLoadingMessages(true);
    patchedReceiptIdsRef.current.clear();
    const unsub = subscribeSupportMessages(activeThreadId, (list) => {
      setMessages(list);
      setLoadingMessages(false);
    });
    return unsub;
  }, [activeThreadId]);

  // Presence heartbeat while Support Chat is open
  useEffect(() => {
    if (!activeThreadId) return;
    void setSupportPresence(activeThreadId, myRole, true);
    const interval = window.setInterval(() => {
      void setSupportPresence(activeThreadId, myRole, true);
    }, 35_000);
    return () => {
      window.clearInterval(interval);
      void setSupportPresence(activeThreadId, myRole, false);
    };
  }, [activeThreadId, myRole]);

  // Mark incoming messages Delivered & Seen when viewing the open thread
  useEffect(() => {
    if (!activeThreadId) return;
    const partnerRole: SupportSenderRole = myRole === 'admin' ? 'user' : 'admin';

    for (const m of messages) {
      if (m.senderRole !== partnerRole || m.deleted) continue;
      if (m.status === 'seen') continue;
      const cacheKey = `${m.messageId}:seen`;
      if (patchedReceiptIdsRef.current.has(cacheKey)) continue;
      patchedReceiptIdsRef.current.add(cacheKey);
      void markSupportMessageStatus(activeThreadId, m.messageId, 'seen');
    }

    if (activeThread) {
      const myUnread =
        myRole === 'admin'
          ? activeThread.adminUnreadCount
          : activeThread.userUnreadCount;
      if (myUnread > 0) {
        void resetSupportUnreadCount(activeThreadId, myRole);
      }
    }
  }, [activeThread, activeThreadId, messages, myRole]);

  // Also for Admin viewing inbox list, mark unread incoming threads as delivered
  useEffect(() => {
    if (!isOwnerAdmin) return;
    // Note: messages in the active thread are already upgraded to 'seen' above.
    // For inactive threads, opening marks them seen automatically.
    void markSupportMessageStatus;
  }, [isOwnerAdmin]);

  // Auto scroll to bottom when new messages arrive
  useEffect(() => {
    if (messageSearch.trim()) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeThreadId, messageSearch]);

  // Cleanup pending media URL & recording streams on unmount
  useEffect(() => {
    return () => {
      if (pendingMedia?.previewUrl) {
        URL.revokeObjectURL(pendingMedia.previewUrl);
      }
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    };
  }, [pendingMedia?.previewUrl]);

  const notifyTypingActivity = useCallback(
    (hasText: boolean) => {
      if (!activeThreadId) return;
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (hasText) {
        if (!lastTypingStateRef.current) {
          lastTypingStateRef.current = true;
          void setSupportTyping(activeThreadId, myRole, true);
        }
        typingTimeoutRef.current = window.setTimeout(() => {
          lastTypingStateRef.current = false;
          void setSupportTyping(activeThreadId, myRole, false);
        }, 2500);
      } else if (lastTypingStateRef.current) {
        lastTypingStateRef.current = false;
        void setSupportTyping(activeThreadId, myRole, false);
      }
    },
    [activeThreadId, myRole]
  );

  const handleSendText = async () => {
    const clean = textInput.trim();
    if (!clean || !activeThreadId || isSending) return;

    setIsSending(true);
    setSendError(null);
    lastTypingStateRef.current = false;
    try {
      if (!isOwnerAdmin) {
        await ensureSupportThreadForUser(user);
      }
      await sendSupportMessage({
        threadId: activeThreadId,
        sender: user,
        senderRole: myRole,
        kind: 'text',
        text: clean,
        replyTo: replyTarget || undefined,
        currentThread: activeThread,
      });
      setTextInput('');
      setReplyTarget(null);
      setShowEmojiDrawer(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendSticker = async (stickerId: string) => {
    if (!activeThreadId || isSending) return;
    setIsSending(true);
    setSendError(null);
    try {
      if (!isOwnerAdmin) {
        await ensureSupportThreadForUser(user);
      }
      await sendSupportMessage({
        threadId: activeThreadId,
        sender: user,
        senderRole: myRole,
        kind: 'sticker',
        text: '',
        stickerId,
        replyTo: replyTarget || undefined,
        currentThread: activeThread,
      });
      setReplyTarget(null);
      setShowEmojiDrawer(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send sticker.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendPendingMedia = async () => {
    if (!pendingMedia || !activeThreadId || isSending) return;
    setIsSending(true);
    setSendError(null);
    try {
      if (!isOwnerAdmin) {
        await ensureSupportThreadForUser(user);
      }
      const uploaded = await uploadSupportMedia({
        fileOrBlob: pendingMedia.blob,
        threadId: activeThreadId,
        originalName: pendingMedia.fileName,
        mimeType: pendingMedia.mimeType,
      });
      await sendSupportMessage({
        threadId: activeThreadId,
        sender: user,
        senderRole: myRole,
        kind: pendingMedia.kind,
        text: pendingMedia.caption.trim(),
        mediaId: uploaded.mediaId,
        mediaMimeType: uploaded.mimeType,
        mediaName: uploaded.originalName,
        mediaSize: uploaded.size,
        replyTo: replyTarget || undefined,
        currentThread: activeThread,
      });
      URL.revokeObjectURL(pendingMedia.previewUrl);
      setPendingMedia(null);
      setReplyTarget(null);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not send file.');
    } finally {
      setIsSending(false);
    }
  };

  const handlePickFile = (
    e: ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video' | 'document'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachMenu(false);
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setSendError('Maximum file size is 25 MB.');
      return;
    }
    setSendError(null);
    const previewUrl = URL.createObjectURL(file);
    setPendingMedia({
      kind,
      blob: file,
      previewUrl,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      caption: '',
    });
  };

  const handleCameraCaptured = (img: ChatImage) => {
    setIsCameraOpen(false);
    setShowAttachMenu(false);
    const blob = base64ImageToBlob(img);
    const previewUrl = URL.createObjectURL(blob);
    setPendingMedia({
      kind: 'image',
      blob,
      previewUrl,
      fileName: img.name || `camera_${Date.now()}.jpg`,
      mimeType: img.mimeType || 'image/jpeg',
      size: blob.size,
      caption: '',
    });
  };

  const stopRecordingTracks = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
  };

  const finishAndSendVoiceBlob = async (blob: Blob, durationSec: number) => {
    if (!activeThreadId || blob.size < 100) return;
    setIsSending(true);
    setSendError(null);
    try {
      if (!isOwnerAdmin) {
        await ensureSupportThreadForUser(user);
      }
      const ext = blob.type.includes('mp4')
        ? 'm4a'
        : blob.type.includes('ogg')
          ? 'ogg'
          : 'webm';
      const uploaded = await uploadSupportMedia({
        fileOrBlob: blob,
        threadId: activeThreadId,
        originalName: `voice_${Date.now()}.${ext}`,
        mimeType: blob.type || 'audio/webm',
      });
      await sendSupportMessage({
        threadId: activeThreadId,
        sender: user,
        senderRole: myRole,
        kind: 'voice',
        text: '',
        mediaId: uploaded.mediaId,
        mediaMimeType: uploaded.mimeType,
        mediaName: uploaded.originalName,
        mediaSize: uploaded.size,
        voiceDurationSec: Math.max(1, durationSec),
        replyTo: replyTarget || undefined,
        currentThread: activeThread,
      });
      setReplyTarget(null);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send voice note.');
    } finally {
      setIsSending(false);
    }
  };

  const startVoiceRecording = async (startX: number) => {
    if (isRecordingVoice || !activeThreadId) return;
    setSendError(null);
    setVoiceHint(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSendError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      recordCancelFlagRef.current = false;
      recordLockedRef.current = false;
      recordPointerStartXRef.current = startX;
      setVoiceSlideCancel(false);
      setVoiceLockedMode(false);

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000)
        );
        const shouldCancel = recordCancelFlagRef.current;
        const mime = recorder.mimeType || chosenType || 'audio/webm';
        const chunks = [...recordChunksRef.current];
        recordChunksRef.current = [];
        stopRecordingTracks();
        setIsRecordingVoice(false);
        setVoiceLockedMode(false);
        setVoiceSlideCancel(false);
        setVoiceSeconds(0);

        if (!shouldCancel && chunks.length > 0) {
          const blob = new Blob(chunks, { type: mime });
          void finishAndSendVoiceBlob(blob, elapsedSec);
        }
      };

      recordStartedAtRef.current = Date.now();
      setVoiceSeconds(0);
      setIsRecordingVoice(true);
      recorder.start(200);
      recordTimerRef.current = window.setInterval(() => {
        setVoiceSeconds(Math.floor((Date.now() - recordStartedAtRef.current) / 1000));
      }, 250);
    } catch {
      stopRecordingTracks();
      setIsRecordingVoice(false);
      setSendError('Microphone permission denied. Please allow mic access to record voice.');
    }
  };

  const stopVoiceRecording = (cancel: boolean) => {
    recordCancelFlagRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopRecordingTracks();
      setIsRecordingVoice(false);
      setVoiceLockedMode(false);
      setVoiceSeconds(0);
    }
  };

  const handleMicPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (isRecordingVoice) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    void startVoiceRecording(e.clientX);
  };

  const handleMicPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!isRecordingVoice || recordLockedRef.current) return;
    const deltaX = e.clientX - recordPointerStartXRef.current;
    setVoiceSlideCancel(deltaX < -60);
  };

  const handleMicPointerUp = () => {
    if (!isRecordingVoice || recordLockedRef.current) return;
    const heldMs = Date.now() - recordStartedAtRef.current;
    if (voiceSlideCancel) {
      stopVoiceRecording(true);
      return;
    }
    if (heldMs < 420) {
      // Short click/tap -> switch into locked recording bar with Trash & Send buttons!
      recordLockedRef.current = true;
      setVoiceLockedMode(true);
      setVoiceHint('Recording locked — tap Send when ready');
      return;
    }
    stopVoiceRecording(false);
  };

  const handleDeleteMessage = async (msg: SupportMessage) => {
    if (!activeThreadId) return;
    setActiveActionMsgId(null);
    const nonDeletedLatest = messages[messages.length - 1]?.messageId === msg.messageId;
    try {
      await deleteSupportMessage({
        threadId: activeThreadId,
        message: msg,
        actorRole: myRole,
        isLatestMessage: nonDeletedLatest,
      });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleStartReply = (msg: SupportMessage) => {
    setActiveActionMsgId(null);
    setReplyTarget({
      messageId: msg.messageId,
      senderName:
        msg.senderId === user.uid
          ? 'You'
          : msg.senderRole === 'admin'
            ? 'Talha (Admin Support)'
            : msg.senderName,
      senderRole: msg.senderRole,
      kind: msg.kind,
      previewText:
        msg.kind === 'image'
          ? msg.text || 'Photo'
          : msg.kind === 'video'
            ? msg.text || 'Video'
            : msg.kind === 'voice'
              ? `Voice message (${formatDurationClock(msg.voiceDurationSec || 1)})`
              : msg.kind === 'document'
                ? msg.mediaName || 'Document'
                : msg.kind === 'sticker'
                  ? 'Sticker'
                  : msg.text.slice(0, 120),
    });
  };

  const scrollToQuotedMessage = (targetId: string) => {
    const el = messageDomRefs.current.get(targetId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === targetId ? null : prev));
    }, 1500);
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.userName.toLowerCase().includes(q) ||
        t.userEmail.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
    );
  }, [threadSearch, threads]);

  const displayedMessages = useMemo(() => {
    const q = messageSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        !m.deleted &&
        (m.text.toLowerCase().includes(q) ||
          (m.mediaName && m.mediaName.toLowerCase().includes(q)))
    );
  }, [messageSearch, messages]);

  const partnerStatusText = useMemo(() => {
    if (!activeThread) return 'Admin Support · Super SOM';
    if (isOwnerAdmin) {
      if (activeThread.userTyping) return 'typing...';
      if (
        activeThread.userOnline &&
        Date.now() - activeThread.userLastActiveAt < 120_000
      ) {
        return 'online';
      }
      if (activeThread.userLastActiveAt) {
        return `last seen ${formatThreadTime(activeThread.userLastActiveAt)}`;
      }
      return activeThread.userEmail || 'User';
    } else {
      if (activeThread.adminTyping) return 'typing...';
      return 'online';
    }
  }, [activeThread, isOwnerAdmin]);

  const partnerTyping = isOwnerAdmin
    ? Boolean(activeThread?.userTyping)
    : Boolean(activeThread?.adminTyping);

  const showMobileThreadList = isOwnerAdmin && !selectedThreadId;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#0b141a] text-[#e9edef]">
      {/* Hidden native pickers */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'image')}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'video')}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.txt,.csv,.json,.md,.doc,.docx,.xlsx,.pptx,.zip,.mp3,.wav,.ogg,.m4a,audio/*,application/pdf"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'document')}
      />

      {/* ADMIN LEFT THREAD LIST PANE (WhatsApp Chats List) */}
      {isOwnerAdmin && (
        <aside
          className={`${
            showMobileThreadList ? 'flex w-full' : 'hidden md:flex md:w-[320px] lg:w-[350px]'
          } shrink-0 flex-col border-r border-[#222e35] bg-[#111b21]`}
        >
          {/* Left Header */}
          <div className="flex h-[60px] shrink-0 items-center justify-between bg-[#202c33] px-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#00a884] text-sm font-bold text-[#111b21]">
                TA
              </div>
              <div>
                <div className="text-sm font-semibold text-[#e9edef]">
                  Support Chats
                </div>
                <div className="text-[11px] text-[#8696a0]">
                  Talha · Admin Support
                </div>
              </div>
            </div>
            {onBackToStudio && (
              <button
                type="button"
                onClick={onBackToStudio}
                className="rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-medium text-[#e9edef] hover:bg-[#374852]"
              >
                Orders
              </button>
            )}
          </div>

          {/* Search box */}
          <div className="border-b border-[#222e35] px-3 py-2">
            <div className="flex h-9 items-center gap-2.5 rounded-lg bg-[#202c33] px-3">
              <Search className="h-4 w-4 shrink-0 text-[#8696a0]" />
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search or start new chat"
                className="w-full bg-transparent text-xs text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
              />
              {threadSearch && (
                <button
                  type="button"
                  onClick={() => setThreadSearch('')}
                  className="text-[#8696a0] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Chats List */}
          <div className="fita-scroll min-h-0 flex-1 overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-[#8696a0]">
                No support conversations yet. When users message Support, they appear live here.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = t.threadId === activeThreadId;
                const isUserOnlineNow =
                  t.userOnline && Date.now() - t.userLastActiveAt < 120_000;
                return (
                  <button
                    key={t.threadId}
                    type="button"
                    onClick={() => setSelectedThreadId(t.threadId)}
                    className={`flex w-full items-center gap-3 border-b border-[#222e35]/70 px-3.5 py-3 text-left transition-colors ${
                      isSelected ? 'bg-[#2a3942]' : 'hover:bg-[#202c33]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {t.userPhotoURL ? (
                        <img
                          src={t.userPhotoURL}
                          alt={t.userName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#374852] text-sm font-bold text-[#e9edef]">
                          {(t.userName || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                      {isUserOnlineNow && (
                        <span
                          className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#111b21] bg-[#00a884]"
                          title="Online"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-[#e9edef]">
                          {t.userName}
                        </span>
                        <span
                          className={`shrink-0 text-[11px] ${
                            t.adminUnreadCount > 0
                              ? 'font-semibold text-[#00a884]'
                              : 'text-[#8696a0]'
                          }`}
                        >
                          {formatThreadTime(t.lastMessageAt)}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1 text-xs">
                          {t.userTyping ? (
                            <span className="font-medium text-[#00a884]">
                              typing...
                            </span>
                          ) : (
                            <span className="truncate text-[#8696a0]">
                              {t.lastSenderRole === 'admin' ? 'You: ' : ''}
                              {t.lastMessagePreview || 'No messages yet'}
                            </span>
                          )}
                        </div>
                        {t.adminUnreadCount > 0 && (
                          <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#00a884] px-1.5 text-[11px] font-bold text-[#111b21]">
                            {t.adminUnreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* MAIN WHATSAPP CHAT PANE */}
      <section
        className={`${
          showMobileThreadList ? 'hidden md:flex' : 'flex'
        } relative min-w-0 flex-1 flex-col bg-[#0b141a]`}
      >
        {/* Subtle WhatsApp SVG Doodle Wallpaper */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.045]"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="wa-doodle-bg"
              width="120"
              height="120"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="20" cy="24" r="8" fill="none" stroke="#e9edef" strokeWidth="1.5" />
              <path
                d="M65 18 L75 28 L60 34 Z"
                fill="none"
                stroke="#e9edef"
                strokeWidth="1.5"
              />
              <rect
                x="92"
                y="18"
                width="14"
                height="14"
                rx="4"
                fill="none"
                stroke="#e9edef"
                strokeWidth="1.5"
              />
              <path
                d="M18 72 Q28 60 38 72 T58 72"
                fill="none"
                stroke="#e9edef"
                strokeWidth="1.5"
              />
              <circle cx="88" cy="78" r="9" fill="none" stroke="#e9edef" strokeWidth="1.5" />
              <path
                d="M24 104 L34 94 M34 104 L24 94"
                stroke="#e9edef"
                strokeWidth="1.5"
              />
              <path
                d="M72 100 C72 95 80 95 80 100 C80 106 72 110 72 110 C72 110 64 106 64 100 C64 95 72 95 72 100 Z"
                fill="none"
                stroke="#e9edef"
                strokeWidth="1.4"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#wa-doodle-bg)" />
        </svg>

        {isOwnerAdmin && !activeThreadId ? (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#202c33] text-[#00a884]">
              <Sparkles className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-[#e9edef]">
              Super SOM Admin Support
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#8696a0]">
              Select a user conversation from the left list to send messages, photos, videos, voice notes, files, emojis, and stickers in real time.
            </p>
          </div>
        ) : (
          <>
            {/* Top WhatsApp Chat Header */}
            <header className="relative z-20 flex h-[60px] shrink-0 items-center justify-between gap-2 border-b border-[#222e35] bg-[#202c33] px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                {isOwnerAdmin && (
                  <button
                    type="button"
                    onClick={() => setSelectedThreadId(null)}
                    aria-label="Back to chats"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#aebac1] hover:bg-[#2a3942] md:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}

                {isOwnerAdmin ? (
                  activeThread?.userPhotoURL ? (
                    <img
                      src={activeThread.userPhotoURL}
                      alt={activeThread.userName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#374852] text-sm font-bold text-white">
                      {(activeThread?.userName || 'U').charAt(0).toUpperCase()}
                    </div>
                  )
                ) : (
                  <div className="relative shrink-0">
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80"
                      alt="Talha Admin Support"
                      className="h-10 w-10 rounded-full object-cover border border-[#00a884]/40"
                    />
                    <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#202c33] bg-[#25d366]" title="Online" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#e9edef] sm:text-[15px]">
                    {isOwnerAdmin
                      ? activeThread?.userName || 'User'
                      : 'Talha · Admin Support'}
                  </div>
                  <div
                    className={`truncate text-xs ${
                      partnerTyping
                        ? 'font-medium text-[#00a884]'
                        : partnerStatusText === 'online'
                          ? 'text-[#00a884]'
                          : 'text-[#8696a0]'
                    }`}
                  >
                    {partnerStatusText}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowMessageSearch((v) => !v);
                    setMessageSearch('');
                  }}
                  aria-label="Search messages"
                  title="Search messages"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#aebac1] hover:bg-[#2a3942] hover:text-white"
                >
                  <Search className="h-4.5 w-4.5" />
                </button>
              </div>
            </header>

            {showMessageSearch && (
              <div className="relative z-20 flex items-center gap-2 border-b border-[#222e35] bg-[#111b21] px-4 py-2">
                <Search className="h-4 w-4 text-[#8696a0]" />
                <input
                  type="text"
                  value={messageSearch}
                  onChange={(e) => setMessageSearch(e.target.value)}
                  placeholder="Search messages in this chat..."
                  autoFocus
                  className="flex-1 bg-transparent text-xs text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowMessageSearch(false);
                    setMessageSearch('');
                  }}
                  className="text-[#8696a0] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Messages Scroll Canvas */}
            <div
              className="fita-scroll relative z-10 min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 md:px-10"
              onClick={() => {
                setActiveActionMsgId(null);
                setShowAttachMenu(false);
              }}
            >
              {loadingMessages ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#00a884]" />
                </div>
              ) : displayedMessages.length === 0 ? (
                <div className="mx-auto mt-6 max-w-sm rounded-xl bg-[#182229]/95 px-4 py-3 text-center text-xs text-[#8696a0] shadow-sm">
                  <p className="font-medium text-[#ffd279]">
                    Super SOM Direct Support Chat
                  </p>
                  <p className="mt-1 leading-relaxed">
                    Send text, photos from camera or gallery, videos, hold-to-record voice notes, PDFs, songs, emojis, and stickers directly.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {displayedMessages.map((msg, index) => {
                    const prevMsg = index > 0 ? displayedMessages[index - 1] : null;
                    const showDateDivider =
                      !prevMsg ||
                      new Date(prevMsg.createdAt).toDateString() !==
                        new Date(msg.createdAt).toDateString();
                    const isMine = msg.senderRole === myRole;
                    const isFirstInGroup =
                      !prevMsg ||
                      showDateDivider ||
                      prevMsg.senderRole !== msg.senderRole;
                    const isHighlighted = highlightedMsgId === msg.messageId;
                    const canDelete =
                      isOwnerAdmin || msg.senderId === user.uid;
                    const showMenuForThis = activeActionMsgId === msg.messageId;

                    return (
                      <div key={msg.messageId}>
                        {showDateDivider && (
                          <div className="my-3 flex justify-center">
                            <span className="rounded-lg bg-[#182229] px-3 py-1 text-[11px] font-medium text-[#8696a0] shadow-xs">
                              {getDateSeparatorLabel(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          ref={(el) => {
                            if (el) {
                              messageDomRefs.current.set(msg.messageId, el);
                            } else {
                              messageDomRefs.current.delete(msg.messageId);
                            }
                          }}
                          className={`flex ${isMine ? 'justify-end' : 'justify-start'} ${
                            isFirstInGroup ? 'mt-2' : 'mt-0.5'
                          }`}
                        >
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                            className={`group relative max-w-[85%] sm:max-w-[70%] md:max-w-[62%] transition-all ${
                              isHighlighted
                                ? 'ring-2 ring-[#00a884] ring-offset-2 ring-offset-[#0b141a] rounded-xl'
                                : ''
                            } ${
                              msg.kind === 'sticker' && !msg.deleted
                                ? 'px-1 py-1'
                                : isMine
                                  ? `rounded-lg ${
                                      isFirstInGroup ? 'rounded-tr-none' : ''
                                    } bg-[#005c4b] px-2.5 py-1.5 text-[#e9edef] shadow-xs`
                                  : `rounded-lg ${
                                      isFirstInGroup ? 'rounded-tl-none' : ''
                                    } bg-[#202c33] px-2.5 py-1.5 text-[#e9edef] shadow-xs`
                            }`}
                          >
                            {/* Classic WhatsApp corner tail on first bubble of group */}
                            {isFirstInGroup && msg.kind !== 'sticker' && (
                              <span
                                aria-hidden="true"
                                className={`absolute top-0 h-3 w-2.5 ${
                                  isMine
                                    ? '-right-2 bg-[#005c4b] [clip-path:polygon(0_0,100%_0,0_100%)]'
                                    : '-left-2 bg-[#202c33] [clip-path:polygon(0_0,100%_0,100%_100%)]'
                                }`}
                              />
                            )}

                            {/* Chevron Action Trigger (Reply / Delete) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveActionMsgId((prev) =>
                                  prev === msg.messageId ? null : msg.messageId
                                );
                              }}
                              aria-label="Message actions"
                              className={`absolute top-1 right-1 z-10 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/35 text-[#e9edef] transition-opacity sm:opacity-0 sm:group-hover:opacity-100 ${
                                showMenuForThis ? '!opacity-100' : ''
                              }`}
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>

                            {/* Context Action Popover */}
                            {showMenuForThis && (
                              <div
                                className={`absolute top-7 z-30 flex items-center gap-1 rounded-xl border border-[#2a3942] bg-[#233138] p-1 shadow-xl ${
                                  isMine ? 'right-1' : 'left-1'
                                }`}
                              >
                                {!msg.deleted && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartReply(msg)}
                                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#e9edef] hover:bg-[#2a3942] whitespace-nowrap"
                                  >
                                    <Reply className="h-3.5 w-3.5 text-[#00a884]" />
                                    <span>Reply</span>
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMessage(msg)}
                                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>{msg.deleted ? 'Remove' : 'Delete'}</span>
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Quoted Reply Preview */}
                            {msg.replyTo && !msg.deleted && (
                              <button
                                type="button"
                                onClick={() =>
                                  scrollToQuotedMessage(msg.replyTo!.messageId)
                                }
                                className={`mb-1.5 flex w-full flex-col rounded-md border-l-4 px-2.5 py-1.5 text-left ${
                                  isMine
                                    ? 'border-[#53bdeb] bg-black/20'
                                    : 'border-[#00a884] bg-black/20'
                                }`}
                              >
                                <span
                                  className={`text-[11px] font-semibold ${
                                    msg.replyTo.senderRole === 'admin'
                                      ? 'text-[#00a884]'
                                      : 'text-[#53bdeb]'
                                  }`}
                                >
                                  {msg.replyTo.senderName}
                                </span>
                                <span className="truncate text-xs text-[#aebac1]">
                                  {msg.replyTo.previewText || msg.replyTo.kind}
                                </span>
                              </button>
                            )}

                            {/* Deleted Tombstone */}
                            {msg.deleted ? (
                              <div className="flex items-center gap-1.5 pr-4 text-[13px] italic text-[#8696a0]">
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                <span>This message was deleted</span>
                              </div>
                            ) : msg.kind === 'sticker' ? (
                              <div className="relative inline-block">
                                <SupportStickerArt stickerId={msg.stickerId} />
                                <div className="mt-0.5 flex items-center justify-end gap-1 rounded-full bg-[#111b21]/85 px-2 py-0.5 text-[10px] text-[#aebac1] w-fit ml-auto">
                                  <span>{formatMessageTime(msg.createdAt)}</span>
                                  {isMine && renderMessageStatusTicks(msg.status)}
                                </div>
                              </div>
                            ) : (
                              <>
                                {/* Photo */}
                                {msg.kind === 'image' && msg.mediaId && (
                                  <div className="mb-1">
                                    <AuthenticatedImageView
                                      mediaId={msg.mediaId}
                                      alt={msg.text || msg.mediaName || 'Photo'}
                                      onOpenFull={(u) => setLightboxImageUrl(u)}
                                    />
                                  </div>
                                )}

                                {/* Video */}
                                {msg.kind === 'video' && msg.mediaId && (
                                  <div className="mb-1">
                                    <AuthenticatedVideoView mediaId={msg.mediaId} />
                                  </div>
                                )}

                                {/* Voice Note */}
                                {msg.kind === 'voice' && (
                                  <VoiceNoteBubble message={msg} isMine={isMine} />
                                )}

                                {/* Document / File / Song */}
                                {msg.kind === 'document' && msg.mediaId && (
                                  <div className="mb-1 flex min-w-[230px] items-center justify-between gap-2.5 rounded-lg bg-black/20 p-2.5">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-[#2a3942] text-[10px] font-bold text-[#00a884]">
                                        {msg.mediaMimeType?.startsWith('audio/') ? (
                                          <FileAudio className="h-5 w-5 text-[#53bdeb]" />
                                        ) : (
                                          <span>
                                            {getExtensionBadge(
                                              msg.mediaName,
                                              msg.mediaMimeType
                                            )}
                                          </span>
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="truncate text-xs font-medium text-[#e9edef]">
                                          {msg.mediaName || 'Document'}
                                        </div>
                                        <div className="text-[11px] text-[#8696a0]">
                                          {formatFileSize(msg.mediaSize)}
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      disabled={downloadingMediaId === msg.mediaId}
                                      onClick={() => {
                                        if (!msg.mediaId) return;
                                        setDownloadingMediaId(msg.mediaId);
                                        void downloadSupportMediaFile(
                                          msg.mediaId,
                                          msg.mediaName || 'support-file'
                                        ).finally(() =>
                                          setDownloadingMediaId(null)
                                        );
                                      }}
                                      aria-label={`Download ${msg.mediaName || 'file'}`}
                                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#8696a0]/30 text-[#e9edef] hover:bg-[#2a3942]"
                                    >
                                      {downloadingMediaId === msg.mediaId ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <Download className="h-4 w-4" />
                                      )}
                                    </button>
                                  </div>
                                )}

                                {/* Text or Caption */}
                                {msg.text && (
                                  <div className="whitespace-pre-wrap break-words pr-12 text-[14px] leading-snug">
                                    {linkifySafeText(msg.text)}
                                  </div>
                                )}
                              </>
                            )}

                            {/* Timestamp + Ticks Footer (non-sticker) */}
                            {msg.kind !== 'sticker' && (
                              <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-[#aebac1]/85 select-none">
                                <span>{formatMessageTime(msg.createdAt)}</span>
                                {isMine &&
                                  !msg.deleted &&
                                  renderMessageStatusTicks(msg.status)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Error / Hint Banner */}
            {(sendError || voiceHint) && (
              <div className="relative z-20 flex items-center justify-between gap-2 bg-[#182229] px-4 py-1.5 text-xs">
                <span className={sendError ? 'text-rose-300' : 'text-[#00a884]'}>
                  {sendError || voiceHint}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSendError(null);
                    setVoiceHint(null);
                  }}
                  className="text-[#8696a0] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Emoji & Sticker Drawer */}
            {showEmojiDrawer && (
              <div className="relative z-20 border-t border-[#222e35] bg-[#202c33] px-3 py-2.5">
                <div className="mb-2 flex items-center justify-between border-b border-[#2a3942] pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerTab('emoji')}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        drawerTab === 'emoji'
                          ? 'bg-[#00a884] text-[#111b21]'
                          : 'bg-[#2a3942] text-[#aebac1] hover:text-white'
                      }`}
                    >
                      Emojis
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerTab('stickers')}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        drawerTab === 'stickers'
                          ? 'bg-[#00a884] text-[#111b21]'
                          : 'bg-[#2a3942] text-[#aebac1] hover:text-white'
                      }`}
                    >
                      Stickers
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEmojiDrawer(false)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8696a0] hover:bg-[#2a3942] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {drawerTab === 'emoji' ? (
                  <div className="fita-scroll max-h-48 space-y-2.5 overflow-y-auto pr-1">
                    {WHATSAPP_EMOJI_GROUPS.map((group) => (
                      <div key={group.label}>
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8696a0]">
                          {group.label}
                        </div>
                        <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
                          {group.emojis.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                if (pendingMedia) {
                                  setPendingMedia((prev) =>
                                    prev ? { ...prev, caption: `${prev.caption}${em}` } : prev
                                  );
                                } else {
                                  const next = `${textInput}${em}`;
                                  setTextInput(next);
                                  notifyTypingActivity(true);
                                }
                              }}
                              className="flex h-9 items-center justify-center rounded-lg text-xl hover:bg-[#2a3942]"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="fita-scroll grid max-h-52 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-6">
                    {SUPPORT_STICKERS.map((sticker) => (
                      <button
                        key={sticker.id}
                        type="button"
                        disabled={isSending}
                        onClick={() => void handleSendSticker(sticker.id)}
                        className="flex flex-col items-center justify-center rounded-xl bg-[#111b21] p-2 transition-transform hover:scale-105 hover:bg-[#2a3942]"
                        title={`Send ${sticker.label} sticker`}
                      >
                        <div className="h-16 w-16">{sticker.renderGraphic()}</div>
                        <span className="mt-1 truncate text-[10px] text-[#aebac1]">
                          {sticker.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Reply Preview Bar above Composer */}
            {replyTarget && (
              <div className="relative z-20 flex items-center justify-between gap-3 border-t border-[#222e35] bg-[#1d282f] px-4 py-2">
                <div className="min-w-0 flex-1 rounded-md border-l-4 border-[#00a884] bg-[#111b21]/70 px-3 py-1.5">
                  <div className="text-xs font-semibold text-[#00a884]">
                    Replying to {replyTarget.senderName}
                  </div>
                  <div className="truncate text-xs text-[#aebac1]">
                    {replyTarget.previewText || replyTarget.kind}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8696a0] hover:bg-[#2a3942] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Bottom WhatsApp Composer Bar */}
            <div className="relative z-20 border-t border-[#222e35] bg-[#202c33] px-2.5 py-2 sm:px-4">
              {/* Attachment Menu Popover */}
              {showAttachMenu && (
                <div className="absolute bottom-16 left-3 z-30 w-56 rounded-2xl border border-[#2a3942] bg-[#233138] p-2 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[#e9edef] hover:bg-[#2a3942]"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
                      <ImageIcon className="h-4 w-4" />
                    </span>
                    <span>Photo from Gallery</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setIsCameraOpen(true);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[#e9edef] hover:bg-[#2a3942]"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
                      <Camera className="h-4 w-4" />
                    </span>
                    <span>Take Photo (Camera)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[#e9edef] hover:bg-[#2a3942]"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/20 text-purple-300">
                      <Film className="h-4 w-4" />
                    </span>
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-[#e9edef] hover:bg-[#2a3942]"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span>Document / PDF / Song</span>
                  </button>
                </div>
              )}

              {isRecordingVoice ? (
                <div className="flex h-11 items-center justify-between gap-2 rounded-full bg-[#2a3942] px-3">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    aria-label="Cancel voice recording"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-rose-400 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>

                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#e9edef]">
                      {formatDurationClock(voiceSeconds)}
                    </span>
                    <span className="truncate text-xs text-[#aebac1]">
                      {voiceSlideCancel
                        ? 'Release to cancel'
                        : voiceLockedMode
                          ? 'Recording voice message...'
                          : 'Hold to record · Slide left to cancel'}
                    </span>
                  </div>

                  {voiceLockedMode && (
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      aria-label="Send voice message"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#111b21] hover:bg-[#06cf9c]"
                    >
                      <SendHorizontal className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-end gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowEmojiDrawer((v) => !v);
                    }}
                    aria-label="Emoji and stickers"
                    title="Emoji & Stickers"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                      showEmojiDrawer
                        ? 'bg-[#2a3942] text-[#00a884]'
                        : 'text-[#8696a0] hover:bg-[#2a3942] hover:text-[#e9edef]'
                    }`}
                  >
                    <Smile className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowEmojiDrawer(false);
                      setShowAttachMenu((v) => !v);
                    }}
                    aria-label="Attach photo, video, or document"
                    title="Attach"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                      showAttachMenu
                        ? 'bg-[#2a3942] text-[#00a884]'
                        : 'text-[#8696a0] hover:bg-[#2a3942] hover:text-[#e9edef]'
                    }`}
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>

                  <div className="flex min-w-0 flex-1 items-end rounded-2xl bg-[#2a3942] px-3 py-1.5">
                    <textarea
                      rows={1}
                      value={textInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTextInput(val);
                        notifyTypingActivity(val.trim().length > 0);
                      }}
                      onKeyDown={handleComposerKeyDown}
                      placeholder="Type a message"
                      className="max-h-28 min-h-[26px] w-full resize-none bg-transparent py-1 text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setIsCameraOpen(true)}
                      aria-label="Camera"
                      title="Take photo with camera"
                      className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8696a0] hover:text-[#e9edef]"
                    >
                      <Camera className="h-4.5 w-4.5" />
                    </button>
                  </div>

                  {textInput.trim().length > 0 ? (
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => void handleSendText()}
                      aria-label="Send message"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#111b21] shadow-sm transition-transform hover:bg-[#06cf9c] active:scale-95 disabled:opacity-50"
                    >
                      {isSending ? (
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      ) : (
                        <SendHorizontal className="h-5 w-5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSending}
                      onPointerDown={handleMicPointerDown}
                      onPointerMove={handleMicPointerMove}
                      onPointerUp={handleMicPointerUp}
                      onPointerCancel={() => stopVoiceRecording(true)}
                      aria-label="Hold to record voice message"
                      title="Hold to record voice message"
                      className="inline-flex h-10 w-10 shrink-0 touch-none items-center justify-center rounded-full bg-[#00a884] text-[#111b21] shadow-sm transition-transform hover:bg-[#06cf9c] active:scale-95 disabled:opacity-50"
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Photo / Video / Document Caption Preview Overlay (WhatsApp Send with Caption) */}
            {pendingMedia && (
              <div className="absolute inset-0 z-40 flex flex-col bg-[#0b141a]">
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#222e35] bg-[#202c33] px-4">
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(pendingMedia.previewUrl);
                      setPendingMedia(null);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#aebac1] hover:bg-[#2a3942] hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <span className="truncate text-sm font-medium text-[#e9edef]">
                    {pendingMedia.kind === 'image'
                      ? 'Send Photo'
                      : pendingMedia.kind === 'video'
                        ? 'Send Video'
                        : 'Send File'}
                  </span>
                  <div className="w-9" />
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
                  {pendingMedia.kind === 'image' ? (
                    <img
                      src={pendingMedia.previewUrl}
                      alt={pendingMedia.fileName}
                      className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                    />
                  ) : pendingMedia.kind === 'video' ? (
                    <video
                      src={pendingMedia.previewUrl}
                      controls
                      playsInline
                      className="max-h-full max-w-full rounded-xl bg-black shadow-2xl"
                    />
                  ) : (
                    <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-[#2a3942] bg-[#202c33] p-6 text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2a3942] text-sm font-bold text-[#00a884]">
                        {getExtensionBadge(
                          pendingMedia.fileName,
                          pendingMedia.mimeType
                        )}
                      </div>
                      <div className="mt-3 w-full truncate text-sm font-semibold text-[#e9edef]">
                        {pendingMedia.fileName}
                      </div>
                      <div className="mt-1 text-xs text-[#8696a0]">
                        {formatFileSize(pendingMedia.size)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2 border-t border-[#222e35] bg-[#202c33] px-3 py-3 sm:px-5">
                  <input
                    type="text"
                    value={pendingMedia.caption}
                    onChange={(e) =>
                      setPendingMedia((prev) =>
                        prev ? { ...prev, caption: e.target.value } : prev
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSendPendingMedia();
                      }
                    }}
                    placeholder="Add a caption..."
                    autoFocus
                    className="h-11 flex-1 rounded-full bg-[#2a3942] px-4 text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void handleSendPendingMedia()}
                    aria-label="Send attachment"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#111b21] shadow-md hover:bg-[#06cf9c] disabled:opacity-50"
                  >
                    {isSending ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <SendHorizontal className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Fullscreen Photo Lightbox */}
        {lightboxImageUrl && (
          <div
            className="fixed inset-0 z-50 flex flex-col bg-black/95"
            onClick={() => setLightboxImageUrl(null)}
          >
            <div className="flex h-14 items-center justify-between px-4">
              <span className="text-sm font-medium text-slate-200">
                Support Photo
              </span>
              <button
                type="button"
                onClick={() => setLightboxImageUrl(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-4">
              <img
                src={lightboxImageUrl}
                alt="Full view"
                onClick={(e) => e.stopPropagation()}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        )}

        {/* Camera Modal (reuses live webcam + mobile capture fallback) */}
        <CameraCaptureModal
          isOpen={isCameraOpen}
          onClose={() => setIsCameraOpen(false)}
          onCaptureImage={handleCameraCaptured}
        />
      </section>
    </div>
  );
}
