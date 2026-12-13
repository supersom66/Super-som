import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BillingCycle,
  ChatMessage,
  Conversation,
  GroundingSource,
  PaymentMethodType,
  PaymentOrder,
  PlanTier,
  SongTrackData,
  UserSubscriptionState,
} from '../types/chat';

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  return Date.now();
}

export function getTodayUtcDate(): string {
  return new Date().toISOString().split('T')[0];
}

export async function ensureUserProfile(
  user: User,
  fallbackLanguage = 'Auto-detect'
): Promise<UserSubscriptionState> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const today = getTodayUtcDate();

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || '').slice(0, 120),
        photoURL: (user.photoURL || '').slice(0, 512),
        preferredLanguage: fallbackLanguage.slice(0, 64),
        plan: 'free',
        billingCycle: 'monthly',
        dailyMessageCount: 0,
        dailyMessageDate: today,
        dailyImageCount: 0,
        dailyImageDate: today,
        dailyCodeCount: 0,
        dailyCodeDate: today,
        subscriptionRenewAt: '',
        cardLast4: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        preferredLanguage: fallbackLanguage,
        plan: 'free',
        billingCycle: 'monthly',
        dailyMessageCount: 0,
        dailyMessageDate: today,
        dailyImageCount: 0,
        dailyImageDate: today,
        dailyCodeCount: 0,
        dailyCodeDate: today,
        subscriptionRenewAt: '',
        cardLast4: '',
      };
    }

    const data = snap.data();
    const savedLang =
      typeof data.preferredLanguage === 'string' && data.preferredLanguage
        ? data.preferredLanguage
        : fallbackLanguage;
    let plan: PlanTier = data.plan === 'pro' ? 'pro' : 'free';
    const billingCycle: BillingCycle =
      data.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    let subscriptionRenewAt =
      typeof data.subscriptionRenewAt === 'string'
        ? data.subscriptionRenewAt
        : '';

    if (plan === 'pro' && subscriptionRenewAt) {
      const renewMs = Date.parse(subscriptionRenewAt);
      if (!Number.isNaN(renewMs) && renewMs <= Date.now()) {
        plan = 'free';
        subscriptionRenewAt = '';
        void updateDoc(ref, {
          plan: 'free',
          subscriptionRenewAt: '',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    const storedDate =
      typeof data.dailyMessageDate === 'string' ? data.dailyMessageDate : today;
    const dailyMessageCount =
      storedDate === today && typeof data.dailyMessageCount === 'number'
        ? data.dailyMessageCount
        : 0;
    const storedImageDate =
      typeof data.dailyImageDate === 'string' ? data.dailyImageDate : today;
    const dailyImageCount =
      storedImageDate === today && typeof data.dailyImageCount === 'number'
        ? data.dailyImageCount
        : 0;
    const storedCodeDate =
      typeof data.dailyCodeDate === 'string' ? data.dailyCodeDate : today;
    const dailyCodeCount =
      storedCodeDate === today && typeof data.dailyCodeCount === 'number'
        ? data.dailyCodeCount
        : 0;

    const rawMethod =
      typeof data.paymentMethod === 'string' ? data.paymentMethod.trim() : '';
    const paymentMethod =
      rawMethod && /^[a-z0-9_-]{2,40}$/.test(rawMethod) ? rawMethod : undefined;

    return {
      preferredLanguage: savedLang,
      plan,
      billingCycle,
      dailyMessageCount,
      dailyMessageDate: today,
      dailyImageCount,
      dailyImageDate: today,
      dailyCodeCount,
      dailyCodeDate: today,
      subscriptionRenewAt,
      cardLast4: typeof data.cardLast4 === 'string' ? data.cardLast4 : '',
      paymentMethod,
      paymentMethodLabel:
        typeof data.paymentMethodLabel === 'string'
          ? data.paymentMethodLabel
          : '',
      paymentCountry:
        typeof data.paymentCountry === 'string' ? data.paymentCountry : '',
      paymentReference:
        typeof data.paymentReference === 'string' ? data.paymentReference : '',
      paymentReceiver: 'Automated Payment Gateway',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserLanguage(uid: string, preferredLanguage: string) {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      preferredLanguage: preferredLanguage.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordDailyMessageUsage(
  uid: string,
  nextCount: number,
  dateStr: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      dailyMessageCount: Math.max(0, Math.min(10000, Math.floor(nextCount))),
      dailyMessageDate: dateStr.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordDailyImageUsage(
  uid: string,
  nextCount: number,
  dateStr: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      dailyImageCount: Math.max(0, Math.min(10000, Math.floor(nextCount))),
      dailyImageDate: dateStr.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordDailyCodeUsage(
  uid: string,
  nextCount: number,
  dateStr: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      dailyCodeCount: Math.max(0, Math.min(10000, Math.floor(nextCount))),
      dailyCodeDate: dateStr.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function compressScreenshotToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Invalid screenshot image file.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted screenshot image.'));
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || 1) * scale));
        const height = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 1_400_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        resolve(dataUrl);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadPaymentScreenshot(
  user: User,
  file: File
): Promise<{ proofId: string; mimeType: string }> {
  const idToken = await user.getIdToken();
  const imageData = await compressScreenshotToDataUrl(file);
  const res = await fetch('/api/payments/screenshot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ imageData }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    proofId?: string;
    mimeType?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.proofId) {
    throw new Error(data.error || 'Could not upload payment screenshot.');
  }
  return {
    proofId: data.proofId,
    mimeType: data.mimeType || 'image/jpeg',
  };
}

export async function createPaymentOrderRequest(
  user: User,
  params: {
    countryCode: string;
    billingCycle: BillingCycle;
    methodId: string;
    methodLabel: string;
    amountLabel: string;
    transactionRef: string;
    hasScreenshot?: boolean;
    screenshotProofId?: string;
    screenshotMimeType?: string;
    buyerNote?: string;
  }
): Promise<PaymentOrder> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const path = `paymentOrders/${orderId}`;
  const ref = doc(db, 'paymentOrders', orderId);
  const safeCountry =
    params.countryCode
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '')
      .slice(0, 16) || 'WORLD';
  const safeMethodId =
    params.methodId
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40) || 'jazzcash';
  const hasScreenshot = Boolean(params.hasScreenshot && params.screenshotProofId);
  const safeProofId = hasScreenshot
    ? (params.screenshotProofId || '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 128)
    : '';
  const safeMime = hasScreenshot
    ? (params.screenshotMimeType || 'image/jpeg').slice(0, 32)
    : '';
  const safeBuyerNote = (params.buyerNote || '').trim().slice(0, 240);

  let safeRef = params.transactionRef.trim().slice(0, 80);
  if (!safeRef && hasScreenshot) {
    safeRef = `PROOF-${Date.now().toString().slice(-6)}`;
  }
  if (safeRef.length < 3 || (!hasScreenshot && safeRef.length < 6)) {
    throw new Error(
      hasScreenshot
        ? 'Please enter a short reference (at least 3 characters) or upload your screenshot.'
        : 'Please enter a valid transaction ID / reference (at least 6 characters).'
    );
  }

  const payload = {
    orderId,
    ownerId: user.uid,
    userEmail: (user.email || '').slice(0, 160),
    userName: (user.displayName || '').slice(0, 120),
    countryCode: safeCountry,
    billingCycle: params.billingCycle,
    methodId: safeMethodId,
    methodLabel: (params.methodLabel || safeMethodId).slice(0, 64),
    amountLabel: params.amountLabel.slice(0, 40),
    transactionRef: safeRef,
    hasScreenshot,
    screenshotProofId: safeProofId,
    screenshotMimeType: safeMime,
    buyerNote: safeBuyerNote,
    status: 'pending' as const,
    failureReason: '',
    verifiedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      orderId,
      ownerId: user.uid,
      userEmail: payload.userEmail,
      userName: payload.userName,
      countryCode: payload.countryCode,
      billingCycle: payload.billingCycle,
      methodId: payload.methodId,
      methodLabel: payload.methodLabel,
      amountLabel: payload.amountLabel,
      transactionRef: payload.transactionRef,
      hasScreenshot: payload.hasScreenshot,
      screenshotProofId: payload.screenshotProofId,
      screenshotMimeType: payload.screenshotMimeType,
      buyerNote: payload.buyerNote,
      status: 'pending',
      failureReason: '',
      verifiedBy: '',
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

function mapPaymentOrderDoc(data: Record<string, unknown>, id: string): PaymentOrder {
  const rawStatus = data.status;
  const status =
    rawStatus === 'verified' || rawStatus === 'failed' ? rawStatus : 'pending';
  return {
    orderId: typeof data.orderId === 'string' ? data.orderId : id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    userName: typeof data.userName === 'string' ? data.userName : '',
    countryCode: typeof data.countryCode === 'string' ? data.countryCode : 'WORLD',
    billingCycle: data.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    methodId: typeof data.methodId === 'string' ? data.methodId : 'debit_card',
    methodLabel: typeof data.methodLabel === 'string' ? data.methodLabel : '',
    amountLabel: typeof data.amountLabel === 'string' ? data.amountLabel : '',
    transactionRef: typeof data.transactionRef === 'string' ? data.transactionRef : '',
    hasScreenshot: Boolean(data.hasScreenshot),
    screenshotProofId:
      typeof data.screenshotProofId === 'string' ? data.screenshotProofId : '',
    screenshotMimeType:
      typeof data.screenshotMimeType === 'string' ? data.screenshotMimeType : '',
    buyerNote: typeof data.buyerNote === 'string' ? data.buyerNote : '',
    status,
    failureReason: typeof data.failureReason === 'string' ? data.failureReason : '',
    verifiedBy: typeof data.verifiedBy === 'string' ? data.verifiedBy : '',
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function fetchUserPaymentOrders(uid: string): Promise<PaymentOrder[]> {
  const path = 'paymentOrders';
  try {
    const q = query(
      collection(db, 'paymentOrders'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPaymentOrderDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllPaymentOrdersAdmin(): Promise<PaymentOrder[]> {
  const path = 'paymentOrders';
  try {
    const q = query(collection(db, 'paymentOrders'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPaymentOrderDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminConfirmPaymentOrder(
  adminEmail: string,
  order: PaymentOrder
): Promise<string> {
  const orderPath = `paymentOrders/${order.orderId}`;
  const userPath = `users/${order.ownerId}`;
  const renewDate = new Date();
  if (order.billingCycle === 'yearly') {
    renewDate.setFullYear(renewDate.getFullYear() + 1);
  } else {
    renewDate.setMonth(renewDate.getMonth() + 1);
  }
  const renewIso = renewDate.toISOString();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentOrders', order.orderId), {
      status: 'verified',
      failureReason: '',
      verifiedBy: adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', order.ownerId), {
      plan: 'pro',
      billingCycle: order.billingCycle,
      subscriptionRenewAt: renewIso,
      cardLast4: '',
      paymentMethod: order.methodId,
      paymentMethodLabel: order.methodLabel.slice(0, 64),
      paymentCountry: order.countryCode.slice(0, 16),
      paymentReference: order.transactionRef.slice(0, 80),
      paymentReceiver: 'Automated Payment Gateway',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return renewIso;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${orderPath} & ${userPath}`);
  }
}

export async function adminRejectPaymentOrder(
  adminEmail: string,
  orderId: string,
  reason = 'Payment Failed: Money was not received in owner JazzCash.'
): Promise<void> {
  const orderPath = `paymentOrders/${orderId}`;
  try {
    await updateDoc(doc(db, 'paymentOrders', orderId), {
      status: 'failed',
      failureReason: reason.slice(0, 240),
      verifiedBy: adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, orderPath);
  }
}

export async function cancelFitaProPlan(uid: string): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      plan: 'free',
      billingCycle: 'monthly',
      subscriptionRenewAt: '',
      cardLast4: '',
      paymentMethodLabel: '',
      paymentCountry: '',
      paymentReference: '',
      paymentReceiver: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserConversations(
  uid: string
): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    const list: Conversation[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'New chat',
        messages: [],
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchConversationMessages(
  uid: string,
  conversationId: string
): Promise<ChatMessage[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      const seq = typeof data.seq === 'number' ? data.seq : 0;
      return {
        seq,
        message: {
          id: d.id,
          role: (data.role === 'model' ? 'model' : 'user') as 'user' | 'model',
          text: typeof data.text === 'string' ? data.text : '',
          createdAt: toMillis(data.createdAt),
          sources: Array.isArray(data.sources)
            ? (data.sources as GroundingSource[])
            : undefined,
          songTrack:
            data.songTrack && typeof data.songTrack === 'object'
              ? (data.songTrack as SongTrackData)
              : undefined,
          isError: Boolean(data.isError),
        },
      };
    });
    items.sort((a, b) => a.seq - b.seq || a.message.createdAt - b.message.createdAt);
    return items.map((item) => item.message);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function persistConversationMessages(
  uid: string,
  conversationId: string,
  title: string,
  isNewConversation: boolean,
  messagesToSave: Array<{ msg: ChatMessage; seq: number }>
): Promise<void> {
  const convPath = `users/${uid}/conversations/${conversationId}`;
  const convRef = doc(db, 'users', uid, 'conversations', conversationId);
  const safeTitle = (title.trim() || 'New chat').slice(0, 160);

  try {
    if (isNewConversation) {
      const existingSnap = await getDoc(convRef);
      if (!existingSnap.exists()) {
        await setDoc(convRef, {
          ownerId: uid,
          title: safeTitle,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(convRef, {
          title: safeTitle,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      const existingSnap = await getDoc(convRef);
      if (!existingSnap.exists()) {
        await setDoc(convRef, {
          ownerId: uid,
          title: safeTitle,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(convRef, {
          title: safeTitle,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isNewConversation ? OperationType.CREATE : OperationType.UPDATE,
      convPath
    );
  }

  for (const { msg, seq } of messagesToSave) {
    const msgPath = `${convPath}/messages/${msg.id}`;
    const msgRef = doc(
      db,
      'users',
      uid,
      'conversations',
      conversationId,
      'messages',
      msg.id
    );
    const safeSources = Array.isArray(msg.sources)
      ? msg.sources.slice(0, 6).map((s) => ({
          title: String(s.title || s.uri).slice(0, 300),
          uri: String(s.uri).slice(0, 1024),
        }))
      : undefined;

    const rawScore = msg.songTrack?.score;
    const safeScore =
      rawScore && typeof rawScore === 'object'
        ? {
            bpm: Math.max(
              40,
              Math.min(240, Math.round(Number(rawScore.bpm) || 96))
            ),
            instrumentLead: String(rawScore.instrumentLead || 'pad').slice(0, 32),
            drumStyle: String(rawScore.drumStyle || 'lofi').slice(0, 32),
            chords: Array.isArray(rawScore.chords)
              ? rawScore.chords
                  .slice(0, 16)
                  .map((bar) =>
                    Array.isArray(bar)
                      ? bar.slice(0, 8).map((n) => Math.round(Number(n) || 60))
                      : [60, 64, 67]
                  )
              : [[60, 64, 67]],
            melody: Array.isArray(rawScore.melody)
              ? rawScore.melody.slice(0, 64).map((m) => ({
                  step: Math.max(0, Math.min(63, Math.round(Number(m?.step) || 0))),
                  midi: Math.max(24, Math.min(108, Math.round(Number(m?.midi) || 64))),
                  durationSteps: Math.max(
                    1,
                    Math.min(16, Math.round(Number(m?.durationSteps) || 2))
                  ),
                }))
              : [],
            bassline: Array.isArray(rawScore.bassline)
              ? rawScore.bassline.slice(0, 64).map((b) => ({
                  step: Math.max(0, Math.min(63, Math.round(Number(b?.step) || 0))),
                  midi: Math.max(24, Math.min(72, Math.round(Number(b?.midi) || 40))),
                }))
              : [],
          }
        : undefined;

    const safeSongTrack =
      msg.songTrack && msg.songTrack.status === 'ready'
        ? {
            status: 'ready' as const,
            title: String(msg.songTrack.title || 'Super SOM Track').slice(0, 160),
            subtitle: String(msg.songTrack.subtitle || '').slice(0, 160),
            mood: String(msg.songTrack.mood || 'Emotional').slice(0, 48),
            genre: String(msg.songTrack.genre || '').slice(0, 64),
            language: String(msg.songTrack.language || '').slice(0, 48),
            lyrics: String(msg.songTrack.lyrics || '').slice(0, 8000),
            durationSeconds: Math.round(
              Math.max(
                10,
                Math.min(240, Number(msg.songTrack.durationSeconds) || 166)
              )
            ),
            voiceName: String(msg.songTrack.voiceName || '').slice(0, 32),
            ...(safeScore ? { score: safeScore } : {}),
          }
        : undefined;

    try {
      await setDoc(msgRef, {
        ownerId: uid,
        conversationId,
        role: msg.role,
        text: msg.text.slice(0, 32000),
        hasImage: Boolean(msg.image),
        ...(safeSources ? { sources: safeSources } : {}),
        ...(safeSongTrack ? { songTrack: safeSongTrack } : {}),
        isError: Boolean(msg.isError),
        seq,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, msgPath);
    }
  }
}

export async function removeMessagesFromFirestore(
  uid: string,
  conversationId: string,
  messageIds: string[]
): Promise<void> {
  if (messageIds.length === 0) return;
  const convPath = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds) {
      batch.delete(
        doc(db, 'users', uid, 'conversations', conversationId, 'messages', id)
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export async function removeConversationFromFirestore(
  uid: string,
  conversationId: string
): Promise<void> {
  const convPath = `users/${uid}/conversations/${conversationId}`;
  try {
    const msgsQuery = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const msgSnap = await getDocs(msgsQuery);
    if (!msgSnap.empty) {
      const batch = writeBatch(db);
      for (const d of msgSnap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}
