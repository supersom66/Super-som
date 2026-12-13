import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Crown, Download, Globe, Menu, Plus, Settings } from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { AdminInboxStudio } from './components/AdminInboxStudio';
import { CanvasPanel } from './components/CanvasPanel';
import { ChatComposer } from './components/ChatComposer';
import { ChatHistoryStudio } from './components/ChatHistoryStudio';
import { CodingHelperStudio } from './components/CodingHelperStudio';
import { CustomizeStudio } from './components/CustomizeStudio';
import { ExploreStudio } from './components/ExploreStudio';
import { FinancesStudio } from './components/FinancesStudio';
import { FitaOrb } from './components/FitaOrb';
import { ImageMakerStudio } from './components/ImageMakerStudio';
import { LibraryStudio } from './components/LibraryStudio';
import { LoginPage } from './components/LoginPage';
import { MessageList } from './components/MessageList';
import { MusicMakerStudio } from './components/MusicMakerStudio';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SubscriptionModal } from './components/SubscriptionModal';
import { VideoMakerStudio } from './components/VideoMakerStudio';
import { VoiceModeOverlay } from './components/VoiceModeOverlay';
import { WhatsAppSupportChat } from './components/WhatsAppSupportChat';
import { auth } from './firebase';
import {
  adminConfirmPaymentOrder,
  adminRejectPaymentOrder,
  cancelFitaProPlan,
  createPaymentOrderRequest,
  ensureUserProfile,
  fetchAllPaymentOrdersAdmin,
  fetchConversationMessages,
  fetchUserConversations,
  fetchUserPaymentOrders,
  getTodayUtcDate,
  persistConversationMessages,
  recordDailyCodeUsage,
  recordDailyImageUsage,
  recordDailyMessageUsage,
  removeConversationFromFirestore,
  removeMessagesFromFirestore,
  saveUserLanguage,
} from './lib/firestoreChats';
import {
  ensureSupportThreadByAdmin,
  markThreadIncomingDelivered,
  subscribeAllSupportThreadsAdmin,
  subscribeUserSupportThread,
} from './lib/firestoreSupport';
import { speakWithFita, stopSpeaking } from './lib/speech';
import {
  detectBrowserCountryCode,
  getPricingForCountry,
  normalizeCountryCode,
  resolveServerCountryCode,
} from './lib/pricing';
import { detectSongIntent } from './lib/songIntent';
import { synthesizeMusicToWav } from './lib/musicSynth';
import { renderSongCoverImageUrl } from './lib/songCover';
import {
  OWNER_ADMIN_EMAIL,
  SUPPORTED_LANGUAGES,
  getLanguageAndGenderFromVoice,
  resolveVoiceForLanguageAndGender,
  type BillingCycle,
  type ChatAttachment,
  type ChatImage,
  type ChatMessage,
  type ChatPersonaId,
  type ChatToolMode,
  type Conversation,
  type FitaVoiceName,
  type GroundingSource,
  type PaymentMethodType,
  type PaymentOrder,
  type PaymentSubmission,
  type PlanTier,
  type SongTrackData,
  type SongTrackScore,
  type VoiceGender,
  type WorkspaceMode,
} from './types/chat';

