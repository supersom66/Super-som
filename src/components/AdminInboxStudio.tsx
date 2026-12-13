import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Image as ImageIcon,
  Inbox,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import type { PaymentOrder, PaymentOrderStatus } from '../types/chat';

interface AdminInboxStudioProps {
  isOwnerAdmin: boolean;
  adminOrders: PaymentOrder[];
  supportUnreadCount?: number;
  onRefreshOrders: () => Promise<void>;
  onAdminConfirmOrder: (order: PaymentOrder) => Promise<void>;
  onAdminRejectOrder: (order: PaymentOrder, reason?: string) => Promise<void>;
  onOpenSupportChat?: (order?: PaymentOrder) => void;
}

interface AuthenticatedProofImageProps {
  proofId: string;
  alt: string;
  onExpand: (url: string) => void;
}

function AuthenticatedProofImage({
  proofId,
  alt,
  onExpand,
}: AuthenticatedProofImageProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;

    const loadImage = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Sign in required');
        const idToken = await user.getIdToken();
        const res = await fetch(
          `/api/payments/screenshot/${encodeURIComponent(proofId)}`,
          {
            headers: { Authorization: `Bearer ${idToken}` },
          }
        );
        if (!res.ok) {
          throw new Error(`Could not load screenshot (${res.status})`);
        }
        const blob = await res.blob();
        if (!active) return;
        currentUrl = URL.createObjectURL(blob);
        setBlobUrl(currentUrl);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load screenshot.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadImage();

    return () => {
      active = false;
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [proofId]);

  if (loading) {
    return (
      <div className="flex h-32 w-full items-center justify-center rounded-xl border border-indigo-400/20 bg-[#050816] text-xs text-slate-400 sm:w-44">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
        <span>Loading proof...</span>
      </div>
    );
  }

  if (errorMsg || !blobUrl) {
    return (
      <div className="flex h-32 w-full flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-rose-950/25 p-3 text-center text-[11px] text-rose-200 sm:w-44">
        <ImageIcon className="mb-1 h-5 w-5 text-rose-400" />
        <span>{errorMsg || 'Screenshot unavailable'}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onExpand(blobUrl)}
      className="group relative h-32 w-full overflow-hidden rounded-xl border border-indigo-400/30 bg-[#050816] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:w-44"
      title="Click to inspect full payment screenshot"
    >
      <img
        src={blobUrl}
        alt={alt}
        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
      />
      <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white">
          <Eye className="h-3.5 w-3.5" />
          <span>Inspect Proof</span>
        </span>
      </div>
    </button>
  );
}

