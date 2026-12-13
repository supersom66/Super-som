import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  SupportMessage,
  SupportMessageKind,
  SupportMessageStatus,
  SupportReplyRef,
  SupportSenderRole,
  SupportThread,
} from '../types/chat';

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function sanitizeSupportId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || 'id';
}

export function createSupportMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `msg_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 64);
  }
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatSupportPreview(
  kind: SupportMessageKind | 'deleted',
  text?: string,
  mediaName?: string
): string {
  if (kind === 'deleted') return 'This message was deleted';
  const cleanText = (text || '').trim().replace(/\s+/g, ' ');
  let raw = '';
  switch (kind) {
    case 'image':
      raw = cleanText ? `Photo: ${cleanText}` : 'Photo';
      break;
    case 'video':
      raw = cleanText ? `Video: ${cleanText}` : 'Video';
      break;
    case 'voice':
      raw = 'Voice message';
      break;
    case 'document':
      raw = mediaName ? `File: ${mediaName}` : 'Document';
      break;
    case 'sticker':
      raw = 'Sticker';
      break;
    case 'text':
    default:
      raw = cleanText || 'Message';
      break;
  }
  return raw.slice(0, 220);
}

function mapThreadDoc(id: string, data: Record<string, unknown>): SupportThread {
  return {
    threadId: typeof data.threadId === 'string' ? data.threadId : id,
    userId: typeof data.userId === 'string' ? data.userId : id,
    userName: typeof data.userName === 'string' ? data.userName : 'User',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    userPhotoURL: typeof data.userPhotoURL === 'string' ? data.userPhotoURL : '',
    lastMessagePreview:
      typeof data.lastMessagePreview === 'string' ? data.lastMessagePreview : '',
    lastMessageType:
      (data.lastMessageType as SupportThread['lastMessageType']) || 'text',
    lastMessageAt: toMillis(data.lastMessageAt),
    lastSenderRole:
      data.lastSenderRole === 'user' || data.lastSenderRole === 'admin'
        ? data.lastSenderRole
        : '',
    userUnreadCount:
      typeof data.userUnreadCount === 'number' ? data.userUnreadCount : 0,
    adminUnreadCount:
      typeof data.adminUnreadCount === 'number' ? data.adminUnreadCount : 0,
    userOnline: data.userOnline === true,
    userLastActiveAt: toMillis(data.userLastActiveAt),
    userTyping: data.userTyping === true,
    adminOnline: data.adminOnline === true,
    adminLastActiveAt: toMillis(data.adminLastActiveAt),
    adminTyping: data.adminTyping === true,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapMessageDoc(id: string, data: Record<string, unknown>): SupportMessage {
  const replyRaw =
    data.replyTo && typeof data.replyTo === 'object'
      ? (data.replyTo as Record<string, unknown>)
      : null;

  const replyTo: SupportReplyRef | undefined =
    replyRaw && typeof replyRaw.messageId === 'string'
      ? {
          messageId: replyRaw.messageId,
          senderName:
            typeof replyRaw.senderName === 'string' ? replyRaw.senderName : 'User',
          senderRole: replyRaw.senderRole === 'admin' ? 'admin' : 'user',
          kind: (replyRaw.kind as SupportMessageKind) || 'text',
          previewText:
            typeof replyRaw.previewText === 'string' ? replyRaw.previewText : '',
        }
      : undefined;

  return {
    messageId: typeof data.messageId === 'string' ? data.messageId : id,
    threadId: typeof data.threadId === 'string' ? data.threadId : '',
    senderId: typeof data.senderId === 'string' ? data.senderId : '',
    senderRole: data.senderRole === 'admin' ? 'admin' : 'user',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'User',
    kind: (data.kind as SupportMessageKind) || 'text',
    text: typeof data.text === 'string' ? data.text : '',
    mediaId: typeof data.mediaId === 'string' && data.mediaId ? data.mediaId : undefined,
    mediaMimeType:
      typeof data.mediaMimeType === 'string' && data.mediaMimeType
        ? data.mediaMimeType
        : undefined,
    mediaName:
      typeof data.mediaName === 'string' && data.mediaName ? data.mediaName : undefined,
    mediaSize: typeof data.mediaSize === 'number' ? data.mediaSize : undefined,
    voiceDurationSec:
      typeof data.voiceDurationSec === 'number' ? data.voiceDurationSec : undefined,
    stickerId:
      typeof data.stickerId === 'string' && data.stickerId ? data.stickerId : undefined,
    replyTo,
    status:
      data.status === 'seen' || data.status === 'delivered' ? data.status : 'sent',
    deleted: data.deleted === true,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function ensureSupportThreadForUser(user: User): Promise<void> {
  const threadId = sanitizeSupportId(user.uid);
  const path = `supportThreads/${threadId}`;
  const ref = doc(db, 'supportThreads', threadId);
  const cleanName = (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120);
  const cleanEmail = (user.email || '').slice(0, 160);
  const cleanPhoto = (user.photoURL || '').slice(0, 512);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        threadId,
        userId: threadId,
        userName: cleanName,
        userEmail: cleanEmail,
        userPhotoURL: cleanPhoto,
        lastMessagePreview: 'Tap to chat with Admin Support',
        lastMessageType: 'text',
        lastMessageAt: serverTimestamp(),
        lastSenderRole: '',
        userUnreadCount: 0,
        adminUnreadCount: 0,
        userOnline: true,
        userLastActiveAt: serverTimestamp(),
        userTyping: false,
        adminOnline: false,
        adminLastActiveAt: serverTimestamp(),
        adminTyping: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        userName: cleanName,
        userEmail: cleanEmail,
        userPhotoURL: cleanPhoto,
        userOnline: true,
        userLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureSupportThreadByAdmin(params: {
  userId: string;
  userName?: string;
  userEmail?: string;
  userPhotoURL?: string;
}): Promise<string> {
  const threadId = sanitizeSupportId(params.userId);
  const path = `supportThreads/${threadId}`;
  const ref = doc(db, 'supportThreads', threadId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        threadId,
        userId: threadId,
        userName: (params.userName || params.userEmail?.split('@')[0] || 'User').slice(0, 120),
        userEmail: (params.userEmail || '').slice(0, 160),
        userPhotoURL: (params.userPhotoURL || '').slice(0, 512),
        lastMessagePreview: 'Admin Support thread opened',
        lastMessageType: 'text',
        lastMessageAt: serverTimestamp(),
        lastSenderRole: '',
        userUnreadCount: 0,
        adminUnreadCount: 0,
        userOnline: false,
        userLastActiveAt: serverTimestamp(),
        userTyping: false,
        adminOnline: true,
        adminLastActiveAt: serverTimestamp(),
        adminTyping: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserSupportThread(
  uid: string,
  onData: (thread: SupportThread | null) => void
): Unsubscribe {
  const threadId = sanitizeSupportId(uid);
  const path = `supportThreads/${threadId}`;
  return onSnapshot(
    doc(db, 'supportThreads', threadId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapThreadDoc(snap.id, snap.data()));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeAllSupportThreadsAdmin(
  onData: (threads: SupportThread[]) => void
): Unsubscribe {
  const path = 'supportThreads';
  const q = query(
    collection(db, path),
    orderBy('lastMessageAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const threads = snap.docs.map((d) => mapThreadDoc(d.id, d.data()));
      onData(threads);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSupportMessages(
  threadId: string,
  onData: (messages: SupportMessage[]) => void
): Unsubscribe {
  const cleanThreadId = sanitizeSupportId(threadId);
  const path = `supportThreads/${cleanThreadId}/messages`;
  const q = query(
    collection(db, 'supportThreads', cleanThreadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => mapMessageDoc(d.id, d.data()));
      onData(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function setSupportPresence(
  threadId: string,
  role: SupportSenderRole,
  online: boolean
): Promise<void> {
  const cleanThreadId = sanitizeSupportId(threadId);
  const path = `supportThreads/${cleanThreadId}`;
  const ref = doc(db, 'supportThreads', cleanThreadId);
  try {
    if (role === 'admin') {
      await updateDoc(ref, {
        adminOnline: online,
        adminLastActiveAt: serverTimestamp(),
        ...(online ? {} : { adminTyping: false }),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        userOnline: online,
        userLastActiveAt: serverTimestamp(),
        ...(online ? {} : { userTyping: false }),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-fatal if thread not yet created
    if (
      err instanceof Error &&
      err.message.toLowerCase().includes('no document to update')
    ) {
      return;
    }
    console.warn('Support presence update skipped:', err);
  }
}

export async function setSupportTyping(
  threadId: string,
  role: SupportSenderRole,
  typing: boolean
): Promise<void> {
  const cleanThreadId = sanitizeSupportId(threadId);
  const ref = doc(db, 'supportThreads', cleanThreadId);
  try {
    if (role === 'admin') {
      await updateDoc(ref, {
        adminTyping: typing,
        adminOnline: true,
        adminLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        userTyping: typing,
        userOnline: true,
        userLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore transient typing sync errors
  }
}

export async function sendSupportMessage(params: {
  threadId: string;
  sender: User;
  senderRole: SupportSenderRole;
  kind: SupportMessageKind;
  text: string;
  mediaId?: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  voiceDurationSec?: number;
  stickerId?: string;
  replyTo?: SupportReplyRef;
  currentThread?: SupportThread | null;
}): Promise<SupportMessage> {
  const cleanThreadId = sanitizeSupportId(params.threadId);
  const messageId = createSupportMessageId();
  const senderName =
    params.senderRole === 'admin'
      ? 'Talha (Admin Support)'
      : (params.sender.displayName || params.sender.email?.split('@')[0] || 'User').slice(0, 120);
  const cleanText = params.text.trim().slice(0, 8000);

  const msgPayload: Record<string, unknown> = {
    messageId,
    threadId: cleanThreadId,
    senderId: params.sender.uid,
    senderRole: params.senderRole,
    senderName,
    kind: params.kind,
    text: cleanText,
    status: 'sent' as SupportMessageStatus,
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.mediaId) msgPayload.mediaId = params.mediaId.slice(0, 160);
  if (params.mediaMimeType) msgPayload.mediaMimeType = params.mediaMimeType.slice(0, 120);
  if (params.mediaName) msgPayload.mediaName = params.mediaName.slice(0, 180);
  if (typeof params.mediaSize === 'number') {
    msgPayload.mediaSize = Math.max(0, Math.min(30_000_000, Math.round(params.mediaSize)));
  }
  if (typeof params.voiceDurationSec === 'number') {
    msgPayload.voiceDurationSec = Math.max(0, Math.min(3600, Math.round(params.voiceDurationSec)));
  }
  if (params.stickerId) msgPayload.stickerId = params.stickerId.slice(0, 64);
  if (params.replyTo) {
    msgPayload.replyTo = {
      messageId: sanitizeSupportId(params.replyTo.messageId),
      senderName: params.replyTo.senderName.slice(0, 120),
      senderRole: params.replyTo.senderRole,
      kind: params.replyTo.kind,
      previewText: params.replyTo.previewText.slice(0, 240),
    };
  }

  const msgPath = `supportThreads/${cleanThreadId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'supportThreads', cleanThreadId, 'messages', messageId), msgPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }

  const preview = formatSupportPreview(params.kind, cleanText, params.mediaName);
  const threadPath = `supportThreads/${cleanThreadId}`;
  const threadRef = doc(db, 'supportThreads', cleanThreadId);

  try {
    if (params.senderRole === 'admin') {
      const nextUserUnread = Math.min(
        9999,
        (params.currentThread?.userUnreadCount ?? 0) + 1
      );
      await updateDoc(threadRef, {
        lastMessagePreview: preview,
        lastMessageType: params.kind,
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'admin',
        userUnreadCount: nextUserUnread,
        adminUnreadCount: 0,
        adminOnline: true,
        adminLastActiveAt: serverTimestamp(),
        adminTyping: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextAdminUnread = Math.min(
        9999,
        (params.currentThread?.adminUnreadCount ?? 0) + 1
      );
      await updateDoc(threadRef, {
        userName: senderName,
        userEmail: (params.sender.email || '').slice(0, 160),
        userPhotoURL: (params.sender.photoURL || '').slice(0, 512),
        lastMessagePreview: preview,
        lastMessageType: params.kind,
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'user',
        adminUnreadCount: nextAdminUnread,
        userTyping: false,
        userOnline: true,
        userLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, threadPath);
  }

  return {
    messageId,
    threadId: cleanThreadId,
    senderId: params.sender.uid,
    senderRole: params.senderRole,
    senderName,
    kind: params.kind,
    text: cleanText,
    mediaId: params.mediaId,
    mediaMimeType: params.mediaMimeType,
    mediaName: params.mediaName,
    mediaSize: params.mediaSize,
    voiceDurationSec: params.voiceDurationSec,
    stickerId: params.stickerId,
    replyTo: params.replyTo,
    status: 'sent',
    deleted: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function markSupportMessageStatus(
  threadId: string,
  messageId: string,
  nextStatus: 'delivered' | 'seen'
): Promise<void> {
  const cleanThreadId = sanitizeSupportId(threadId);
  const cleanMsgId = sanitizeSupportId(messageId);
  const ref = doc(db, 'supportThreads', cleanThreadId, 'messages', cleanMsgId);
  try {
    await updateDoc(ref, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Ignore stale race if status already progressed
    console.warn('Receipt update skipped:', err);
  }
}

export async function markThreadIncomingDelivered(
  threadId: string,
  viewerRole: SupportSenderRole
): Promise<void> {
  const cleanThreadId = sanitizeSupportId(threadId);
  const partnerRole: SupportSenderRole = viewerRole === 'admin' ? 'user' : 'admin';
  try {
    const q = query(
      collection(db, 'supportThreads', cleanThreadId, 'messages'),
      where('threadId', '==', cleanThreadId),
      where('status', '==', 'sent'),
      limit(20)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      if (data.senderRole === partnerRole && data.deleted !== true) {
        await updateDoc(d.ref, {
          status: 'delivered',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }
  } catch {
    // Non-fatal
  }
}

export async function resetSupportUnreadCount(
  threadId: string,
  role: SupportSenderRole
): Promise<void> {
  const cleanThreadId = sanitizeSupportId(threadId);
  const ref = doc(db, 'supportThreads', cleanThreadId);
  try {
    if (role === 'admin') {
      await updateDoc(ref, {
        adminUnreadCount: 0,
        adminOnline: true,
        adminLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        userUnreadCount: 0,
        userOnline: true,
        userLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore transient unread reset errors
  }
}

export async function deleteSupportMessage(params: {
  threadId: string;
  message: SupportMessage;
  actorRole: SupportSenderRole;
  isLatestMessage: boolean;
}): Promise<void> {
  const cleanThreadId = sanitizeSupportId(params.threadId);
  const cleanMsgId = sanitizeSupportId(params.message.messageId);
  const msgPath = `supportThreads/${cleanThreadId}/messages/${cleanMsgId}`;
  const msgRef = doc(db, 'supportThreads', cleanThreadId, 'messages', cleanMsgId);

  if (params.message.mediaId) {
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        await fetch(`/api/support/media/${encodeURIComponent(params.message.mediaId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        });
      }
    } catch {
      // Best-effort backend cleanup
    }
  }

  try {
    if (params.message.deleted) {
      await deleteDoc(msgRef);
    } else {
      await updateDoc(msgRef, {
        deleted: true,
        text: '',
        mediaId: '',
        mediaName: '',
        mediaMimeType: '',
        stickerId: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      params.message.deleted ? OperationType.DELETE : OperationType.UPDATE,
      msgPath
    );
  }

  if (params.isLatestMessage) {
    const threadRef = doc(db, 'supportThreads', cleanThreadId);
    try {
      await updateDoc(threadRef, {
        lastMessagePreview: 'This message was deleted',
        lastMessageType: 'deleted',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }
  }
}

export interface UploadedSupportMedia {
  mediaId: string;
  mimeType: string;
  originalName: string;
  size: number;
}

export async function uploadSupportMedia(params: {
  fileOrBlob: Blob;
  threadId: string;
  originalName: string;
  mimeType: string;
}): Promise<UploadedSupportMedia> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/support/media', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/octet-stream',
      'X-Thread-Id': sanitizeSupportId(params.threadId),
      'X-Media-Mime': params.mimeType || params.fileOrBlob.type || 'application/octet-stream',
      'X-Media-Name': encodeURIComponent(params.originalName || 'attachment'),
    },
    body: params.fileOrBlob,
  });
  const data = (await res.json()) as {
    ok?: boolean;
    mediaId?: string;
    mimeType?: string;
    originalName?: string;
    size?: number;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.mediaId) {
    throw new Error(data.error || 'Could not upload file.');
  }
  return {
    mediaId: data.mediaId,
    mimeType: data.mimeType || params.mimeType,
    originalName: data.originalName || params.originalName,
    size: typeof data.size === 'number' ? data.size : params.fileOrBlob.size,
  };
}

const mediaBlobUrlCache = new Map<string, string>();
const pendingMediaFetches = new Map<string, Promise<string>>();

export async function fetchSupportMediaBlobUrl(mediaId: string): Promise<string> {
  const existing = mediaBlobUrlCache.get(mediaId);
  if (existing) return existing;

  const inflight = pendingMediaFetches.get(mediaId);
  if (inflight) return inflight;

  const promise = (async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in required.');
    const idToken = await user.getIdToken();
    const res = await fetch(`/api/support/media/${encodeURIComponent(mediaId)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      throw new Error('Attachment unavailable.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    mediaBlobUrlCache.set(mediaId, url);
    return url;
  })().finally(() => {
    pendingMediaFetches.delete(mediaId);
  });

  pendingMediaFetches.set(mediaId, promise);
  return promise;
}

export async function downloadSupportMediaFile(
  mediaId: string,
  filename: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const idToken = await user.getIdToken();
  const res = await fetch(
    `/api/support/media/${encodeURIComponent(mediaId)}?download=1`,
    {
      headers: { Authorization: `Bearer ${idToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Could not download file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'support-file';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
