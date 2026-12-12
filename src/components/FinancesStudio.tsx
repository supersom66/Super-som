import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  Globe,
  Inbox,
  Loader2,
  Lock,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  getPaymentMethodsForCountry,
  type CountryPaymentMethod,
} from '../lib/countryPayments';
import type { RegionalPricing } from '../lib/pricing';
import type {
  BillingCycle,
  PaymentMethodType,
  PaymentOrder,
  PlanTier,
} from '../types/chat';

interface FinancesStudioProps {
  plan: PlanTier;
  billingCycle: BillingCycle;
  countryCode: string;
  pricing: RegionalPricing;
  dailyMessageCount: number;
  dailyImageCount: number;
  dailyCodeCount: number;
  subscriptionRenewAt: string;
  cardLast4: string;
  paymentMethod?: PaymentMethodType;
  paymentMethodLabel?: string;
  paymentReference?: string;
  paymentOrders: PaymentOrder[];
  isOwnerAdmin: boolean;
  adminOrders: PaymentOrder[];
  onAdminConfirmOrder: (order: PaymentOrder) => Promise<void>;
  onAdminRejectOrder: (order: PaymentOrder, reason?: string) => Promise<void>;
  onOpenAdminInbox: () => void;
  onOpenSubscription: () => void;
}

function renderMethodIcon(inputType: CountryPaymentMethod['inputType']) {
  switch (inputType) {
    case 'wallet_phone':
      return <Smartphone className="mx-auto mb-2 h-6 w-6 text-amber-400" />;
    case 'handle_id':
      return <Wallet className="mx-auto mb-2 h-6 w-6 text-emerald-400" />;
    case 'bank_transfer':
      return <Building2 className="mx-auto mb-2 h-6 w-6 text-sky-400" />;
    case 'express_wallet':
      return <Sparkles className="mx-auto mb-2 h-6 w-6 text-violet-400" />;
    case 'card':
    default:
      return <CreditCard className="mx-auto mb-2 h-6 w-6 text-indigo-400" />;
  }
}

