import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  CreditCard,
  ExternalLink,
  Film,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  MessageSquare,
  Music,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  getPaymentMethodsForCountry,
  type CountryPaymentMethod,
} from '../lib/countryPayments';
import { uploadPaymentScreenshot } from '../lib/firestoreChats';
import {
  COUNTRY_OPTIONS,
  getCyclePricing,
  type RegionalPricing,
} from '../lib/pricing';
import {
  FREE_DAILY_CODE_LIMIT,
  type BillingCycle,
  type PaymentMethodType,
  type PaymentOrder,
  type PaymentSubmission,
  type PlanTier,
} from '../types/chat';

interface SubscriptionModalProps {
  isOpen: boolean;
  currentPlan: PlanTier;
  activeBillingCycle: BillingCycle;
  countryCode: string;
  pricing: RegionalPricing;
  subscriptionRenewAt: string;
  cardLast4: string;
  paymentMethod?: PaymentMethodType;
  paymentMethodLabel?: string;
  paymentReference?: string;
  paymentOrders: PaymentOrder[];
  reasonPrompt?: string | null;
  initialHandoff?: { cycle: BillingCycle; methodId: string } | null;
  onChangeCountry: (countryCode: string) => void;
  onClose: () => void;
  onGatewayVerified: (
    last4: string,
    cycle: BillingCycle,
    paymentSubmission: PaymentSubmission
  ) => void;
  onSubmitPendingOrder: (params: {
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
  }) => Promise<PaymentOrder>;
  onCancelPlan: () => Promise<void>;
}

function renderMethodIcon(inputType: CountryPaymentMethod['inputType']) {
  switch (inputType) {
    case 'wallet_phone':
      return <Smartphone className="h-5 w-5 text-amber-400" />;
    case 'handle_id':
      return <Wallet className="h-5 w-5 text-emerald-400" />;
    case 'bank_transfer':
      return <Building2 className="h-5 w-5 text-sky-400" />;
    case 'express_wallet':
      return <Sparkles className="h-5 w-5 text-violet-400" />;
    case 'card':
    default:
      return <CreditCard className="h-5 w-5 text-indigo-400" />;
  }
}