export function AdminInboxStudio({
  isOwnerAdmin,
  adminOrders,
  supportUnreadCount = 0,
  onRefreshOrders,
  onAdminConfirmOrder,
  onAdminRejectOrder,
  onOpenSupportChat,
}: AdminInboxStudioProps) {
  const [filter, setFilter] = useState<'all' | PaymentOrderStatus>('pending');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedUrl, setExpandedUrl] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let failed = 0;
    for (const o of adminOrders) {
      if (o.status === 'pending') pending += 1;
      else if (o.status === 'verified') verified += 1;
      else if (o.status === 'failed') failed += 1;
    }
    return { all: adminOrders.length, pending, verified, failed };
  }, [adminOrders]);

  const visibleOrders = useMemo(() => {
    if (filter === 'all') return adminOrders;
    return adminOrders.filter((o) => o.status === filter);
  }, [adminOrders, filter]);

  if (!isOwnerAdmin) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-3xl border border-rose-500/30 bg-[#0D132E] p-6 text-center">
          <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-rose-400" />
          <h2 className="font-display text-lg font-bold text-white">
            Admin Access Required (Talha)
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Admin Panel is restricted strictly to Admin Talha.
          </p>
        </div>
      </div>
    );
  }

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setActionError(null);
    setIsRefreshing(true);
    try {
      await onRefreshOrders();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to refresh admin panel.'
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleConfirm = async (order: PaymentOrder) => {
    if (busyOrderId) return;
    setActionError(null);
    setBusyOrderId(order.orderId);
    try {
      await onAdminConfirmOrder(order);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to approve payment.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReject = async (order: PaymentOrder) => {
    if (busyOrderId) return;
    setActionError(null);
    setBusyOrderId(order.orderId);
    try {
      const customReason = rejectReasons[order.orderId]?.trim();
      await onAdminRejectOrder(
        order,
        customReason || 'Payment Failed: Money not received in Talha JazzCash.'
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to reject payment.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        {/* Admin Credential Banner */}
        <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-r from-[#1E173D] to-[#121A38] p-6 shadow-xl">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
                Admin Panel (Talha Only)
              </div>
              <h1 className="font-display text-2xl font-bold text-white">
                Admin JazzCash Number: <span className="font-mono text-emerald-300">+92 3713413380</span>
              </h1>
              <p className="text-xs text-slate-300">
                Country: <strong>Pakistan</strong> · Admin Name: <strong>Talha</strong>. This number is hidden from normal users.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenSupportChat && (
                <button
                  type="button"
                  onClick={() => onOpenSupportChat()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#00a884] px-5 text-xs font-bold text-[#111b21] shadow-md transition-colors hover:bg-[#06cf9c]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Support Chat</span>
                  {supportUnreadCount > 0 && (
                    <span className="rounded-full bg-[#111b21] px-2 py-0.5 font-mono text-[10px] font-bold text-[#00a884]">
                      {supportUnreadCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/20 px-5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/30 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                />
                <span>{isRefreshing ? 'Refreshing...' : 'Refresh Inbox'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'pending', label: `Pending Approval (${counts.pending})` },
              { id: 'all', label: `All Submissions (${counts.all})` },
              { id: 'verified', label: `Approved (${counts.verified})` },
              { id: 'failed', label: `Rejected (${counts.failed})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-9 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/25 text-white'
                    : 'border-indigo-400/20 bg-[#0C122D] text-slate-400 hover:border-indigo-400/45 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/45 bg-rose-950/50 px-4 py-3 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* Inbox List */}
        {visibleOrders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-indigo-400/25 bg-[#0B1028]/80 p-10 text-center">
            <Inbox className="mx-auto mb-3 h-10 w-10 text-amber-400/60" />
            <div className="text-sm font-semibold text-white">
              No {filter === 'all' ? '' : filter} payment proofs right now
            </div>
            <p className="mt-1 text-xs text-slate-400">
              When users upload screenshots after paying Talha, they appear right here for approval.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleOrders.map((order) => {
              const isBusy = busyOrderId === order.orderId;
              const submittedAt = new Date(order.createdAt).toLocaleString();
              return (
                <div
                  key={order.orderId}
                  className="rounded-3xl border border-indigo-400/25 bg-[#0C122D]/95 p-5 shadow-lg shadow-black/30"
                >
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                    {/* Screenshot Proof */}
                    {order.hasScreenshot && order.screenshotProofId ? (
                      <div className="shrink-0">
                        <AuthenticatedProofImage
                          proofId={order.screenshotProofId}
                          alt={`Payment screenshot from ${order.userName || order.userEmail || 'buyer'}`}
                          onExpand={(url) => setExpandedUrl(url)}
                        />
                      </div>
                    ) : (
                      <div className="flex h-32 w-full shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-indigo-400/20 bg-[#070B1E] p-3 text-center text-[11px] text-slate-500 sm:w-44">
                        <ImageIcon className="mb-1 h-5 w-5 text-slate-600" />
                        <span>No screenshot attached</span>
                      </div>
                    )}

                    {/* Details + Approve / Reject Actions */}
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-white">
                              {order.userName || order.userEmail || order.ownerId}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                order.status === 'verified'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : order.status === 'failed'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {order.status === 'verified' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : order.status === 'failed' ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              <span>
                                {order.status === 'failed'
                                  ? 'Rejected'
                                  : order.status === 'verified'
                                    ? 'Approved'
                                    : 'Pending Approval'}
                              </span>
                            </span>
                          </div>
                          {order.userEmail && (
                            <div className="mt-0.5 text-xs text-slate-400">
                              {order.userEmail}
                            </div>
                          )}
                        </div>

                        <div className="text-right text-xs">
                          <div className="font-mono text-sm font-bold text-emerald-300">
                            {order.amountLabel}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Receiver: Talha · Pakistan
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-indigo-400/15 bg-[#070B1E] p-3 text-xs sm:grid-cols-3">
                        <div>
                          <span className="text-slate-400">Method: </span>
                          <strong className="text-white">Talha (JazzCash)</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Ref / TID: </span>
                          <span className="font-mono font-semibold text-indigo-300">
                            {order.transactionRef}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Submitted: </span>
                          <span className="text-slate-300">{submittedAt}</span>
                        </div>
                      </div>

                      {order.buyerNote && (
                        <div className="rounded-xl border border-indigo-400/15 bg-[#090E27] px-3 py-2 text-xs text-slate-200">
                          <span className="font-semibold text-amber-300">
                            Buyer Note:{' '}
                          </span>
                          {order.buyerNote}
                        </div>
                      )}

                      {order.status === 'failed' && order.failureReason && (
                        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                          {order.failureReason}
                        </div>
                      )}

                      {order.status === 'pending' && (
                        <div className="space-y-2.5 pt-1">
                          <input
                            type="text"
                            value={rejectReasons[order.orderId] || ''}
                            onChange={(e) =>
                              setRejectReasons((prev) => ({
                                ...prev,
                                [order.orderId]: e.target.value,
                              }))
                            }
                            placeholder="Optional rejection reason..."
                            maxLength={240}
                            className="h-9 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400/50 focus:outline-none"
                          />
                          <div className="flex flex-wrap gap-2.5">
                            {/* APPROVE BUTTON */}
                            <button
                              type="button"
                              disabled={Boolean(busyOrderId)}
                              onClick={() => handleConfirm(order)}
                              className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-md shadow-emerald-950/50 transition-colors hover:bg-emerald-500 disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                              <span>ALLOW PRO (START PRO)</span>
                            </button>

                            {/* REJECT BUTTON */}
                            <button
                              type="button"
                              disabled={Boolean(busyOrderId)}
                              onClick={() => handleReject(order)}
                              className="inline-flex h-11 items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/50 px-5 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-900/60 disabled:opacity-60"
                            >
                              <XCircle className="h-4 w-4" />
                              <span>REJECT</span>
                            </button>
                          </div>
                        </div>
                      )}
                      {onOpenSupportChat && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenSupportChat(order)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#00a884]/40 bg-[#00a884]/15 px-3.5 text-xs font-semibold text-[#25d366] transition-colors hover:bg-[#00a884]/25"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Chat with Buyer on Support</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-screen proof lightbox */}
      {expandedUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setExpandedUrl(null)}
        >
          <button
            type="button"
            onClick={() => setExpandedUrl(null)}
            aria-label="Close screenshot preview"
            className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/80 text-white hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={expandedUrl}
            alt="Full payment screenshot proof"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[92vw] rounded-2xl border border-indigo-400/30 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
