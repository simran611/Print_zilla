import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  adminService,
  type AdminCouponItem,
  type AdminQuestionItem,
  type AdminReturnRequestItem,
} from '../../services/adminService';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
  initialSubTab?: 'coupons' | 'qa' | 'returns';
  lockSubTab?: boolean;
}

function generateSecureDiscountCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `PRNT-${suffix}`;
}

export const MarketplaceOpsPanel: React.FC<Props> = ({
  onToast,
  initialSubTab = 'coupons',
  lockSubTab = false,
}) => {
  const [subTab, setSubTab] = useState<'coupons' | 'qa' | 'returns'>(initialSubTab);
  const [coupons, setCoupons] = useState<AdminCouponItem[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionItem[]>([]);
  const [returns, setReturns] = useState<AdminReturnRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderInr, setMinOrderInr] = useState('499');
  const [maxDiscountInr, setMaxDiscountInr] = useState('250');
  const [maxUses, setMaxUses] = useState('');
  const [expiresAtDate, setExpiresAtDate] = useState('');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [standardDeliveryFeeInr, setStandardDeliveryFeeInr] = useState('79');
  const [freeShippingThresholdInr, setFreeShippingThresholdInr] = useState('999');
  const [savingDelivery, setSavingDelivery] = useState(false);

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [returnNoteDrafts, setReturnNoteDrafts] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cList, qList, rList, settingsRes] = await Promise.all([
        adminService.listCoupons(),
        adminService.listQuestions(),
        adminService.listReturnRequests(),
        adminService.getSettings().catch(() => null),
      ]);
      setCoupons(cList);
      setQuestions(qList);
      setReturns(rList);
      if (settingsRes?.settings) {
        setStandardDeliveryFeeInr(String(settingsRes.settings.standardDeliveryFeeInr));
        setFreeShippingThresholdInr(String(settingsRes.settings.freeShippingThresholdInr));
      }
    } catch (err) {
      onToast({
        title: 'Unable to load marketplace ops data',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMaxUses = maxUses.trim() ? Number.parseInt(maxUses, 10) : null;
    const parsedExpiry = expiresAtDate.trim()
      ? new Date(`${expiresAtDate}T23:59:59.000Z`).toISOString()
      : null;
    try {
      await adminService.createCoupon({
        code: code.trim().toUpperCase(),
        title: title.trim() || `${discountValue}${discountType === 'PERCENT' ? '%' : ' INR'} Private Discount`,
        discountType,
        discountValue: Number.parseInt(discountValue, 10) || 10,
        minOrderInr: Number.parseInt(minOrderInr, 10) || 0,
        maxDiscountInr:
          discountType === 'PERCENT' && maxDiscountInr.trim()
            ? Number.parseInt(maxDiscountInr, 10)
            : null,
        maxUses: parsedMaxUses && parsedMaxUses > 0 ? parsedMaxUses : null,
        expiresAt: parsedExpiry,
        firstOrderOnly,
      });
      setCode('');
      setTitle('');
      setMaxUses('');
      setExpiresAtDate('');
      onToast({ title: 'Secure discount code created', variant: 'gold' });
      await loadAll();
    } catch (err) {
      onToast({
        title: 'Failed to create discount code',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    }
  };

  const handleCopyCode = async (couponCode: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopiedCode(couponCode);
      setTimeout(() => setCopiedCode(null), 1800);
      onToast({ title: `Copied ${couponCode}`, variant: 'gold' });
    } catch {
      onToast({ title: 'Discount Code', description: couponCode });
    }
  };

  const handleSaveDeliveryCharges = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedFee = Math.max(
      0,
      Math.min(20000, Number.parseInt(standardDeliveryFeeInr, 10) || 0)
    );
    const parsedThreshold = Math.max(
      0,
      Math.min(100000, Number.parseInt(freeShippingThresholdInr, 10) || 0)
    );
    setSavingDelivery(true);
    try {
      const updated = await adminService.updateSettings({
        standardDeliveryFeeInr: parsedFee,
        freeShippingThresholdInr: parsedThreshold,
      });
      setStandardDeliveryFeeInr(String(updated.standardDeliveryFeeInr));
      setFreeShippingThresholdInr(String(updated.freeShippingThresholdInr));
      onToast({
        title: 'Checkout delivery charges saved',
        description:
          updated.standardDeliveryFeeInr === 0
            ? 'Delivery is FREE on all checkout orders.'
            : updated.freeShippingThresholdInr > 0
              ? `₹${updated.standardDeliveryFeeInr} added at checkout below ₹${updated.freeShippingThresholdInr}.`
              : `₹${updated.standardDeliveryFeeInr} added on every checkout order.`,
        variant: 'gold',
      });
    } catch (err) {
      onToast({
        title: 'Failed to update delivery charges',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setSavingDelivery(false);
    }
  };

  const previewDeliveryFee = Math.max(0, Number.parseInt(standardDeliveryFeeInr, 10) || 0);
  const previewFreeThreshold = Math.max(0, Number.parseInt(freeShippingThresholdInr, 10) || 0);

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111]">
            {lockSubTab && subTab === 'coupons'
              ? 'Private Discount Code Generator'
              : 'Promo Coupons, Customer Q&A & Returns'}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {lockSubTab && subTab === 'coupons'
              ? 'Generate unguessable checkout discount codes with usage caps & expiry. Protected server-side.'
              : 'Manage discount codes, answer product questions, and approve replacements or refunds.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {!lockSubTab && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'coupons' as const, label: `Promo Coupons (${coupons.length})`, icon: Tag },
            {
              id: 'qa' as const,
              label: `Product Q&A (${questions.filter((q) => !q.answer).length} unanswered)`,
              icon: MessageSquare,
            },
            {
              id: 'returns' as const,
              label: `Returns & Replacements (${returns.filter((r) => r.status === 'REQUESTED').length} pending)`,
              icon: RotateCcw,
            },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === id
                  ? 'bg-[#111111] text-[#EAD28B]'
                  : 'bg-white border border-[#E6E2D8] text-zinc-700 hover:border-[#C69A3B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      )}

      {subTab === 'coupons' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex items-center gap-2.5 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Protected from external attackers:</strong> Discount codes are stored server-side only, never bundled into public website JavaScript or public APIs, and rate-limited (10 guesses / 10 min) with generic error messages during checkout.
            </span>
          </div>

          <form
            onSubmit={handleSaveDeliveryCharges}
            className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#9E7722]" />
                  Checkout Delivery Charges
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Edit delivery charges manually — synced live to Cart, Checkout &amp; Razorpay totals.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#FAF3DE] border border-[#DFC067] text-[#8E6919] font-bold text-[11px]">
                {previewDeliveryFee === 0
                  ? 'FREE delivery on all orders'
                  : previewFreeThreshold === 0
                    ? `₹${previewDeliveryFee} added on every order`
                    : `₹${previewDeliveryFee} below ₹${previewFreeThreshold} • FREE above`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block font-semibold text-zinc-600 mb-1">
                  Delivery Charge (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20000}
                  value={standardDeliveryFeeInr}
                  onChange={(e) => setStandardDeliveryFeeInr(e.target.value)}
                  placeholder="e.g. 79"
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-600 mb-1">
                  Free Delivery Above (₹) <span className="font-normal text-zinc-400">(0 = always charge)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={freeShippingThresholdInr}
                  onChange={(e) => setFreeShippingThresholdInr(e.target.value)}
                  placeholder="0 to always add fee"
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8]"
                />
              </div>
              <div>
                <button
                  type="submit"
                  disabled={savingDelivery}
                  className="w-full sm:w-auto px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-zinc-900 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingDelivery ? 'Saving...' : 'Save Delivery Charges'}
                </button>
              </div>
            </div>
          </form>

          <form
            onSubmit={handleCreateCoupon}
            className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#9E7722]" />
                Create / Generate Discount Code
              </h2>
              <button
                type="button"
                onClick={() => setCode(generateSecureDiscountCode())}
                className="px-3 h-8 rounded-lg bg-[#FAF3DE] border border-[#DFC067] text-[#8E6919] font-extrabold inline-flex items-center gap-1.5 hover:bg-[#f4e9c4] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Secure Random Code
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. PRNT-8X4M)"
                className="h-9 px-3 rounded-lg border border-[#E6E2D8] font-bold uppercase font-mono"
              />
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Internal label / offer title"
                className="sm:col-span-2 h-9 px-3 rounded-lg border border-[#E6E2D8]"
              />
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT')}
                className="h-9 px-2.5 rounded-lg border border-[#E6E2D8]"
              >
                <option value="PERCENT">% Off</option>
                <option value="FLAT">Flat ₹ Off</option>
              </select>
              <input
                type="number"
                min={1}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder="Value"
                className="h-9 px-3 rounded-lg border border-[#E6E2D8]"
              />
              <input
                type="number"
                min={0}
                value={minOrderInr}
                onChange={(e) => setMinOrderInr(e.target.value)}
                placeholder="Min Order ₹"
                className="h-9 px-3 rounded-lg border border-[#E6E2D8]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                {discountType === 'PERCENT' && (
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-zinc-600">Max Discount ₹:</span>
                    <input
                      type="number"
                      min={0}
                      value={maxDiscountInr}
                      onChange={(e) => setMaxDiscountInr(e.target.value)}
                      className="w-24 h-8 px-2 rounded-lg border border-[#E6E2D8]"
                    />
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-zinc-600">Max Uses:</span>
                  <input
                    type="number"
                    min={1}
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    placeholder="Unlimited"
                    className="w-24 h-8 px-2 rounded-lg border border-[#E6E2D8]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-zinc-600">Expires:</span>
                  <input
                    type="date"
                    value={expiresAtDate}
                    onChange={(e) => setExpiresAtDate(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-[#E6E2D8]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={firstOrderOnly}
                    onChange={(e) => setFirstOrderOnly(e.target.checked)}
                    className="accent-[#111111]"
                  />
                  First Order Only
                </label>
              </div>
              <button
                type="submit"
                className="px-4 h-9 rounded-lg gold-shimmer-btn font-extrabold cursor-pointer"
              >
                Create Discount Code
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-[#E6E2D8] divide-y divide-[#EFECE4]">
            {coupons.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No discount codes created yet. Generate a random code above to share privately with customers.
              </div>
            ) : (
              coupons.map((c) => (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-[#111111] text-[#EAD28B] font-extrabold font-mono">
                        {c.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(c.code)}
                        className="p-1 rounded border border-[#E6E2D8] text-zinc-600 hover:text-[#111111] cursor-pointer"
                        title="Copy discount code"
                      >
                        {copiedCode === c.code ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="font-bold text-[#111111]">{c.title}</span>
                    </div>
                    <p className="text-zinc-500 mt-1">
                      {c.discountType === 'PERCENT' ? `${c.discountValue}% off` : `₹${c.discountValue} flat off`}
                      {c.maxDiscountInr ? ` (up to ₹${c.maxDiscountInr})` : ''} • Min ₹{c.minOrderInr} • Used{' '}
                      <strong>{c.usedCount}</strong>
                      {c.maxUses ? `/${c.maxUses}` : ''} time(s)
                      {c.expiresAt ? ` • Expires ${new Date(c.expiresAt).toLocaleDateString('en-IN')}` : ''}
                      {c.firstOrderOnly ? ' • First Order Only' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void adminService.updateCoupon(c.id, { isActive: !c.isActive }).then(loadAll)
                      }
                      className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer border ${
                        c.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void adminService.deleteCoupon(c.id).then(loadAll)}
                      className="p-2 rounded-lg border border-[#E6E2D8] text-zinc-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'qa' && (
        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-8 text-center text-xs text-zinc-500">
              No customer questions submitted yet.
            </div>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#9E7722]">{q.productName}</p>
                    <p className="text-sm font-bold text-[#111111] mt-0.5">Q: {q.question}</p>
                    <p className="text-zinc-500">Asked by {q.askerName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void adminService.deleteQuestion(q.id).then(loadAll)}
                    className="p-1.5 rounded-lg border border-[#E6E2D8] text-zinc-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={answerDrafts[q.id] ?? q.answer ?? ''}
                    onChange={(e) =>
                      setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Write studio answer to notify customer & publish..."
                    className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const ans = (answerDrafts[q.id] ?? q.answer ?? '').trim();
                      if (!ans) return;
                      await adminService.answerQuestion(q.id, ans);
                      onToast({ title: 'Answer published & customer notified', variant: 'gold' });
                      await loadAll();
                    }}
                    className="px-4 h-9 rounded-lg bg-[#111111] text-[#EAD28B] font-bold cursor-pointer"
                  >
                    {q.answer ? 'Update Answer' : 'Reply & Publish'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'returns' && (
        <div className="space-y-3">
          {returns.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E6E2D8] p-8 text-center text-xs text-zinc-500">
              No return or replacement requests yet.
            </div>
          ) : (
            returns.map((r) => (
              <div key={r.id} className="bg-white rounded-xl border border-[#E6E2D8] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#111111]">{r.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FAF3DE] border border-[#DFC067] text-[#8E6919] font-bold text-[10px]">
                        {r.type} • {r.status}
                      </span>
                    </div>
                    <p className="text-zinc-700 font-semibold mt-1">
                      {r.customerName} ({r.customerPhone || 'N/A'}) — Reason: {r.reason}
                    </p>
                    {r.note && <p className="text-zinc-500 mt-0.5">{r.note}</p>}
                  </div>
                  {r.photoUrl && (
                    <a
                      href={r.photoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block w-16 h-16 rounded-lg overflow-hidden border border-[#E6E2D8]"
                    >
                      <img src={r.photoUrl} alt="Return proof" className="w-full h-full object-cover" />
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={returnNoteDrafts[r.id] ?? r.adminNote ?? ''}
                    onChange={(e) =>
                      setReturnNoteDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder="Admin resolution note (shared with customer)..."
                    className="flex-1 min-w-[200px] h-8 px-3 rounded-lg border border-[#E6E2D8]"
                  />
                  {(['APPROVED', 'COMPLETED', 'REJECTED'] as const).map((nextSt) => (
                    <button
                      key={nextSt}
                      type="button"
                      onClick={async () => {
                        await adminService.updateReturnRequest(r.id, {
                          status: nextSt,
                          adminNote: returnNoteDrafts[r.id]?.trim() || undefined,
                        });
                        onToast({ title: `Request marked ${nextSt}`, variant: 'gold' });
                        await loadAll();
                      }}
                      className={`px-3 h-8 rounded-lg font-bold cursor-pointer border ${
                        nextSt === 'REJECTED'
                          ? 'border-red-200 text-red-600 hover:bg-red-50'
                          : 'border-[#E6E2D8] bg-[#FAF9F6] text-[#111111] hover:border-[#C69A3B]'
                      }`}
                    >
                      {nextSt}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