export function SubscriptionModal({
  isOpen,
  currentPlan,
  activeBillingCycle,
  countryCode,
  pricing,
  subscriptionRenewAt,
  cardLast4,
  paymentMethod: initialPaymentMethod,
  paymentMethodLabel: initialPaymentMethodLabel,
  paymentOrders,
  reasonPrompt,
  initialHandoff,
  onChangeCountry,
  onClose,
  onGatewayVerified,
  onSubmitPendingOrder,
  onCancelPlan,
}: SubscriptionModalProps) {
  const countryMethods = useMemo(
    () => getPaymentMethodsForCountry(countryCode),
    [countryCode]
  );

  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('yearly');
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    () => countryMethods[0]?.id ?? 'jazzcash'
  );
  const [step, setStep] = useState<'pay' | 'screenshot'>('pay');
  const [txnRefInput, setTxnRefInput] = useState('');
  const [buyerNoteInput, setBuyerNoteInput] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [gatewayConfig, setGatewayConfig] = useState<{
    stripeEnabled: boolean;
    jazzcashMerchantEnabled: boolean;
  }>({ stripeEnabled: false, jazzcashMerchantEnabled: false });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [paymentFailedMsg, setPaymentFailedMsg] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<PaymentOrder | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<{
    methodLabel: string;
    countryName: string;
    referenceId: string;
    amount: string;
    date: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (screenshotPreviewUrl) {
        URL.revokeObjectURL(screenshotPreviewUrl);
      }
    };
  }, [screenshotPreviewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    if (currentPlan === 'pro') {
      setSelectedCycle(activeBillingCycle);
    } else if (initialHandoff) {
      setSelectedCycle(initialHandoff.cycle);
      if (initialHandoff.methodId) {
        setSelectedMethodId(initialHandoff.methodId);
      }
      setStep('screenshot');
    } else {
      setStep('pay');
    }
    setPaymentFailedMsg(null);
    setPendingNotice(null);

    void fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) {
          setGatewayConfig({
            stripeEnabled: Boolean(cfg.stripeEnabled),
            jazzcashMerchantEnabled: Boolean(cfg.jazzcashMerchantEnabled),
          });
        }
      })
      .catch(() => {
        // Keep fail-closed defaults
      });
  }, [activeBillingCycle, currentPlan, initialHandoff, isOpen]);

  useEffect(() => {
    const first = countryMethods[0];
    if (first && !countryMethods.some((m) => m.id === selectedMethodId)) {
      setSelectedMethodId(first.id);
      setPaymentFailedMsg(null);
    }
  }, [countryMethods, selectedMethodId]);

  const activeMethod: CountryPaymentMethod = useMemo(
    () =>
      countryMethods.find((m) => m.id === selectedMethodId) ?? countryMethods[0],
    [countryMethods, selectedMethodId]
  );

  const countrySelectOptions = useMemo(() => {
    const exists = COUNTRY_OPTIONS.some((c) => c.code === countryCode);
    if (exists) return COUNTRY_OPTIONS;
    return [
      { code: countryCode, name: pricing.countryName },
      ...COUNTRY_OPTIONS,
    ];
  }, [countryCode, pricing.countryName]);

  if (!isOpen) return null;

  const selectedPricing = getCyclePricing(pricing, selectedCycle);
  const activePlanPricing = getCyclePricing(pricing, activeBillingCycle);
  const latestOrder = paymentOrders[0] ?? null;

  const handleSelectScreenshotFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
        file.type
      )
    ) {
      setPaymentFailedMsg(
        'Please select a valid JPG, PNG, or WEBP screenshot image.'
      );
      return;
    }
    setPaymentFailedMsg(null);
    if (screenshotPreviewUrl) {
      URL.revokeObjectURL(screenshotPreviewUrl);
    }
    setScreenshotFile(file);
    setScreenshotPreviewUrl(URL.createObjectURL(file));
  };

  // Big Pay Button handler: JazzCash app opens automatically, amount 5000 pre-filled, receiver name Talha pre-filled, receiver number hidden
  const handleHiddenPayLaunch = async (e: FormEvent) => {
    e.preventDefault();
    if (isProcessing || !activeMethod) return;
    setPaymentFailedMsg(null);
    setPendingNotice(null);
    setIsProcessing(true);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Payment Failed: Please sign in first.');
      }
      const idToken = await currentUser.getIdToken();

      if (
        gatewayConfig.stripeEnabled &&
        (activeMethod.inputType === 'card' ||
          activeMethod.inputType === 'express_wallet')
      ) {
        const checkoutRes = await fetch('/api/payments/create-checkout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            countryCode,
            billingCycle: selectedCycle,
            methodId: activeMethod.id,
            methodLabel: activeMethod.name,
          }),
        });
        const checkoutData = (await checkoutRes.json()) as {
          ok?: boolean;
          checkoutUrl?: string;
          error?: string;
        };
        if (checkoutRes.ok && checkoutData.ok && checkoutData.checkoutUrl) {
          window.location.assign(checkoutData.checkoutUrl);
          return;
        }
        throw new Error(
          checkoutData.error ||
            'Payment Failed: Checkout could not be started. Pro was NOT activated.'
        );
      }

      const launchRes = await fetch('/api/payments/hidden-launch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          countryCode,
          billingCycle: selectedCycle,
          methodId: activeMethod.id,
          methodLabel: activeMethod.name,
        }),
      });
      const launchData = (await launchRes.json()) as {
        ok?: boolean;
        launchUrl?: string;
        error?: string;
      };
      if (!launchRes.ok || !launchData.ok || !launchData.launchUrl) {
        throw new Error(
          launchData.error ||
            'Payment Failed: Could not prepare Pay launch. Pro was NOT activated.'
        );
      }

      window.location.assign(launchData.launchUrl);
    } catch (err) {
      setPaymentFailedMsg(
        err instanceof Error
          ? err.message
          : 'Payment Failed: Could not launch JazzCash app. Pro was NOT activated.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Upload Screenshot button: sends screenshot directly to Admin Inbox (Admin: Talha)
  const handleSendProofToAdminInbox = async () => {
    if (isSubmittingOrder || !activeMethod) return;
    setPaymentFailedMsg(null);
    setPendingNotice(null);

    const cleanRef = txnRefInput.trim();
    if (!screenshotFile && cleanRef.length < 3) {
      setPaymentFailedPosMessage(
        'Please upload your payment screenshot or enter your Transaction ID.'
      );
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Payment Failed: Please sign in first.');
      }

      let uploadedProof: { proofId: string; mimeType: string } | null = null;
      if (screenshotFile) {
        uploadedProof = await uploadPaymentScreenshot(
          currentUser,
          screenshotFile
        );
      }

      const createdOrder = await onSubmitPendingOrder({
        countryCode,
        billingCycle: selectedCycle,
        methodId: activeMethod.id,
        methodLabel: `${activeMethod.name} (Talha)`,
        amountLabel: selectedPricing.fullPriceLabel,
        transactionRef: cleanRef || `TALHA-${Date.now().toString().slice(-6)}`,
        hasScreenshot: Boolean(uploadedProof),
        screenshotProofId: uploadedProof?.proofId || '',
        screenshotMimeType: uploadedProof?.mimeType || '',
        buyerNote: buyerNoteInput.trim(),
      });

      setPendingNotice(createdOrder);
      setTxnRefInput('');
      setBuyerNoteInput('');
      setScreenshotFile(null);
      if (screenshotPreviewUrl) {
        URL.revokeObjectURL(screenshotPreviewUrl);
        setScreenshotPreviewUrl(null);
      }
    } catch (err) {
      setPaymentFailedMsg(
        err instanceof Error
          ? err.message
          : 'Payment Failed: Could not send screenshot to Admin Panel. Pro was NOT activated.'
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const setPaymentFailedPosMessage = (msg: string) => {
    setPaymentFailedMsg(msg);
  };

  const handleCancel = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setPaymentFailedMsg(null);
    try {
      await onCancelPlan();
      setConfirmCancel(false);
      onClose();
    } catch {
      setPaymentFailedMsg('Could not cancel subscription right now.');
    } finally {
      setIsProcessing(false);
    }
  };

  const formattedRenewDate = subscriptionRenewAt
    ? new Date(subscriptionRenewAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : selectedCycle === 'yearly'
      ? 'Next year'
      : 'Next month';

  const freePriceDisplay = pricing.currency === 'PKR' ? '0 PKR' : '$0';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/85 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="som-pro-title"
    >
      <div className="fita-scroll max-h-[94dvh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-indigo-400/25 bg-[#0A0F26] p-5 shadow-2xl shadow-indigo-950/80 sm:p-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="h-4 w-4" />
              <span>Super SOM · Receiver: Talha (Pakistan)</span>
            </div>
            <h2
              id="som-pro-title"
              className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl"
            >
              {currentPlan === 'pro'
                ? 'Your Super SOM Pro Membership'
                : 'Upgrade to Super SOM Pro (10s Easy Pay)'}
            </h2>
            {reasonPrompt && currentPlan !== 'pro' && (
              <p className="mt-1.5 text-sm text-indigo-200">{reasonPrompt}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receiver & Country Bar (Admin Number Hidden) */}
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-indigo-400/15 bg-[#0E1433]/85 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="text-xs font-semibold text-white">
              Country: Pakistan (PKR) · Receiver: <strong className="text-amber-300">Talha (JazzCash)</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Admin Number 100% Hidden &amp; Secure</span>
          </div>
        </div>

        {/* Clear Price + Free vs Paid Breakdown */}
        {!paymentReceipt && (
          <div className="mt-4 rounded-2xl border border-indigo-400/20 bg-[#0D1330]/90 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-indigo-400/15 pb-3">
              <div className="text-sm font-semibold text-white">
                Super SOM Pro Price &amp; Feature Rules
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                <span className="font-semibold text-indigo-200">
                  Monthly: {pricing.monthlyLabel}
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-violet-200">
                  Yearly: {pricing.yearlyLabel}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/25 px-3 py-2.5">
                <div className="text-[11px] text-slate-300">5s Video</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">FREE</div>
              </div>
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/25 px-3 py-2.5">
                <div className="text-[11px] text-slate-300">30s Music</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">FREE</div>
              </div>
              <div className="rounded-xl border border-violet-400/25 bg-violet-950/25 px-3 py-2.5">
                <div className="text-[11px] text-slate-300">Long Video (&gt;5s)</div>
                <div className="mt-0.5 text-sm font-bold text-violet-200">Paid (Pro)</div>
              </div>
              <div className="rounded-xl border border-violet-400/25 bg-violet-950/25 px-3 py-2.5">
                <div className="text-[11px] text-slate-300">Long Music (&gt;30s)</div>
                <div className="mt-0.5 text-sm font-bold text-violet-200">Paid (Pro)</div>
              </div>
            </div>
          </div>
        )}

        {/* Billing cycle picker */}
        {currentPlan !== 'pro' && !paymentReceipt && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Select billing cycle for <strong className="text-white">Talha&apos;s JazzCash</strong>
            </div>
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-400/20 bg-[#080C22] p-1"
              role="group"
              aria-label="Billing cycle"
            >
              <button
                type="button"
                onClick={() => setSelectedCycle('monthly')}
                className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors ${
                  selectedCycle === 'monthly'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Monthly · {pricing.monthlyShort}
              </button>
              <button
                type="button"
                onClick={() => setSelectedCycle('yearly')}
                className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors ${
                  selectedCycle === 'yearly'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Yearly · {pricing.yearlyShort} (Best Value)
              </button>
            </div>
          </div>
        )}

        {/* PAYMENT FAILED ALERT */}
        {paymentFailedMsg && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-rose-500/45 bg-rose-950/55 p-4 text-rose-100 shadow-lg shadow-rose-950/40"
          >
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-rose-200">
                  Payment Notice — Action Required
                </div>
                <p className="text-xs leading-relaxed text-rose-200/90">
                  {paymentFailedMsg}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SCREENSHOT SENT TO ADMIN INBOX CONFIRMATION */}
        {pendingNotice && (
          <div className="mt-5 rounded-2xl border border-amber-400/40 bg-amber-950/40 p-4 text-amber-100">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-amber-200">
                  Screenshot Sent to Admin Talha — Waiting for Approval
                </div>
                <p className="text-xs text-amber-100/90">
                  Your screenshot was successfully sent to Admin Talha. As soon as Talha taps <strong>Approve</strong> in the Admin Panel, Super SOM Pro will activate instantly!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* LATEST USER ORDER STATUS */}
        {!paymentReceipt && currentPlan !== 'pro' && latestOrder && !pendingNotice && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
              latestOrder.status === 'failed'
                ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                : latestOrder.status === 'pending'
                  ? 'border-amber-400/35 bg-amber-950/30 text-amber-200'
                  : 'border-emerald-400/35 bg-emerald-950/30 text-emerald-200'
            }`}
          >
            {latestOrder.status === 'failed' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            )}
            <div>
              <span className="font-bold">
                {latestOrder.status === 'failed'
                  ? 'Payment Rejected'
                  : latestOrder.status === 'pending'
                    ? 'Pending Approval from Admin Talha'
                    : 'Payment Approved'}
              </span>{' '}
              · {latestOrder.methodLabel} ({latestOrder.amountLabel})
              {latestOrder.hasScreenshot && ' · Screenshot Sent to Talha'}
              {latestOrder.status === 'failed' && latestOrder.failureReason && (
                <div className="mt-0.5 text-rose-200/90">{latestOrder.failureReason}</div>
              )}
            </div>
          </div>
        )}

        {/* PAYMENT SUCCESS RECEIPT */}
        {paymentReceipt && (
          <div className="mt-6 space-y-5 rounded-2xl border border-emerald-400/30 bg-gradient-to-b from-[#0B251B] to-[#0A1629] p-6 text-center">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 ring-8 ring-emerald-500/10">
              <CheckCircle2 className="h-10 w-10" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                Approved by Admin Talha
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-white">
                Welcome to Super SOM Pro!
              </h3>
              <p className="mt-1 text-sm text-slate-300">
                Payment verified and approved. All Pro features are now unlocked.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 px-8 text-sm font-bold text-white shadow-lg shadow-emerald-950/60 hover:opacity-95"
            >
              <Sparkles className="h-4 w-4" />
              <span>Start Using Super SOM Pro Now</span>
            </button>
          </div>
        )}

        {/* ACTIVE PLAN MANAGEMENT */}
        {!paymentReceipt && currentPlan === 'pro' && (
          <div className="mt-6 space-y-4 rounded-2xl border border-indigo-400/20 bg-[#0F1536]/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>
                    Active {activeBillingCycle === 'yearly' ? 'Yearly' : 'Monthly'} Super SOM Pro Plan
                  </span>
                </div>
                <div className="mt-1 space-y-1 text-xs text-slate-300">
                  <div>
                    {activePlanPricing.fullPriceLabel} · Renews {formattedRenewDate}
                  </div>
                  <div>
                    Receiver: <strong className="text-amber-300">Talha (JazzCash)</strong>
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                Approved Pro Active
              </span>
            </div>

            {!confirmCancel ? (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="inline-flex h-10 items-center rounded-xl border border-indigo-400/25 px-4 text-xs font-medium text-slate-300 transition-colors hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
              >
                Cancel subscription
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-xs text-slate-300">
                  Switch back to Free?
                </span>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isProcessing}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {isProcessing ? 'Cancelling...' : 'Confirm cancellation'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-medium text-slate-300 hover:bg-indigo-500/15"
                >
                  Keep Pro
                </button>
              </div>
            )}
          </div>
        )}

        {/* 1 BIG PAY BUTTON (Super easy, 10 seconds, amount pre-filled, receiver Talha) */}
        {!paymentReceipt && currentPlan !== 'pro' && step === 'pay' && (
          <form
            onSubmit={handleHiddenPayLaunch}
            className="mt-6 space-y-5 rounded-3xl border border-amber-400/40 bg-gradient-to-br from-[#121A3B] to-[#1E1742] p-6 shadow-xl sm:p-8"
          >
            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-4 py-1 text-xs font-bold text-amber-300">
                Receiver: Talha (JazzCash) · 10 Seconds Easy Pay
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                Pay {selectedPricing.fullPriceLabel}
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-slate-300 leading-relaxed">
                Tap the big Pay button below. JazzCash opens automatically with amount and receiver name <strong className="text-white">Talha</strong> already filled. Enter only your own PIN!
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/30 px-5 py-4 text-xs text-emerald-200">
              <div className="flex items-center gap-2.5">
                <Lock className="h-5 w-5 shrink-0 text-emerald-400" />
                <span>
                  Admin number is <strong>100% hidden &amp; secure</strong>. You see only receiver name <strong>Talha</strong>. No typing needed!
                </span>
              </div>
              <span className="shrink-0 font-mono text-base font-bold text-white">
                {selectedPricing.fullPriceLabel}
              </span>
            </div>

            {/* 1 BIG PAY BUTTON */}
            <button
              type="submit"
              disabled={isProcessing}
              className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-600 to-indigo-600 px-8 text-base font-extrabold text-white shadow-2xl shadow-emerald-950/80 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-75"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                  <span className="text-lg">Opening JazzCash for Talha...</span>
                </>
              ) : (
                <>
                  <ExternalLink className="h-6 w-6 text-emerald-200" />
                  <span className="text-lg tracking-wide">
                    PAY {selectedPricing.fullPriceLabel} · TALHA (JAZZCASH)
                  </span>
                </>
              )}
            </button>

            {/* 1 BUTTON UPLOAD SCREENSHOT */}
            <div className="border-t border-indigo-400/20 pt-4 text-center">
              <p className="mb-2 text-xs text-slate-300">
                Already paid in JazzCash? Send your screenshot to Admin Talha to activate Pro instantly:
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaymentFailedMsg(null);
                  setStep('screenshot');
                }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-indigo-400/40 bg-indigo-600/30 px-6 text-sm font-bold text-white transition-colors hover:bg-indigo-600/50"
              >
                <Upload className="h-4 w-4 text-indigo-300" />
                <span>Upload Screenshot to Admin Talha</span>
              </button>
            </div>
          </form>
        )}

        {/* UPLOAD SCREENSHOT TO ADMIN TALHA */}
        {!paymentReceipt && currentPlan !== 'pro' && step === 'screenshot' && (
          <div className="mt-6 space-y-5 rounded-3xl border border-indigo-400/25 bg-[#0E1433]/95 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-400/15 pb-4">
              <div>
                <div className="flex items-center gap-2 text-base font-bold text-white">
                  <ImagePlus className="h-5 w-5 text-emerald-400" />
                  <span>Upload Screenshot for Admin Talha</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  Receiver: <strong className="text-amber-300">Talha (JazzCash)</strong> · Amount:{' '}
                  <strong className="text-white">{selectedPricing.fullPriceLabel}</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPaymentFailedMsg(null);
                  setStep('pay');
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs font-semibold text-slate-200 hover:border-indigo-400/50 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Pay Button</span>
              </button>
            </div>

            {/* Screenshot Dropzone */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-200">
                Select JazzCash Payment Screenshot (JPG, PNG, WEBP)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSelectScreenshotFile}
                className="hidden"
              />

              {screenshotPreviewUrl ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border border-emerald-400/35 bg-[#080C22] p-4 sm:flex-row sm:items-center">
                  <img
                    src={screenshotPreviewUrl}
                    alt="Selected payment screenshot"
                    className="h-36 w-full rounded-xl border border-indigo-400/25 object-contain sm:w-44"
                  />
                  <div className="flex-1 space-y-2 text-xs">
                    <div className="font-semibold text-emerald-300">
                      Screenshot ready ({screenshotFile?.name})
                    </div>
                    <p className="text-slate-400">
                      This screenshot goes strictly to Admin Talha. No other user can see it.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-3 font-semibold text-indigo-200 hover:bg-indigo-500/25"
                    >
                      <span>Choose Different Image</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-400/40 bg-[#080C22]/80 px-4 py-8 text-center transition-colors hover:border-emerald-400 hover:bg-[#0B1230]"
                >
                  <Upload className="h-8 w-8 text-emerald-400" />
                  <div className="text-sm font-bold text-white">
                    Tap Here to Upload Screenshot
                  </div>
                  <div className="text-xs text-slate-400">
                    Upload your JazzCash transfer receipt screenshot
                  </div>
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="supersom-buyer-note"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Sender Name / Phone (Optional note for Talha)
              </label>
              <input
                id="supersom-buyer-note"
                type="text"
                value={buyerNoteInput}
                onChange={(e) => setBuyerNoteInput(e.target.value)}
                placeholder="e.g. Ali Khan / 03001234567"
                maxLength={240}
                className="h-10 w-full rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400/60 focus:outline-none"
              />
            </div>

            {/* 1 BUTTON UPLOAD SCREENSHOT */}
            <button
              type="button"
              onClick={handleSendProofToAdminInbox}
              disabled={isSubmittingOrder}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 px-6 text-sm font-extrabold text-white shadow-xl shadow-emerald-950/70 transition-all hover:opacity-95 disabled:opacity-65"
            >
              {isSubmittingOrder ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Sending Screenshot to Admin Talha...</span>
                </>
              ) : (
                <>
                  <Upload className="h-5 w-5" />
                  <span>UPLOAD SCREENSHOT TO ADMIN TALHA</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