export function FinancesStudio({
  plan,
  billingCycle,
  countryCode,
  pricing,
  dailyMessageCount,
  dailyImageCount,
  dailyCodeCount,
  subscriptionRenewAt,
  cardLast4,
  paymentMethod,
  paymentMethodLabel,
  paymentReference,
  paymentOrders,
  isOwnerAdmin,
  adminOrders,
  onAdminConfirmOrder,
  onAdminRejectOrder,
  onOpenAdminInbox,
  onOpenSubscription,
}: FinancesStudioProps) {
  const localMethods = getPaymentMethodsForCountry(countryCode);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  const handleConfirm = async (order: PaymentOrder) => {
    if (busyOrderId) return;
    setAdminError(null);
    setBusyOrderId(order.orderId);
    try {
      await onAdminConfirmOrder(order);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to confirm payment order.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReject = async (order: PaymentOrder) => {
    if (busyOrderId) return;
    setAdminError(null);
    setBusyOrderId(order.orderId);
    try {
      await onAdminRejectOrder(order);
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to reject payment order.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <DollarSign className="h-4 w-4" />
            <span>Super SOM Smart Global Payments &amp; Billing</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Finances &amp; {pricing.countryName} Payment Methods
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Pro unlocks ONLY after real payment is verified received. Unconfirmed or failed payments never activate Pro.
          </p>
        </div>

        {/* Current status card */}
        <div className="rounded-3xl border border-indigo-400/25 bg-gradient-to-br from-[#0E1538] to-[#16123D] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {plan === 'pro' ? 'Super SOM Pro Plan (Verified)' : 'Super SOM Free Plan'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                {plan === 'pro'
                  ? 'Unlimited Intelligent Access Unlocked'
                  : 'Standard Free Tier'}
              </h2>
              <div className="mt-1 space-y-0.5 text-xs text-slate-300">
                {plan === 'pro' ? (
                  <>
                    <div>
                      Active {billingCycle === 'yearly' ? 'Yearly' : 'Monthly'}{' '}
                      membership
                    </div>
                    {(paymentMethodLabel || paymentMethod) && (
                      <div className="text-indigo-200">
                        Paid via:{' '}
                        <strong className="text-white">
                          {paymentMethodLabel || paymentMethod}
                        </strong>
                        {cardLast4 && ` (••••${cardLast4})`}
                        {paymentReference && ` · TXN: ${paymentReference}`}
                      </div>
                    )}
                    {subscriptionRenewAt && (
                      <div className="text-slate-400">
                        Renews on:{' '}
                        {new Date(subscriptionRenewAt).toLocaleDateString()}
                      </div>
                    )}
                  </>
                ) : (
                  <p>
                    Super SOM Chat, Pro HD Images, 5s Short Videos &amp; 30s Short Music are 100% FREE. Pro unlocks Long Videos (10s–30s), Long Music (60s–120s), and unlimited coding after real payment verification.
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSubscription}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-xs font-bold text-white shadow-lg shadow-indigo-950/60 hover:opacity-95"
            >
              <CreditCard className="h-4 w-4" />
              <span>
                {plan === 'pro'
                  ? 'Manage Payment'
                  : `Pay & Upgrade (${pricing.monthlyShort})`}
              </span>
            </button>
          </div>
        </div>

        {/* Owner JazzCash Settlement Verification Panel (Strictly visible only to signed-in verified owner) */}
        {isOwnerAdmin && (
          <div className="space-y-4 rounded-3xl border border-amber-400/35 bg-[#121638] p-6">
            <div className="flex flex-col gap-2 border-b border-amber-400/20 pb-4">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                <span>Admin Talha Payment Panel · JazzCash: <strong className="font-mono text-emerald-300">+92 3713413380</strong> (Pakistan)</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-300">
                  Approve screenshots after confirming money is received in Talha&apos;s JazzCash.
                </span>
                <button
                  type="button"
                  onClick={onOpenAdminInbox}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/25 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
                >
                  <Inbox className="h-4 w-4" />
                  <span>Open Admin Inbox &amp; Screenshots</span>
                </button>
              </div>
            </div>

            {adminError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                {adminError}
              </div>
            )}

            {adminOrders.length === 0 ? (
              <p className="text-xs text-slate-400">
                No payment verification orders submitted yet.
              </p>
            ) : (
              <div className="space-y-3">
                {adminOrders.map((order) => {
                  const isBusy = busyOrderId === order.orderId;
                  return (
                    <div
                      key={order.orderId}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-400/20 bg-[#080C22] p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">
                            {order.userName || order.userEmail || order.ownerId}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.status === 'verified'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : order.status === 'failed'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {order.status === 'failed'
                              ? 'Payment Failed'
                              : order.status}
                          </span>
                        </div>
                        <div className="text-slate-300">
                          {order.methodLabel} ({order.countryCode}) ·{' '}
                          <strong className="text-indigo-200">
                            {order.amountLabel}
                          </strong>{' '}
                          · Ref:{' '}
                          <span className="font-mono text-emerald-300">
                            {order.transactionRef}
                          </span>
                          {order.hasScreenshot && (
                            <span className="ml-2 rounded bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                              Screenshot Attached
                            </span>
                          )}
                        </div>
                        {order.userEmail && (
                          <div className="text-[11px] text-slate-400">
                            {order.userEmail}
                          </div>
                        )}
                      </div>

                      {order.status === 'pending' && (
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={Boolean(busyOrderId)}
                            onClick={() => handleConfirm(order)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>Money Received · Activate Pro</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyOrderId)}
                            onClick={() => handleReject(order)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 text-xs font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject · Payment Failed</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* User's Payment Verification History */}
        {paymentOrders.length > 0 && (
          <div className="space-y-3 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-6">
            <div className="text-sm font-semibold text-white">
              Your Payment Verification History
            </div>
            <div className="space-y-2.5">
              {paymentOrders.map((order) => (
                <div
                  key={order.orderId}
                  className={`flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-xs sm:flex-row sm:items-center ${
                    order.status === 'failed'
                      ? 'border-rose-500/35 bg-rose-950/30 text-rose-100'
                      : order.status === 'verified'
                        ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-100'
                        : 'border-amber-400/30 bg-amber-950/25 text-amber-100'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-bold">
                      {order.status === 'failed' ? (
                        <XCircle className="h-4 w-4 text-rose-400" />
                      ) : order.status === 'verified' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Clock className="h-4 w-4 text-amber-300" />
                      )}
                      <span>
                        {order.status === 'failed'
                          ? 'Payment Failed'
                          : order.status === 'verified'
                            ? 'Payment Confirmed'
                            : 'Pending Owner Verification'}
                      </span>
                      <span className="font-mono font-normal text-slate-300">
                        · {order.transactionRef}
                      </span>
                      {order.hasScreenshot && (
                        <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                          Screenshot Sent
                        </span>
                      )}
                    </div>
                    {order.status === 'failed' && order.failureReason && (
                      <div className="mt-1 text-rose-200/90">
                        {order.failureReason}
                      </div>
                    )}
                  </div>
                  <div className="font-mono text-xs font-semibold text-white">
                    {order.methodLabel} · {order.amountLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Country-Specific Payment Options */}
        <div className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Globe className="h-4 w-4 text-indigo-400" />
              <span>Supported Local Methods in {pricing.countryName}</span>
            </div>
            <span className="flex items-center gap-1 text-xs text-emerald-300">
              <Lock className="h-3 w-3" />
              <span>Real verified gateway checkout</span>
            </span>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 pt-1 ${
              localMethods.length >= 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
            }`}
          >
            {localMethods.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={onOpenSubscription}
                className="rounded-2xl border border-indigo-400/20 bg-[#070B1E]/90 p-4 text-center transition-colors hover:border-emerald-400/50 hover:bg-[#0D1433]"
              >
                {renderMethodIcon(m.inputType)}
                <div className="text-xs font-bold text-white">{m.name}</div>
                <div className="mt-1 text-[11px] text-emerald-300">{m.badge}</div>
                <div className="mt-1 text-[10px] text-slate-400">
                  Verified Pay
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Regional pricing & guarantee */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-indigo-400/15 bg-[#0D132E]/90 p-5">
            <div className="text-xs font-medium text-slate-400">
              Fair Regional Pricing
            </div>
            <div className="mt-1 font-display text-xl font-bold text-white">
              {pricing.countryName} ({pricing.currency})
            </div>
            <div className="mt-2 text-xs text-slate-300">
              Only{' '}
              <span className="font-semibold text-indigo-300">
                {pricing.monthlyLabel}
              </span>{' '}
              or{' '}
              <span className="font-semibold text-indigo-300">
                {pricing.yearlyLabel}
              </span>
              .
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-400/15 bg-[#0D132E]/90 p-5">
            <div className="text-xs font-medium text-slate-400">
              Real Verification Guarantee
            </div>
            <div className="mt-1 flex items-center gap-2 font-display text-xl font-bold text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <span>Zero Fake Activation</span>
            </div>
            <div className="mt-2 text-xs text-slate-300">
              Pro activates only after real payment confirmation. Settlement destinations stay encrypted inside backend configuration.
            </div>
          </div>
        </div>

        {/* Daily Usage Meters */}
        <div className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Zap className="h-4 w-4 text-indigo-300" />
            <span>Today&apos;s Resource Usage</span>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <div className="rounded-xl border border-indigo-400/10 bg-[#070B1E] p-4 text-center">
              <div className="text-xs text-slate-400">Chat Queries</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {dailyMessageCount}{' '}
                <span className="text-xs font-normal text-emerald-400">
                  (100% Free &amp; Unlimited)
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-400/10 bg-[#070B1E] p-4 text-center">
              <div className="text-xs text-slate-400">Images Generated</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {dailyImageCount}{' '}
                <span className="text-xs font-normal text-emerald-400">
                  (100% Free &amp; Unlimited)
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-400/10 bg-[#070B1E] p-4 text-center">
              <div className="text-xs text-slate-400">Code Tasks</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {dailyCodeCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {plan === 'pro' ? '(Unlimited)' : '/ 5'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