const STORAGE_KEY_SEARCH = 'fita_ai_web_search_v1';
const STORAGE_KEY_VOICE_REPLY = 'fita_ai_voice_reply_v1';
const STORAGE_KEY_COUNTRY = 'fita_ai_country_v1';
const STORAGE_KEY_PERSONA = 'fita_ai_persona_v1';
const STORAGE_KEY_VOICE_NAME = 'fita_ai_voice_name_v1';
const STORAGE_KEY_VOICE_GENDER = 'supersom_voice_gender_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function buildTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Image inquiry';
  return cleaned.length > 46 ? `${cleaned.slice(0, 46)}...` : cleaned;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('chat');
  const [userPlan, setUserPlan] = useState<PlanTier>('free');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [dailyMessageCount, setDailyMessageCount] = useState<number>(0);
  const [dailyMessageDate, setDailyMessageDate] = useState<string>(() =>
    getTodayUtcDate()
  );
  const [dailyImageCount, setDailyImageCount] = useState<number>(0);
  const [dailyImageDate, setDailyImageDate] = useState<string>(() =>
    getTodayUtcDate()
  );
  const [dailyCodeCount, setDailyCodeCount] = useState<number>(0);
  const [dailyCodeDate, setDailyCodeDate] = useState<string>(() =>
    getTodayUtcDate()
  );
  const [subscriptionRenewAt, setSubscriptionRenewAt] = useState<string>('');
  const [cardLast4, setCardLast4] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType | undefined>(
    undefined
  );
  const [paymentMethodLabel, setPaymentMethodLabel] = useState<string>('');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [proEntitlementToken, setProEntitlementToken] = useState<string | null>(null);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrder[]>([]);
  const [adminOrders, setAdminOrders] = useState<PaymentOrder[]>([]);
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);
  const [activeSupportThreadId, setActiveSupportThreadId] = useState<string | null>(null);
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState(false);
  const [isPrivacyPolicyOpen, setIsPrivacyPolicyOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [paymentHandoff, setPaymentHandoff] = useState<{
    cycle: BillingCycle;
    methodId: string;
  } | null>(null);
  const [countryCode, setCountryCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COUNTRY);
      if (saved) return normalizeCountryCode(saved);
    } catch {
      // Ignore storage errors
    }
    return detectBrowserCountryCode();
  });

  const [languagePreference, setLanguagePreference] = useState<string>('Auto-detect');
  const [useWebSearch, setUseWebSearch] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_SEARCH) === 'true';
    } catch {
      return false;
    }
  });
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_VOICE_REPLY);
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  const [persona, setPersona] = useState<ChatPersonaId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PERSONA);
      if (
        saved === 'universal' ||
        saved === 'thinker' ||
        saved === 'coder' ||
        saved === 'writer' ||
        saved === 'tutor'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'universal';
  });
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VOICE_GENDER);
      if (saved === 'male' || saved === 'female') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'female';
  });
  const [voiceName, setVoiceName] = useState<FitaVoiceName>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VOICE_NAME);
      if (
        saved === 'Charon' ||
        saved === 'Aoede' ||
        saved === 'Puck' ||
        saved === 'Leda' ||
        saved === 'Fenrir' ||
        saved === 'Kore' ||
        saved === 'Zephyr'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'Kore';
  });
  const [isVoiceModeOpen, setIsVoiceModeOpen] = useState(false);
  const [toolMode, setToolMode] = useState<ChatToolMode>('none');
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [canvasTitle, setCanvasTitle] = useState('Super SOM Canvas');
  const [canvasContent, setCanvasContent] = useState('');

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 1024;
  });
  const [isStreaming, setIsStreaming] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let hasSavedCountry = false;
    try {
      hasSavedCountry = Boolean(localStorage.getItem(STORAGE_KEY_COUNTRY));
    } catch {
      hasSavedCountry = false;
    }
    if (hasSavedCountry) return;

    let cancelled = false;
    void resolveServerCountryCode().then((serverCode) => {
      if (!cancelled && serverCode) {
        setCountryCode(serverCode);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        stopSpeaking();
        abortControllerRef.current?.abort();
        setConversations([]);
        setActiveId(null);
        setSpeakingMessageId(null);
        setWorkspaceMode('chat');
        setUserPlan('free');
        setBillingCycle('monthly');
        setDailyMessageCount(0);
        setDailyMessageDate(getTodayUtcDate());
        setDailyImageCount(0);
        setDailyImageDate(getTodayUtcDate());
        setDailyCodeCount(0);
        setDailyCodeDate(getTodayUtcDate());
        setSubscriptionRenewAt('');
        setCardLast4('');
        setPaymentMethod(undefined);
        setPaymentMethodLabel('');
        setPaymentReference('');
        setProEntitlementToken(null);
        setPaymentOrders([]);
        setAdminOrders([]);
        setSupportUnreadCount(0);
        setActiveSupportThreadId(null);
        setIsSubscriptionOpen(false);
        setIsVoiceModeOpen(false);
        setUpgradeReason(null);
      }
    });
    return unsubscribe;
  }, []);

  const isOwnerAdmin = Boolean(
    user?.emailVerified && user.email === OWNER_ADMIN_EMAIL
  );

  useEffect(() => {
    if (!authReady || !user) return;
    if (isOwnerAdmin) {
      return subscribeAllSupportThreadsAdmin((list) => {
        const totalUnread = list.reduce(
          (sum, t) => sum + (t.adminUnreadCount || 0),
          0
        );
        setSupportUnreadCount(totalUnread);
        for (const t of list) {
          if (t.adminUnreadCount > 0) {
            void markThreadIncomingDelivered(t.threadId, 'admin');
          }
        }
      });
    }
    return subscribeUserSupportThread(user.uid, (thread) => {
      setSupportUnreadCount(thread?.userUnreadCount || 0);
      if (thread && thread.userUnreadCount > 0) {
        void markThreadIncomingDelivered(thread.threadId, 'user');
      }
    });
  }, [authReady, isOwnerAdmin, user]);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const loadUserWorkspace = async () => {
      try {
        const idToken = await user.getIdToken();
        const [profileState, convs, orders, entitlementRes] = await Promise.all([
          ensureUserProfile(user, 'Auto-detect'),
          fetchUserConversations(user.uid),
          fetchUserPaymentOrders(user.uid).catch(() => [] as PaymentOrder[]),
          fetch('/api/payments/entitlement', {
            headers: { Authorization: `Bearer ${idToken}` },
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (cancelled) return;

        const gatewayPro =
          entitlementRes &&
          entitlementRes.isPro === true &&
          entitlementRes.plan === 'pro';

        setLanguagePreference(profileState.preferredLanguage);
        setUserPlan(gatewayPro ? 'pro' : profileState.plan);
        setBillingCycle(
          gatewayPro && entitlementRes.billingCycle
            ? entitlementRes.billingCycle
            : profileState.billingCycle
        );
        setDailyMessageCount(profileState.dailyMessageCount);
        setDailyMessageDate(profileState.dailyMessageDate);
        setDailyImageCount(profileState.dailyImageCount);
        setDailyImageDate(profileState.dailyImageDate);
        setDailyCodeCount(profileState.dailyCodeCount);
        setDailyCodeDate(profileState.dailyCodeDate);
        setSubscriptionRenewAt(
          (gatewayPro && entitlementRes.renewAt) || profileState.subscriptionRenewAt
        );
        setCardLast4(profileState.cardLast4);
        setPaymentMethod(profileState.paymentMethod);
        setPaymentMethodLabel(
          (gatewayPro && entitlementRes.methodLabel) ||
            profileState.paymentMethodLabel ||
            ''
        );
        setPaymentReference(
          (gatewayPro && entitlementRes.transactionId) ||
            profileState.paymentReference ||
            ''
        );
        setProEntitlementToken(
          gatewayPro && typeof entitlementRes.proEntitlementToken === 'string'
            ? entitlementRes.proEntitlementToken
            : null
        );
        setConversations(convs);
        setPaymentOrders(orders);

        if (user.emailVerified && user.email === OWNER_ADMIN_EMAIL) {
          const allOrders = await fetchAllPaymentOrdersAdmin().catch(
            () => [] as PaymentOrder[]
          );
          if (!cancelled) {
            setAdminOrders(allOrders);
          }
        }

        // Handle Stripe Checkout return URL verification OR JazzCash Hidden Pay return handoff
        const params = new URLSearchParams(window.location.search);
        const stripeSessionId = params.get('stripe_session_id');
        const paymentStatus = params.get('payment_status');
        const handoffType = params.get('payment_handoff');
        if (handoffType === 'jazzcash') {
          const cycleParam =
            params.get('cycle') === 'monthly' ? 'monthly' : 'yearly';
          const methodParam = (params.get('method') || 'jazzcash')
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '')
            .slice(0, 40);
          window.history.replaceState({}, '', window.location.pathname);
          if (!cancelled) {
            setPaymentHandoff({
              cycle: cycleParam,
              methodId: methodParam || 'jazzcash',
            });
            setUpgradeReason(null);
            setIsSubscriptionOpen(true);
          }
        } else if (stripeSessionId) {
          window.history.replaceState({}, '', window.location.pathname);
          const verifyRes = await fetch('/api/payments/process', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              stripeSessionId,
              countryCode,
              billingCycle: 'monthly',
              methodId: 'debit_card',
              methodLabel: 'Card',
            }),
          });
          const verifyData = (await verifyRes.json()) as {
            ok?: boolean;
            verified?: boolean;
            billingCycle?: BillingCycle;
            transactionId?: string;
            methodId?: string;
            methodLabel?: string;
            renewAt?: string;
            proEntitlementToken?: string;
            error?: string;
          };
          if (!cancelled) {
            if (verifyRes.ok && verifyData.ok && verifyData.verified) {
              setUserPlan('pro');
              setBillingCycle(verifyData.billingCycle || 'monthly');
              setSubscriptionRenewAt(verifyData.renewAt || '');
              setPaymentMethod(verifyData.methodId || 'debit_card');
              setPaymentMethodLabel(verifyData.methodLabel || 'Card');
              setPaymentReference(verifyData.transactionId || stripeSessionId);
              setProEntitlementToken(verifyData.proEntitlementToken || null);
              setUpgradeReason(null);
            } else {
              setUpgradeReason(
                verifyData.error ||
                  'Payment Failed: Payment could not be confirmed. Super SOM Pro was NOT activated.'
              );
              setIsSubscriptionOpen(true);
            }
          }
        } else if (paymentStatus === 'failed') {
          window.history.replaceState({}, '', window.location.pathname);
          if (!cancelled) {
            setUpgradeReason(
              'Payment Failed: Checkout was cancelled or payment failed. Super SOM Pro was NOT activated.'
            );
            setIsSubscriptionOpen(true);
          }
        }
      } catch (err) {
        console.error('Failed to load user workspace:', err);
      }
    };

    void loadUserWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, countryCode, user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SEARCH, String(useWebSearch));
    } catch {
      // Ignore storage errors
    }
  }, [useWebSearch]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_REPLY, String(voiceReplyEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [voiceReplyEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PERSONA, persona);
    } catch {
      // Ignore storage errors
    }
  }, [persona]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_NAME, voiceName);
    } catch {
      // Ignore storage errors
    }
  }, [voiceName]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_GENDER, voiceGender);
    } catch {
      // Ignore storage errors
    }
  }, [voiceGender]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const effectiveDailyCount = useMemo(() => {
    const today = getTodayUtcDate();
    return dailyMessageDate === today ? dailyMessageCount : 0;
  }, [dailyMessageCount, dailyMessageDate]);

  const effectiveDailyImageCount = useMemo(() => {
    const today = getTodayUtcDate();
    return dailyImageDate === today ? dailyImageCount : 0;
  }, [dailyImageCount, dailyImageDate]);

  const effectiveDailyCodeCount = useMemo(() => {
    const today = getTodayUtcDate();
    return dailyCodeDate === today ? dailyCodeCount : 0;
  }, [dailyCodeCount, dailyCodeDate]);

  const handleConsumeImageQuota = useCallback(() => {
    if (!user) return;
    const today = getTodayUtcDate();
    const current = dailyImageDate === today ? dailyImageCount : 0;
    const nextCount = current + 1;
    setDailyImageCount(nextCount);
    setDailyImageDate(today);
    void recordDailyImageUsage(user.uid, nextCount, today).catch((err) =>
      console.error('Failed to record image stats:', err)
    );
  }, [dailyImageCount, dailyImageDate, user]);

  const handleConsumeCodeQuota = useCallback(() => {
    if (!user || userPlan !== 'free') return;
    const today = getTodayUtcDate();
    const current = dailyCodeDate === today ? dailyCodeCount : 0;
    const nextCount = current + 1;
    setDailyCodeCount(nextCount);
    setDailyCodeDate(today);
    void recordDailyCodeUsage(user.uid, nextCount, today).catch((err) =>
      console.error('Failed to record daily code usage:', err)
    );
  }, [dailyCodeCount, dailyCodeDate, user, userPlan]);

  const pricing = useMemo(
    () => getPricingForCountry(countryCode),
    [countryCode]
  );

  const handleChangeCountry = useCallback((nextCode: string) => {
    const normalized = normalizeCountryCode(nextCode);
    setCountryCode(normalized);
    try {
      localStorage.setItem(STORAGE_KEY_COUNTRY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleOpenSubscription = useCallback((reason?: string) => {
    setPaymentHandoff(null);
    setUpgradeReason(reason ?? null);
    setIsSubscriptionOpen(true);
  }, []);

  const handleSelectMode = useCallback((mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
  }, []);

  const handleOpenSupportFromAdmin = useCallback(
    async (order?: PaymentOrder) => {
      if (order?.ownerId && isOwnerAdmin) {
        try {
          const tid = await ensureSupportThreadByAdmin({
            userId: order.ownerId,
            userName: order.userName,
            userEmail: order.userEmail,
          });
          setActiveSupportThreadId(tid);
        } catch (err) {
          console.error('Could not open buyer support thread:', err);
        }
      }
      setWorkspaceMode('support');
    },
    [isOwnerAdmin]
  );

  const handleChangeToolMode = useCallback((nextMode: ChatToolMode) => {
    setToolMode(nextMode);
    if (nextMode === 'deep_research') {
      setUseWebSearch(true);
    } else if (nextMode === 'guided_learning') {
      setPersona('tutor');
    } else if (nextMode === 'canvas') {
      setIsCanvasOpen(true);
    }
  }, []);

  const handleGatewayVerified = useCallback(
    (
      last4: string,
      cycle: BillingCycle,
      paymentSubmission: PaymentSubmission
    ) => {
      const renewDate = new Date();
      if (cycle === 'yearly') {
        renewDate.setFullYear(renewDate.getFullYear() + 1);
      } else {
        renewDate.setMonth(renewDate.getMonth() + 1);
      }
      setUserPlan('pro');
      setBillingCycle(cycle);
      setSubscriptionRenewAt(renewDate.toISOString());
      setCardLast4(last4);
      setPaymentMethod(paymentSubmission.method);
      setPaymentMethodLabel(paymentSubmission.methodLabel);
      setPaymentReference(paymentSubmission.referenceId);
      setProEntitlementToken(paymentSubmission.proEntitlementToken ?? null);
      setUpgradeReason(null);
    },
    []
  );

  const handleSubmitPendingOrder = useCallback(
    async (params: {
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
    }) => {
      if (!user) {
        throw new Error('Please sign in first.');
      }
      const order = await createPaymentOrderRequest(user, params);
      setPaymentOrders((prev) => [order, ...prev]);
      if (isOwnerAdmin) {
        setAdminOrders((prev) => [order, ...prev]);
      }
      return order;
    },
    [isOwnerAdmin, user]
  );

  const handleRefreshAdminOrders = useCallback(async () => {
    if (!user || !isOwnerAdmin) return;
    const allOrders = await fetchAllPaymentOrdersAdmin();
    setAdminOrders(allOrders);
  }, [isOwnerAdmin, user]);

  const handleAdminConfirmOrder = useCallback(
    async (order: PaymentOrder) => {
      if (!user?.email || !isOwnerAdmin) return;
      const renewIso = await adminConfirmPaymentOrder(user.email, order);
      setAdminOrders((prev) =>
        prev.map((o) =>
          o.orderId === order.orderId
            ? { ...o, status: 'verified', verifiedBy: user.email || '' }
            : o
        )
      );
      if (order.ownerId === user.uid) {
        setUserPlan('pro');
        setBillingCycle(order.billingCycle);
        setSubscriptionRenewAt(renewIso);
        setPaymentMethod(order.methodId);
        setPaymentMethodLabel(order.methodLabel);
        setPaymentReference(order.transactionRef);
      }
    },
    [isOwnerAdmin, user]
  );

  const handleAdminRejectOrder = useCallback(
    async (order: PaymentOrder, customReason?: string) => {
      if (!user?.email || !isOwnerAdmin) return;
      const reason =
        (customReason && customReason.trim().slice(0, 240)) ||
        'Payment Failed: Money was not received in owner JazzCash.';
      await adminRejectPaymentOrder(user.email, order.orderId, reason);
      setAdminOrders((prev) =>
        prev.map((o) =>
          o.orderId === order.orderId
            ? {
                ...o,
                status: 'failed',
                failureReason: reason,
                verifiedBy: user.email || '',
              }
            : o
        )
      );
      if (order.ownerId === user.uid) {
        setPaymentOrders((prev) =>
          prev.map((o) =>
            o.orderId === order.orderId
              ? { ...o, status: 'failed', failureReason: reason }
              : o
          )
        );
      }
    },
    [isOwnerAdmin, user]
  );

  const handleCancelPlan = useCallback(async () => {
    if (!user) return;
    const idToken = await user.getIdToken();
    await Promise.all([
      cancelFitaProPlan(user.uid),
      fetch('/api/payments/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      }).catch(() => null),
    ]);
    setUserPlan('free');
    setBillingCycle('monthly');
    setSubscriptionRenewAt('');
    setCardLast4('');
    setPaymentMethod(undefined);
    setPaymentMethodLabel('');
    setPaymentReference('');
    setProEntitlementToken(null);
    setWorkspaceMode('chat');
  }, [user]);

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setSpeakingMessageId(null);
  }, []);

  const handleSpeakMessage = useCallback(
    (id: string, text: string) => {
      void speakWithFita(text, languagePreference, {
        voiceName,
        voiceGender,
        onStart: () => setSpeakingMessageId(id),
        onEnd: () =>
          setSpeakingMessageId((curr) => (curr === id ? null : curr)),
      });
    },
    [languagePreference, voiceGender, voiceName]
  );

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleNewChat = useCallback(() => {
    handleStop();
    handleStopSpeaking();
    setWorkspaceMode('chat');
    setActiveId(null);
  }, [handleStop, handleStopSpeaking]);

  const handleSelectConversation = useCallback(
    async (id: string) => {
      handleStop();
      handleStopSpeaking();
      setWorkspaceMode('chat');
      setActiveId(id);

      const existing = conversations.find((c) => c.id === id);
      if (!user || !existing || existing.messagesLoaded) return;

      setIsLoadingMessages(true);
      try {
        const msgs = await fetchConversationMessages(user.uid, id);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === id ? { ...c, messages: msgs, messagesLoaded: true } : c
          )
        );
      } catch (err) {
        console.error('Failed to load conversation messages:', err);
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [conversations, handleStop, handleStopSpeaking, user]
  );

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      if (id === activeId) {
        handleStop();
        handleStopSpeaking();
        setActiveId(null);
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (user) {
        try {
          await removeConversationFromFirestore(user.uid, id);
        } catch (err) {
          console.error('Failed to delete conversation:', err);
        }
      }
    },
    [activeId, handleStop, handleStopSpeaking, user]
  );

  const handleChangeLanguage = useCallback(
    (lang: string) => {
      handleStopSpeaking();
      setLanguagePreference(lang);
      setVoiceName(resolveVoiceForLanguageAndGender(lang, voiceGender));
      if (user) {
        void saveUserLanguage(user.uid, lang).catch((err) =>
          console.error('Failed to update language preference:', err)
        );
      }
    },
    [handleStopSpeaking, user, voiceGender]
  );

  const handleChangeVoiceGender = useCallback(
    (gender: VoiceGender) => {
      handleStopSpeaking();
      setVoiceGender(gender);
      setVoiceName(resolveVoiceForLanguageAndGender(languagePreference, gender));
    },
    [handleStopSpeaking, languagePreference]
  );

  const handleChangeVoice = useCallback(
    (nextVoice: FitaVoiceName) => {
      handleStopSpeaking();
      setVoiceName(nextVoice);
      const profile = getLanguageAndGenderFromVoice(nextVoice);
      setVoiceGender(profile.gender);
    },
    [handleStopSpeaking]
  );

  const handleSignOut = useCallback(async () => {
    handleStop();
    handleStopSpeaking();
    await signOut(auth);
  }, [handleStop, handleStopSpeaking]);

  const streamResponse = useCallback(
    async (
      convId: string,
      convTitle: string,
      isNewConversation: boolean,
      userMsgForSave: ChatMessage | null,
      historyForApi: ChatMessage[],
      assistantMsgId: string,
      baseSeq: number,
      shouldAutoSpeak: boolean,
      initialSavePromise?: Promise<void> | null,
      activeToolMode?: ChatToolMode
    ) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      let finalAssistantText = '';
      let finalSources: GroundingSource[] | undefined;
      let finalIsError = false;
      let aborted = false;

      const effectiveToolMode = activeToolMode ?? toolMode;

      const updateAssistantMessage = (
        updater: (msg: ChatMessage) => ChatMessage
      ) => {
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== convId) return conv;
            return {
              ...conv,
              updatedAt: Date.now(),
              messages: conv.messages.map((m) =>
                m.id === assistantMsgId ? updater(m) : m
              ),
            };
          })
        );
      };

      try {
        const payloadMessages = historyForApi
          .filter((m) => !m.isError)
          .map((m) => ({
            role: m.role,
            text: m.text,
            ...(m.image?.data
              ? {
                  image: {
                    mimeType: m.image.mimeType,
                    data: m.image.data,
                  },
                }
              : {}),
            ...(m.attachment
              ? {
                  attachment: {
                    name: m.attachment.name,
                    mimeType: m.attachment.mimeType,
                    textContent: m.attachment.textContent,
                    base64Data: m.attachment.base64Data,
                    source: m.attachment.source,
                  },
                }
              : {}),
          }));

        let customInstructions: string | undefined;
        let userContext: string | undefined;
        let safeSearchLevel: 'strict' | 'moderate' | 'off' = 'moderate';
        try {
          customInstructions =
            localStorage.getItem('supersom_custom_instructions_v1') ||
            localStorage.getItem('pita_ai_custom_instructions_v1') ||
            undefined;
          userContext =
            localStorage.getItem('supersom_user_context_v1') ||
            localStorage.getItem('pita_ai_user_context_v1') ||
            undefined;
          const savedSettingsRaw = localStorage.getItem('supersom_ai_user_settings_v1');
          if (savedSettingsRaw) {
            const parsedSettings = JSON.parse(savedSettingsRaw) as { safeSearchLevel?: string };
            if (
              parsedSettings.safeSearchLevel === 'strict' ||
              parsedSettings.safeSearchLevel === 'moderate' ||
              parsedSettings.safeSearchLevel === 'off'
            ) {
              safeSearchLevel = parsedSettings.safeSearchLevel;
            }
          }
        } catch {
          // Ignore storage errors
        }

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user) {
          const idToken = await user.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        }

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            messages: payloadMessages,
            languagePreference,
            useWebSearch:
              useWebSearch || effectiveToolMode === 'deep_research',
            persona,
            toolMode: effectiveToolMode,
            safeSearchLevel,
            customInstructions,
            userContext,
          }),
        });

        if (!response.ok || !response.body) {
          let errMsg = `Request failed (${response.status}).`;
          try {
            const data = await response.json();
            if (data?.error) errMsg = data.error;
          } catch {
            // Keep default message
          }
          finalAssistantText = errMsg;
          finalIsError = true;
          updateAssistantMessage((m) => ({
            ...m,
            text: errMsg,
            isError: true,
          }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const event = JSON.parse(jsonStr) as {
                type: string;
                text?: string;
                sources?: GroundingSource[];
                error?: string;
              };

              if (event.type === 'delta' && event.text) {
                finalAssistantText += event.text;
                if (effectiveToolMode === 'canvas') {
                  setCanvasContent(finalAssistantText);
                }
                updateAssistantMessage((m) => ({
                  ...m,
                  text: m.text + event.text,
                }));
              } else if (event.type === 'sources' && event.sources) {
                finalSources = event.sources;
                updateAssistantMessage((m) => ({
                  ...m,
                  sources: event.sources,
                }));
              } else if (event.type === 'error') {
                finalAssistantText =
                  event.error || 'Unable to generate a response.';
                finalIsError = true;
                updateAssistantMessage((m) => ({
                  ...m,
                  text: finalAssistantText,
                  isError: true,
                }));
              }
            } catch {
              // Skip malformed chunk
            }
          }
        }

        if (!finalIsError && finalAssistantText.trim().length === 0) {
          const fallbackMsg = 'No response was generated. Please tap Try again.';
          finalAssistantText = fallbackMsg;
          finalIsError = true;
          updateAssistantMessage((m) => ({
            ...m,
            text: fallbackMsg,
            isError: true,
          }));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          aborted = true;
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Network error while contacting Super SOM.';
        finalAssistantText = message;
        finalIsError = true;
        updateAssistantMessage((m) => ({
          ...m,
          text: message,
          isError: true,
        }));
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);

        if (initialSavePromise) {
          try {
            await initialSavePromise;
          } catch {
            // Already logged
          }
        }

        if (
          user &&
          !aborted &&
          finalAssistantText.trim().length > 0 &&
          !finalIsError
        ) {
          const toPersist: Array<{ msg: ChatMessage; seq: number }> = [];
          if (!initialSavePromise && userMsgForSave) {
            toPersist.push({ msg: userMsgForSave, seq: baseSeq });
          }
          toPersist.push({
            msg: {
              id: assistantMsgId,
              role: 'model',
              text: finalAssistantText,
              createdAt: Date.now(),
              sources: finalSources,
              isError: false,
            },
            seq: userMsgForSave ? baseSeq + 1 : baseSeq,
          });

          void persistConversationMessages(
            user.uid,
            convId,
            convTitle,
            initialSavePromise ? false : isNewConversation,
            toPersist
          ).catch((saveErr) =>
            console.error('Failed to persist conversation:', saveErr)
          );
        }

        if (
          shouldAutoSpeak &&
          !aborted &&
          finalAssistantText.trim().length > 0 &&
          !finalIsError
        ) {
          handleSpeakMessage(assistantMsgId, finalAssistantText);
        }
      }
    },
    [handleSpeakMessage, languagePreference, persona, toolMode, useWebSearch, user]
  );

  const generateSongTrackResponse = useCallback(
    async (
      convId: string,
      convTitle: string,
      isNewConversation: boolean,
      userMsgForSave: ChatMessage | null,
      promptText: string,
      mood: string,
      assistantMsgId: string,
      baseSeq: number,
      initialSavePromise?: Promise<void> | null
    ) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      const updateAssistantMessage = (
        updater: (msg: ChatMessage) => ChatMessage
      ) => {
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== convId) return conv;
            return {
              ...conv,
              updatedAt: Date.now(),
              messages: conv.messages.map((m) =>
                m.id === assistantMsgId ? updater(m) : m
              ),
            };
          })
        );
      };

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user) {
          const idToken = await user.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        }
        const res = await fetch('/api/music/track', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            prompt: promptText,
            mood,
            languagePreference,
            voiceName,
            voiceGender,
          }),
        });

        const data = (await res.json()) as {
          title?: string;
          subtitle?: string;
          mood?: string;
          genre?: string;
          language?: string;
          durationSeconds?: number;
          lyrics?: string;
          coverSvg?: string;
          score?: SongTrackScore;
          vocalAudioBase64?: string | null;
          voiceName?: string;
          error?: string;
        };

        if (!res.ok || !data.lyrics || !data.score) {
          throw new Error(data.error || 'Unable to generate your song track right now.');
        }

        const resolvedMood = data.mood || mood;
        const targetDuration = Math.max(
          140,
          Math.min(180, Number(data.durationSeconds) || 166)
        );

        const [coverImageUrl, synthResult] = await Promise.all([
          renderSongCoverImageUrl(data.coverSvg, resolvedMood),
          synthesizeMusicToWav(
            {
              title: data.title || 'Super SOM Track',
              genre: data.genre || resolvedMood,
              scale: resolvedMood,
              bpm: data.score.bpm,
              instrumentLead: data.score.instrumentLead,
              drumStyle: data.score.drumStyle,
              lyrics: data.lyrics,
              chords: data.score.chords,
              melody: data.score.melody,
              bassline: data.score.bassline,
            },
            targetDuration,
            { vocalAudioBase64: data.vocalAudioBase64 }
          ),
        ]);

        const songTrack: SongTrackData = {
          status: 'ready',
          title: data.title || 'Super SOM Original Track',
          subtitle: data.subtitle,
          mood: resolvedMood,
          genre: data.genre,
          language: data.language,
          lyrics: data.lyrics,
          coverImageUrl,
          audioUrl: synthResult.url,
          audioMimeType: 'audio/wav',
          durationSeconds: Math.round(synthResult.durationSeconds || targetDuration),
          voiceName: data.voiceName || voiceName,
          score: data.score,
        };

        const introText = `Here is your ${resolvedMood.toLowerCase()} song **${songTrack.title}**.`;

        updateAssistantMessage((m) => ({
          ...m,
          text: introText,
          songTrack,
          isError: false,
        }));

        if (initialSavePromise) {
          await initialSavePromise.catch(() => undefined);
        }

        if (user) {
          const toPersist: Array<{ msg: ChatMessage; seq: number }> = [];
          if (!initialSavePromise && userMsgForSave) {
            toPersist.push({ msg: userMsgForSave, seq: baseSeq });
          }
          toPersist.push({
            msg: {
              id: assistantMsgId,
              role: 'model',
              text: introText,
              createdAt: Date.now(),
              songTrack,
              isError: false,
            },
            seq: userMsgForSave ? baseSeq + 1 : baseSeq,
          });
          void persistConversationMessages(
            user.uid,
            convId,
            convTitle,
            initialSavePromise ? false : isNewConversation,
            toPersist
          ).catch((saveErr) =>
            console.error('Failed to persist song track:', saveErr)
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          updateAssistantMessage((m) => ({
            ...m,
            text: 'Song generation stopped.',
            songTrack: undefined,
            isError: false,
          }));
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to generate your song track right now.';
        updateAssistantMessage((m) => ({
          ...m,
          text: message,
          songTrack: undefined,
          isError: true,
        }));
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
      }
    },
    [languagePreference, user, voiceGender, voiceName]
  );

  const handleUpdateSongTrack = useCallback(
    (messageId: string, patch: Partial<SongTrackData>) => {
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          messages: conv.messages.map((m) =>
            m.id === messageId && m.songTrack
              ? { ...m, songTrack: { ...m.songTrack, ...patch } }
              : m
          ),
        }))
      );
    },
    []
  );

  const handleSend = useCallback(
    async (
      text: string,
      image: ChatImage | null,
      options?: {
        fromVoice?: boolean;
        forceNewChat?: boolean;
        attachment?: ChatAttachment | null;
        toolMode?: ChatToolMode;
      }
    ) => {
      if (isStreaming || !user) return;

      handleStopSpeaking();

      const activeTool = options?.toolMode ?? toolMode;
      if (activeTool === 'canvas') {
        setIsCanvasOpen(true);
        if (text.trim()) {
          setCanvasTitle(buildTitle(text));
        }
      }

      const today = getTodayUtcDate();
      const currentCount = dailyMessageDate === today ? dailyMessageCount : 0;
      const nextCount = currentCount + 1;
      setDailyMessageCount(nextCount);
      setDailyMessageDate(today);
      void recordDailyMessageUsage(user.uid, nextCount, today).catch((err) =>
        console.error('Failed to record message stats:', err)
      );

      const now = Date.now();
      const songIntent =
        !image && !options?.attachment && activeTool === 'none'
          ? detectSongIntent(text)
          : { isSongRequest: false, mood: 'Emotional', topic: '' };

      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        text,
        image,
        attachment: options?.attachment ?? null,
        toolMode: activeTool,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: 'model',
        text: '',
        createdAt: now + 1,
        ...(songIntent.isSongRequest
          ? {
              songTrack: {
                status: 'generating' as const,
                title: buildTitle(text),
                mood: songIntent.mood,
                lyrics: '',
                durationSeconds: 166,
              },
            }
          : {}),
      };

      const targetExistingConv = options?.forceNewChat ? null : activeConversation;
      const isNewConversation = !targetExistingConv;
      const targetConvId = targetExistingConv?.id ?? makeId();
      const targetTitle = targetExistingConv?.title ?? buildTitle(text);
      const existingMessages = targetExistingConv?.messages ?? [];
      const nextHistory = [...existingMessages, userMsg];
      const baseSeq = existingMessages.length;

      if (options?.forceNewChat) {
        setWorkspaceMode('chat');
      }

      if (isNewConversation) {
        const newConv: Conversation = {
          id: targetConvId,
          title: targetTitle,
          messages: [userMsg, assistantMsg],
          messagesLoaded: true,
          createdAt: now,
          updatedAt: now,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(targetConvId);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  updatedAt: now,
                  messagesLoaded: true,
                  messages: [...c.messages, userMsg, assistantMsg],
                }
              : c
          )
        );
      }

      const initialSavePromise = persistConversationMessages(
        user.uid,
        targetConvId,
        targetTitle,
        isNewConversation,
        [{ msg: userMsg, seq: baseSeq }]
      ).catch((err) => {
        console.error('Failed to persist user message:', err);
      });

      if (songIntent.isSongRequest) {
        await generateSongTrackResponse(
          targetConvId,
          targetTitle,
          isNewConversation,
          userMsg,
          text,
          songIntent.mood,
          assistantMsg.id,
          baseSeq,
          initialSavePromise
        );
        return;
      }

      const shouldAutoSpeak = voiceReplyEnabled || Boolean(options?.fromVoice);
      await streamResponse(
        targetConvId,
        targetTitle,
        isNewConversation,
        userMsg,
        nextHistory,
        assistantMsg.id,
        baseSeq,
        shouldAutoSpeak,
        initialSavePromise,
        activeTool
      );
    },
    [
      activeConversation,
      dailyMessageCount,
      dailyMessageDate,
      generateSongTrackResponse,
      handleStopSpeaking,
      isStreaming,
      streamResponse,
      toolMode,
      user,
      voiceReplyEnabled,
    ]
  );

  const handleRegenerate = useCallback(async () => {
    if (!activeConversation || isStreaming || !user) return;
    handleStopSpeaking();
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    const lastMsg = msgs[msgs.length - 1];
    const lastIsModel = lastMsg?.role === 'model';
    const baseMessages = lastIsModel ? msgs.slice(0, -1) : msgs;
    if (baseMessages.length === 0) return;

    const lastUserMsg = [...baseMessages].reverse().find((m) => m.role === 'user');
    const songIntent =
      lastUserMsg && !lastUserMsg.image && !lastUserMsg.attachment
        ? detectSongIntent(lastUserMsg.text)
        : { isSongRequest: false, mood: 'Emotional', topic: '' };
    const shouldRegenerateSong =
      Boolean(lastUserMsg) &&
      (songIntent.isSongRequest || Boolean(lastIsModel && lastMsg?.songTrack));

    const assistantMsg: ChatMessage = {
      id: makeId(),
      role: 'model',
      text: '',
      createdAt: Date.now(),
      ...(shouldRegenerateSong && lastUserMsg
        ? {
            songTrack: {
              status: 'generating' as const,
              title: buildTitle(lastUserMsg.text),
              mood: songIntent.mood,
              lyrics: '',
              durationSeconds: 166,
            },
          }
        : {}),
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [...baseMessages, assistantMsg],
            }
          : c
      )
    );

    if (lastIsModel && lastMsg?.id) {
      void removeMessagesFromFirestore(user.uid, activeConversation.id, [
        lastMsg.id,
      ]).catch((err) => console.error('Failed to remove replaced reply:', err));
    }

    if (shouldRegenerateSong && lastUserMsg) {
      await generateSongTrackResponse(
        activeConversation.id,
        activeConversation.title,
        false,
        null,
        lastUserMsg.text,
        songIntent.mood,
        assistantMsg.id,
        baseMessages.length
      );
      return;
    }

    await streamResponse(
      activeConversation.id,
      activeConversation.title,
      false,
      null,
      baseMessages,
      assistantMsg.id,
      baseMessages.length,
      voiceReplyEnabled
    );
  }, [
    activeConversation,
    generateSongTrackResponse,
    handleStopSpeaking,
    isStreaming,
    streamResponse,
    user,
    voiceReplyEnabled,
  ]);

  const handleEditMessage = useCallback(
    async (messageId: string, newText: string) => {
      if (!activeConversation || isStreaming || !user) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      handleStopSpeaking();

      const today = getTodayUtcDate();
      const currentCount = dailyMessageDate === today ? dailyMessageCount : 0;
      const nextCount = currentCount + 1;
      setDailyMessageCount(nextCount);
      setDailyMessageDate(today);
      void recordDailyMessageUsage(user.uid, nextCount, today).catch((err) =>
        console.error('Failed to record message stats:', err)
      );

      const original = activeConversation.messages[idx];
      const prefix = activeConversation.messages.slice(0, idx);
      const removedIds = activeConversation.messages
        .slice(idx)
        .map((m) => m.id);

      const songIntent =
        !original.image && !original.attachment
          ? detectSongIntent(newText)
          : { isSongRequest: false, mood: 'Emotional', topic: '' };

      const now = Date.now();
      const editedUserMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        text: newText,
        image: original.image ?? null,
        attachment: original.attachment ?? null,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: 'model',
        text: '',
        createdAt: now + 1,
        ...(songIntent.isSongRequest
          ? {
              songTrack: {
                status: 'generating' as const,
                title: buildTitle(newText),
                mood: songIntent.mood,
                lyrics: '',
                durationSeconds: 166,
              },
            }
          : {}),
      };
      const nextHistory = [...prefix, editedUserMsg];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                updatedAt: now,
                messagesLoaded: true,
                messages: [...nextHistory, assistantMsg],
              }
            : c
        )
      );

      if (removedIds.length > 0) {
        void removeMessagesFromFirestore(
          user.uid,
          activeConversation.id,
          removedIds
        ).catch((err) =>
          console.error('Failed to delete edited branch messages:', err)
        );
      }

      const initialSavePromise = persistConversationMessages(
        user.uid,
        activeConversation.id,
        activeConversation.title,
        false,
        [{ msg: editedUserMsg, seq: prefix.length }]
      ).catch((err) => {
        console.error('Failed to persist edited user message:', err);
      });

      if (songIntent.isSongRequest) {
        await generateSongTrackResponse(
          activeConversation.id,
          activeConversation.title,
          false,
          editedUserMsg,
          newText,
          songIntent.mood,
          assistantMsg.id,
          prefix.length,
          initialSavePromise
        );
        return;
      }

      await streamResponse(
        activeConversation.id,
        activeConversation.title,
        false,
        editedUserMsg,
        nextHistory,
        assistantMsg.id,
        prefix.length,
        voiceReplyEnabled,
        initialSavePromise
      );
    },
    [
      activeConversation,
      dailyMessageCount,
      dailyMessageDate,
      generateSongTrackResponse,
      handleStopSpeaking,
      isStreaming,
      streamResponse,
      user,
      voiceReplyEnabled,
    ]
  );

  const handleSendImageToChat = useCallback(
    (image: ChatImage, prompt: string) => {
      handleStop();
      handleStopSpeaking();
      setWorkspaceMode('chat');
      setActiveId(null);
      void (async () => {
        if (!user) return;
        const today = getTodayUtcDate();
        const currentCount = dailyMessageDate === today ? dailyMessageCount : 0;
        const nextCount = currentCount + 1;
        setDailyMessageCount(nextCount);
        setDailyMessageDate(today);
        void recordDailyMessageUsage(user.uid, nextCount, today).catch((err) =>
          console.error('Failed to record message stats:', err)
        );

        const now = Date.now();
        const userMsg: ChatMessage = {
          id: makeId(),
          role: 'user',
          text: prompt,
          image,
          createdAt: now,
        };
        const assistantMsg: ChatMessage = {
          id: makeId(),
          role: 'model',
          text: '',
          createdAt: now + 1,
        };
        const targetConvId = makeId();
        const targetTitle = buildTitle(prompt);

        setConversations((prev) => [
          {
            id: targetConvId,
            title: targetTitle,
            messages: [userMsg, assistantMsg],
            messagesLoaded: true,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
        setActiveId(targetConvId);

        const initialSavePromise = persistConversationMessages(
          user.uid,
          targetConvId,
          targetTitle,
          true,
          [{ msg: userMsg, seq: 0 }]
        ).catch((err) => {
          console.error('Failed to persist image prompt message:', err);
        });

        await streamResponse(
          targetConvId,
          targetTitle,
          true,
          userMsg,
          [userMsg],
          assistantMsg.id,
          0,
          voiceReplyEnabled,
          initialSavePromise
        );
      })();
    },
    [
      dailyMessageCount,
      dailyMessageDate,
      handleStop,
      handleStopSpeaking,
      streamResponse,
      user,
      voiceReplyEnabled,
    ]
  );

  const handleSendCodeToChat = useCallback(
    (promptText: string) => {
      handleStop();
      handleStopSpeaking();
      setPersona('coder');
      setWorkspaceMode('chat');
      setActiveId(null);
      void (async () => {
        if (!user) return;
        const today = getTodayUtcDate();
        const currentCount = dailyMessageDate === today ? dailyMessageCount : 0;
        const nextCount = currentCount + 1;
        setDailyMessageCount(nextCount);
        setDailyMessageDate(today);
        void recordDailyMessageUsage(user.uid, nextCount, today).catch((err) =>
          console.error('Failed to record message stats:', err)
        );

        const now = Date.now();
        const userMsg: ChatMessage = {
          id: makeId(),
          role: 'user',
          text: promptText,
          createdAt: now,
        };
        const assistantMsg: ChatMessage = {
          id: makeId(),
          role: 'model',
          text: '',
          createdAt: now + 1,
        };
        const targetConvId = makeId();
        const targetTitle = buildTitle(promptText);

        setConversations((prev) => [
          {
            id: targetConvId,
            title: targetTitle,
            messages: [userMsg, assistantMsg],
            messagesLoaded: true,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ]);
        setActiveId(targetConvId);

        const initialSavePromise = persistConversationMessages(
          user.uid,
          targetConvId,
          targetTitle,
          true,
          [{ msg: userMsg, seq: 0 }]
        ).catch((err) => {
          console.error('Failed to persist code prompt message:', err);
        });

        await streamResponse(
          targetConvId,
          targetTitle,
          true,
          userMsg,
          [userMsg],
          assistantMsg.id,
          0,
          voiceReplyEnabled,
          initialSavePromise
        );
      })();
    },
    [
      dailyMessageCount,
      dailyMessageDate,
      handleStop,
      handleStopSpeaking,
      streamResponse,
      user,
      voiceReplyEnabled,
    ]
  );

  const handleExportChat = useCallback(() => {
    if (!activeConversation || activeConversation.messages.length === 0) return;
    const lines = [
      `# ${activeConversation.title}`,
      '',
      ...activeConversation.messages.map((m) =>
        m.role === 'user'
          ? `## You\n\n${m.text}\n`
          : `## Super SOM\n\n${m.text}\n`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-chat'}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [activeConversation]);

  if (!authReady) {
    return (
      <div className="fita-canvas flex min-h-dvh w-full flex-col items-center justify-center gap-4 text-slate-300">
        <FitaOrb size={56} isThinking />
        <span className="font-display text-sm font-bold tracking-[0.08em] text-indigo-200">
          Super SOM
        </span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const headerContextTitle =
    workspaceMode === 'history'
      ? 'Chat History'
      : workspaceMode === 'code'
        ? 'Coding Helper'
        : workspaceMode === 'projects'
          ? 'Projects'
          : workspaceMode === 'image'
            ? 'Images'
            : workspaceMode === 'library'
              ? 'Library'
              : workspaceMode === 'customize'
                ? 'Customize'
                : workspaceMode === 'finances'
                  ? 'Finances'
                  : workspaceMode === 'admin_inbox'
                    ? 'Admin Inbox'
                    : workspaceMode === 'support'
                      ? 'Admin Support Chat'
                      : workspaceMode === 'explore'
                        ? 'Explore'
                        : workspaceMode === 'video'
                          ? 'Video Maker'
                          : workspaceMode === 'music'
                            ? 'Music Maker'
                            : activeConversation?.title ?? null;

  const lastUserMessageText =
    [...(activeConversation?.messages ?? [])]
      .reverse()
      .find((m) => m.role === 'user')?.text ?? '';
  const lastAssistantMessageText =
    [...(activeConversation?.messages ?? [])]
      .reverse()
      .find((m) => m.role === 'model' && !m.isError)?.text ?? '';

  return (
    <div className="fita-canvas flex h-dvh w-full overflow-hidden text-slate-100">
      <Sidebar
        user={user}
        conversations={conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        languagePreference={languagePreference}
        voiceGender={voiceGender}
        voiceName={voiceName}
        workspaceMode={workspaceMode}
        plan={userPlan}
        billingCycle={billingCycle}
        pricing={pricing}
        dailyCodeCount={effectiveDailyCodeCount}
        isOwnerAdmin={isOwnerAdmin}
        pendingOrdersCount={adminOrders.filter((o) => o.status === 'pending').length}
        supportUnreadCount={supportUnreadCount}
        onSelectMode={handleSelectMode}
        onOpenSubscription={handleOpenSubscription}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onChangeLanguage={handleChangeLanguage}
        onChangeVoiceGender={handleChangeVoiceGender}
        onSignOut={handleSignOut}
        onOpenPrivacyPolicy={() => setIsPrivacyPolicyOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-indigo-400/15 bg-[#060918]/85 px-2.5 backdrop-blur-md sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-indigo-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!sidebarOpen) setSidebarOpen(true);
              }}
              className="flex min-w-0 items-center gap-2 text-left focus-visible:outline-none"
            >
              {!sidebarOpen && <FitaOrb size={22} />}
              <span className="font-display text-sm font-bold text-white whitespace-nowrap shrink-0">
                Super SOM
              </span>
              {headerContextTitle && (
                <>
                  <span className="hidden text-slate-600 lg:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden max-w-[140px] truncate text-xs text-slate-300 lg:inline xl:max-w-xs">
                    {headerContextTitle}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Top Language Dropdown (All 29 Languages + Auto-detect) */}
            <div className="hidden h-8 items-center gap-1.5 rounded-xl border border-indigo-400/20 bg-[#0E1535] px-2 sm:flex">
              <Globe className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
              <select
                aria-label="Top language selector"
                value={languagePreference}
                onChange={(e) => handleChangeLanguage(e.target.value)}
                className="h-7 max-w-[128px] cursor-pointer bg-transparent text-xs font-medium text-slate-100 focus:outline-none md:max-w-[155px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.label}
                    value={lang.label}
                    className="bg-[#0A0F27] text-slate-100"
                  >
                    {lang.label === 'Auto-detect'
                      ? 'Auto-detect'
                      : `${lang.label} (${lang.nativeName})`}
                  </option>
                ))}
              </select>
            </div>

            {/* Top Voice Male / Female Toggle */}
            <div
              className="hidden h-8 items-center rounded-xl border border-indigo-400/20 bg-[#0E1535] p-0.5 sm:inline-flex shrink-0"
              role="group"
              aria-label="Voice gender"
            >
              <button
                type="button"
                onClick={() => handleChangeVoiceGender('male')}
                aria-pressed={voiceGender === 'male'}
                title={`Male voice for ${languagePreference}`}
                className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  voiceGender === 'male'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Male
              </button>
              <button
                type="button"
                onClick={() => handleChangeVoiceGender('female')}
                aria-pressed={voiceGender === 'female'}
                title={`Female voice for ${languagePreference}`}
                className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  voiceGender === 'female'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Female
              </button>
            </div>

            {workspaceMode === 'chat' &&
              activeConversation &&
              activeConversation.messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportChat}
                  aria-label="Export conversation as Markdown"
                  title="Export chat (.md)"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-[#0E1535] text-slate-300 transition-colors hover:border-indigo-400/45 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              )}

            <button
              type="button"
              onClick={handleNewChat}
              aria-label="New chat"
              title="New chat"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#0E1535] px-2.5 text-xs font-medium text-slate-100 transition-colors hover:border-indigo-400/45 hover:bg-[#151F4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">New</span>
            </button>

            {/* Subscription / Upgrade Pro Button (Small, Right Side Only) */}
            <button
              type="button"
              onClick={() => handleOpenSubscription()}
              aria-label="Subscription and Pro Upgrade"
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap shrink-0 ${
                userPlan === 'pro'
                  ? 'border border-emerald-400/40 bg-emerald-600/90 shadow-emerald-950/50'
                  : 'bg-gradient-to-r from-amber-500 via-indigo-600 to-violet-600 shadow-indigo-950/60'
              }`}
            >
              <Crown className="h-3 w-3 shrink-0 text-amber-200" />
              <span>
                {userPlan === 'pro' ? 'Pro' : 'Upgrade Pro'}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Top Language & Voice Strip (keeps header clean so Super SOM is never cut) */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-indigo-400/15 bg-[#070B1E]/90 px-2.5 sm:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-indigo-400/20 bg-[#0E1535] px-2 h-8">
            <Globe className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
            <select
              aria-label="Mobile top language selector"
              value={languagePreference}
              onChange={(e) => handleChangeLanguage(e.target.value)}
              className="h-7 w-full min-w-0 cursor-pointer bg-transparent text-xs font-medium text-slate-100 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option
                  key={lang.label}
                  value={lang.label}
                  className="bg-[#0A0F27] text-slate-100"
                >
                  {lang.label === 'Auto-detect'
                    ? 'Auto-detect'
                    : `${lang.label} (${lang.nativeName})`}
                </option>
              ))}
            </select>
          </div>

          <div
            className="inline-flex h-8 shrink-0 items-center rounded-xl border border-indigo-400/20 bg-[#0E1535] p-0.5"
            role="group"
            aria-label="Mobile voice gender"
          >
            <button
              type="button"
              onClick={() => handleChangeVoiceGender('male')}
              aria-pressed={voiceGender === 'male'}
              className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                voiceGender === 'male'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Male
            </button>
            <button
              type="button"
              onClick={() => handleChangeVoiceGender('female')}
              aria-pressed={voiceGender === 'female'}
              className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                voiceGender === 'female'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Female
            </button>
          </div>
        </div>

        {workspaceMode === 'history' ? (
          <ChatHistoryStudio
            conversations={conversations}
            activeId={activeId}
            onSelectConversation={handleSelectConversation}
            onNewChat={handleNewChat}
            onDeleteConversation={handleDeleteConversation}
          />
        ) : workspaceMode === 'code' ? (
          <CodingHelperStudio
            languagePreference={languagePreference}
            plan={userPlan}
            dailyCodeCount={effectiveDailyCodeCount}
            onConsumeCodeQuota={handleConsumeCodeQuota}
            onOpenSubscription={handleOpenSubscription}
            onSendCodeToChat={handleSendCodeToChat}
          />
        ) : workspaceMode === 'projects' ? (
          <CodingHelperStudio
            languagePreference={languagePreference}
            plan={userPlan}
            dailyCodeCount={effectiveDailyCodeCount}
            initialTask="files"
            onConsumeCodeQuota={handleConsumeCodeQuota}
            onOpenSubscription={handleOpenSubscription}
            onSendCodeToChat={handleSendCodeToChat}
          />
        ) : workspaceMode === 'image' ? (
          <ImageMakerStudio
            languagePreference={languagePreference}
            onImageCreated={handleConsumeImageQuota}
            onSendImageToChat={handleSendImageToChat}
          />
        ) : workspaceMode === 'library' ? (
          <LibraryStudio
            conversations={conversations}
            onSelectConversation={handleSelectConversation}
            onDeleteConversation={handleDeleteConversation}
          />
        ) : workspaceMode === 'customize' ? (
          <CustomizeStudio
            languagePreference={languagePreference}
            persona={persona}
            onChangePersona={setPersona}
          />
        ) : workspaceMode === 'finances' ? (
          <FinancesStudio
            plan={userPlan}
            billingCycle={billingCycle}
            countryCode={countryCode}
            pricing={pricing}
            dailyMessageCount={effectiveDailyCount}
            dailyImageCount={effectiveDailyImageCount}
            dailyCodeCount={effectiveDailyCodeCount}
            subscriptionRenewAt={subscriptionRenewAt}
            cardLast4={cardLast4}
            paymentMethod={paymentMethod}
            paymentMethodLabel={paymentMethodLabel}
            paymentReference={paymentReference}
            paymentOrders={paymentOrders}
            isOwnerAdmin={isOwnerAdmin}
            adminOrders={adminOrders}
            onAdminConfirmOrder={handleAdminConfirmOrder}
            onAdminRejectOrder={handleAdminRejectOrder}
            onOpenAdminInbox={() => handleSelectMode('admin_inbox')}
            onOpenSubscription={() => handleOpenSubscription()}
          />
        ) : workspaceMode === 'admin_inbox' ? (
          <AdminInboxStudio
            isOwnerAdmin={isOwnerAdmin}
            adminOrders={adminOrders}
            supportUnreadCount={supportUnreadCount}
            onRefreshOrders={handleRefreshAdminOrders}
            onAdminConfirmOrder={handleAdminConfirmOrder}
            onAdminRejectOrder={handleAdminRejectOrder}
            onOpenSupportChat={(order) => void handleOpenSupportFromAdmin(order)}
          />
        ) : workspaceMode === 'support' ? (
          <WhatsAppSupportChat
            user={user}
            isOwnerAdmin={isOwnerAdmin}
            initialThreadId={activeSupportThreadId}
            onBackToStudio={
              isOwnerAdmin ? () => handleSelectMode('admin_inbox') : undefined
            }
          />
        ) : workspaceMode === 'explore' ? (
          <ExploreStudio
            onSelectMode={handleSelectMode}
            onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
            onSelectStarter={(prompt) =>
              handleSend(prompt, null, { forceNewChat: true })
            }
          />
        ) : workspaceMode === 'video' ? (
          <VideoMakerStudio
            languagePreference={languagePreference}
            plan={userPlan}
            proEntitlementToken={proEntitlementToken}
            onOpenSubscription={handleOpenSubscription}
          />
        ) : workspaceMode === 'music' ? (
          <MusicMakerStudio
            languagePreference={languagePreference}
            voiceGender={voiceGender}
            voiceName={voiceName}
            plan={userPlan}
            proEntitlementToken={proEntitlementToken}
            onChangeLanguage={handleChangeLanguage}
            onChangeVoiceGender={handleChangeVoiceGender}
            onOpenSubscription={handleOpenSubscription}
          />
        ) : (
          <>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <div className="flex min-w-0 flex-1 flex-col">
                <MessageList
                  messages={activeConversation?.messages ?? []}
                  isStreaming={isStreaming}
                  isLoadingMessages={isLoadingMessages}
                  speakingMessageId={speakingMessageId}
                  persona={persona}
                  plan={userPlan}
                  pricing={pricing}
                  onOpenSubscription={() => handleOpenSubscription()}
                  onChangePersona={setPersona}
                  onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
                  onSelectMode={handleSelectMode}
                  onSpeakMessage={handleSpeakMessage}
                  onStopSpeaking={handleStopSpeaking}
                  onSelectStarter={(prompt) => handleSend(prompt, null)}
                  onEditMessage={handleEditMessage}
                  onUpdateSongTrack={handleUpdateSongTrack}
                  onRegenerate={handleRegenerate}
                />

                <ChatComposer
                  isStreaming={isStreaming}
                  useWebSearch={useWebSearch}
                  voiceReplyEnabled={voiceReplyEnabled}
                  languagePreference={languagePreference}
                  voiceGender={voiceGender}
                  voiceName={voiceName}
                  persona={persona}
                  toolMode={toolMode}
                  onChangeLanguage={handleChangeLanguage}
                  onChangeVoiceGender={handleChangeVoiceGender}
                  onChangePersona={setPersona}
                  onChangeToolMode={handleChangeToolMode}
                  onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
                  onOpenImageMaker={() => handleSelectMode('image')}
                  onOpenMusicMaker={() => handleSelectMode('music')}
                  onOpenVideoMaker={() => handleSelectMode('video')}
                  onOpenCanvasPanel={() => setIsCanvasOpen(true)}
                  onToggleWebSearch={() => setUseWebSearch((prev) => !prev)}
                  onToggleVoiceReply={() => {
                    setVoiceReplyEnabled((prev) => {
                      if (prev) handleStopSpeaking();
                      return !prev;
                    });
                  }}
                  onSend={handleSend}
                  onStop={handleStop}
                />
              </div>

              <CanvasPanel
                isOpen={isCanvasOpen}
                title={canvasTitle}
                content={canvasContent}
                onChangeTitle={setCanvasTitle}
                onChangeContent={setCanvasContent}
                onClose={() => setIsCanvasOpen(false)}
              />
            </div>
          </>
        )}
      </div>

      <VoiceModeOverlay
        isOpen={isVoiceModeOpen}
        isStreaming={isStreaming}
        isSpeaking={speakingMessageId !== null}
        languagePreference={languagePreference}
        voiceGender={voiceGender}
        voiceName={voiceName}
        lastUserText={lastUserMessageText}
        lastAssistantText={lastAssistantMessageText}
        onChangeLanguage={handleChangeLanguage}
        onChangeVoiceGender={handleChangeVoiceGender}
        onChangeVoice={handleChangeVoice}
        onSubmitTranscript={(text) =>
          handleSend(text, null, { fromVoice: true })
        }
        onStopSpeaking={handleStopSpeaking}
        onStopStreaming={handleStop}
        onClose={() => setIsVoiceModeOpen(false)}
      />

      <SubscriptionModal
        isOpen={isSubscriptionOpen}
        currentPlan={userPlan}
        activeBillingCycle={billingCycle}
        countryCode={countryCode}
        pricing={pricing}
        subscriptionRenewAt={subscriptionRenewAt}
        cardLast4={cardLast4}
        paymentMethod={paymentMethod}
        paymentMethodLabel={paymentMethodLabel}
        paymentReference={paymentReference}
        paymentOrders={paymentOrders}
        reasonPrompt={upgradeReason}
        initialHandoff={paymentHandoff}
        onChangeCountry={handleChangeCountry}
        onClose={() => {
          setIsSubscriptionOpen(false);
          setPaymentHandoff(null);
        }}
        onGatewayVerified={handleGatewayVerified}
        onSubmitPendingOrder={handleSubmitPendingOrder}
        onCancelPlan={handleCancelPlan}
      />

      <PrivacyPolicyModal
        isOpen={isPrivacyPolicyOpen}
        onClose={() => setIsPrivacyPolicyOpen(false)}
      />

      <AboutModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        onOpenPrivacyPolicy={() => {
          setIsAboutOpen(false);
          setIsPrivacyPolicyOpen(true);
        }}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        plan={userPlan}
        voiceName={voiceName}
        voiceGender={voiceGender}
        voiceReplyEnabled={voiceReplyEnabled}
        onChangeVoice={handleChangeVoice}
        onChangeVoiceGender={handleChangeVoiceGender}
        onToggleVoiceReply={(enabled) => {
          setVoiceReplyEnabled(enabled);
          if (!enabled) handleStopSpeaking();
        }}
        languagePreference={languagePreference}
        onChangeLanguage={handleChangeLanguage}
        onOpenSubscription={() => {
          setIsSettingsOpen(false);
          handleOpenSubscription();
        }}
        onOpenPrivacyPolicy={() => {
          setIsSettingsOpen(false);
          setIsPrivacyPolicyOpen(true);
        }}
        onSignOut={handleSignOut}
        onClearAllHistory={() => {
          handleStop();
          handleStopSpeaking();
          const ids = conversations.map((c) => c.id);
          setActiveId(null);
          setConversations([]);
          if (user && ids.length > 0) {
            void Promise.all(
              ids.map((id) =>
                removeConversationFromFirestore(user.uid, id).catch((err) =>
                  console.error('Failed to remove conversation:', err)
                )
              )
            );
          }
        }}
        totalConversationsCount={conversations.length}
      />
    </div>
  );
}

