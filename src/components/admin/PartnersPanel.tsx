import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  IndianRupee,
  Link2,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { adminService, type AdminPartnersResponse } from '../../services/adminService';
import { formatINR } from '../../utils/format';

interface Props {
  onToast: (t: { title: string; description?: string; variant?: 'default' | 'gold' | 'error' }) => void;
  onOpenDiscounts?: () => void;
}

export const PartnersPanel: React.FC<Props> = ({ onToast, onOpenDiscounts }) => {
  const [data, setData] = useState<AdminPartnersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [code, setCode] = useState('');
  const [targetPath, setTargetPath] = useState('/shop');
  const [commissionPercent, setCommissionPercent] = useState('10');
  const [customerDiscountPercent, setCustomerDiscountPercent] = useState('5');

  const [saleInputs, setSaleInputs] = useState<Record<string, { orderNumber: string; amount: string }>>({});
  const [payoutInputs, setPayoutInputs] = useState<Record<string, string>>({});

  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getPartners();
      setData(res);
    } catch (err) {
      onToast({
        title: 'Unable to load partner links',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadPartners();
  }, [loadPartners]);

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-partner');
    try {
      await adminService.createPartner({
        partnerName: partnerName.trim(),
        partnerEmail: partnerEmail.trim() || undefined,
        partnerPhone: partnerPhone.trim() || undefined,
        code: code.trim(),
        targetPath: targetPath.trim() || '/shop',
        commissionPercent: Math.min(50, Math.max(0, Number(commissionPercent) || 10)),
        customerDiscountPercent: Math.min(50, Math.max(0, Number(customerDiscountPercent) || 0)),
      });
      setPartnerName('');
      setPartnerEmail('');
      setPartnerPhone('');
      setCode('');
      setTargetPath('/shop');
      setShowCreate(false);
      await loadPartners();
      onToast({ title: 'Partner referral link created', variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Could not create partner link',
        description: err instanceof Error ? err.message : 'Check code uniqueness',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyUrl = async (id: string, path: string, partnerCode: string) => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://printoraofficial.vercel.app';
    const joiner = path.includes('?') ? '&' : '?';
    const fullUrl = `${base}${path}${joiner}ref=${encodeURIComponent(partnerCode)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
      onToast({ title: 'Partner link copied', description: fullUrl, variant: 'gold' });
    } catch {
      onToast({ title: 'Copy URL', description: fullUrl });
    }
  };

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    setBusyKey(`toggle-${id}`);
    try {
      await adminService.updatePartner(id, { isActive: !currentActive });
      await loadPartners();
      onToast({
        title: !currentActive ? 'Partner link activated' : 'Partner link paused',
        variant: 'gold',
      });
    } catch (err) {
      onToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecordConversion = async (id: string) => {
    const entry = saleInputs[id];
    const orderAmountInr = Number.parseInt(entry?.amount ?? '', 10);
    if (!entry?.orderNumber?.trim() || !Number.isFinite(orderAmountInr) || orderAmountInr <= 0) {
      onToast({ title: 'Enter valid Order # and INR amount', variant: 'error' });
      return;
    }
    setBusyKey(`conv-${id}`);
    try {
      await adminService.recordPartnerConversion(id, {
        orderNumber: entry.orderNumber.trim(),
        orderAmountInr,
      });
      setSaleInputs((prev) => ({ ...prev, [id]: { orderNumber: '', amount: '' } }));
      await loadPartners();
      onToast({ title: 'Partner sale & commission credited', variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Failed to record sale',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecordPayout = async (id: string, defaultAmount: number) => {
    const amountInr = Number.parseInt(payoutInputs[id] ?? String(defaultAmount), 10);
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      onToast({ title: 'Enter positive payout INR amount', variant: 'error' });
      return;
    }
    setBusyKey(`payout-${id}`);
    try {
      await adminService.recordPartnerPayout(id, amountInr);
      setPayoutInputs((prev) => ({ ...prev, [id]: '' }));
      await loadPartners();
      onToast({ title: `Payout of ${formatINR(amountInr)} recorded`, variant: 'gold' });
    } catch (err) {
      onToast({
        title: 'Payout failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePartner = async (id: string) => {
    setBusyKey(`del-${id}`);
    try {
      await adminService.deletePartner(id);
      await loadPartners();
      onToast({ title: 'Partner link deleted' });
    } catch (err) {
      onToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Link2 className="w-5 h-5 text-[#9E7722]" />
            Partner Links &amp; Earnings
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Create affiliate/creator referral links (<code className="bg-zinc-100 px-1 rounded">?ref=CODE</code>), track clicks &amp; sales, and settle payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenDiscounts && (
            <button
              type="button"
              onClick={onOpenDiscounts}
              className="px-3.5 h-9 rounded-lg bg-[#FAF3DE] border border-[#DFC067] text-xs font-extrabold text-[#8E6919] inline-flex items-center gap-1.5 hover:bg-[#f4e9c4] cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" />
              Generate Discount Codes
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="px-3.5 h-9 rounded-lg gold-shimmer-btn text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Partner Link
          </button>
          <button
            type="button"
            onClick={() => void loadPartners()}
            className="px-3 h-9 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
          <p className="text-xs text-zinc-500 font-medium">Partner Revenue</p>
          <p className="text-2xl font-extrabold text-[#111111] mt-1">
            {formatINR(data?.summary.totalSalesInr ?? 0)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            {data?.summary.totalConversions ?? 0} attributed orders • {data?.summary.totalClicks ?? 0} clicks
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
          <p className="text-xs text-zinc-500 font-medium">Total Commission Earned</p>
          <p className="text-2xl font-extrabold text-[#111111] mt-1">
            {formatINR(data?.summary.totalCommissionEarnedInr ?? 0)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Across {data?.summary.activePartners ?? 0} active partner links
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
          <p className="text-xs text-zinc-500 font-medium">Settled / Paid Out</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {formatINR(data?.summary.totalPaidOutInr ?? 0)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Transferred to creators &amp; affiliates</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-4 shadow-2xs">
          <p className="text-xs text-zinc-500 font-medium">Pending Payout Due</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">
            {formatINR(data?.summary.pendingPayoutInr ?? 0)}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Available to settle</p>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreatePartner}
          className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-3 shadow-2xs"
        >
          <h2 className="text-sm font-bold text-[#111111]">Create Creator / Partner Referral Link</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="Partner / Creator Name"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Referral Code (e.g. MAKER10)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs font-mono uppercase"
            />
            <input
              type="text"
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
              placeholder="Landing Path (default /shop)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <input
              type="email"
              value={partnerEmail}
              onChange={(e) => setPartnerEmail(e.target.value)}
              placeholder="Partner Email (optional)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <input
              type="text"
              value={partnerPhone}
              onChange={(e) => setPartnerPhone(e.target.value)}
              placeholder="Partner Phone / UPI (optional)"
              className="h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  placeholder="Comm %"
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
                <span className="absolute right-2 top-2.5 text-[10px] text-zinc-400">Comm%</span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={customerDiscountPercent}
                  onChange={(e) => setCustomerDiscountPercent(e.target.value)}
                  placeholder="Buyer %"
                  className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs"
                />
                <span className="absolute right-2 top-2.5 text-[10px] text-zinc-400">Perk%</span>
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyKey === 'create-partner'}
              className="px-5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer"
            >
              Generate Tracking Link
            </button>
          </div>
        </form>
      )}

      {/* Partner Links List */}
      <div className="space-y-3">
        {(data?.items ?? []).length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E6E2D8] p-10 text-center text-xs text-zinc-500">
            No partner links created yet. Click &quot;New Partner Link&quot; above to onboard a creator or affiliate.
          </div>
        ) : (
          (data?.items ?? []).map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-xl border border-[#E6E2D8] p-5 space-y-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#111111]">{p.partnerName}</h3>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 font-mono text-[11px] font-bold text-[#111111]">
                      {p.code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        p.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-500 border-[#E6E2D8]'
                      }`}
                    >
                      {p.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {p.commissionPercent}% commission • Target{' '}
                    <code className="bg-[#FAF9F6] px-1 rounded">
                      {p.targetPath}?ref={p.code}
                    </code>
                    {p.partnerEmail ? ` • ${p.partnerEmail}` : ''}
                    {p.partnerPhone ? ` • ${p.partnerPhone}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(p.id, p.targetPath, p.code)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E2D8] text-xs font-bold text-zinc-800 hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === p.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy Link
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `toggle-${p.id}`}
                    onClick={() => void handleToggleActive(p.id, p.isActive)}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E2D8] text-xs font-semibold text-zinc-700 hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    {p.isActive ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del-${p.id}`}
                    onClick={() => void handleDeletePartner(p.id)}
                    className="p-2 rounded-lg border border-[#E6E2D8] text-zinc-500 hover:text-red-600 cursor-pointer"
                    title="Delete partner"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 bg-[#FAF9F6] border border-[#EFECE4] rounded-xl p-3 text-xs">
                <div>
                  <span className="text-[10px] text-zinc-500 block">Clicks</span>
                  <strong className="text-[#111111]">{p.clicksCount}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Orders</span>
                  <strong className="text-[#111111]">
                    {p.conversionsCount} ({p.conversionRatePercent}%)
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Sales Generated</span>
                  <strong className="text-[#111111]">{formatINR(p.totalSalesInr)}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Earned</span>
                  <strong className="text-[#111111]">{formatINR(p.totalCommissionInr)}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Paid Out</span>
                  <strong className="text-emerald-700">{formatINR(p.paidOutInr)}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Balance Due</span>
                  <strong className="text-amber-700">{formatINR(p.pendingPayoutInr)}</strong>
                </div>
              </div>

              {/* Quick Actions: Log Sale / Record Payout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Order # (e.g. #PZ100455)"
                    value={saleInputs[p.id]?.orderNumber ?? ''}
                    onChange={(e) =>
                      setSaleInputs((prev) => ({
                        ...prev,
                        [p.id]: {
                          orderNumber: e.target.value,
                          amount: prev[p.id]?.amount ?? '',
                        },
                      }))
                    }
                    className="flex-1 h-8 px-2.5 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Sale ₹"
                    value={saleInputs[p.id]?.amount ?? ''}
                    onChange={(e) =>
                      setSaleInputs((prev) => ({
                        ...prev,
                        [p.id]: {
                          orderNumber: prev[p.id]?.orderNumber ?? '',
                          amount: e.target.value,
                        },
                      }))
                    }
                    className="w-24 h-8 px-2.5 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `conv-${p.id}`}
                    onClick={() => void handleRecordConversion(p.id)}
                    className="px-3 h-8 rounded-lg border border-zinc-300 bg-white text-[11px] font-bold text-zinc-800 hover:bg-[#FAF9F6] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <IndianRupee className="w-3 h-3" /> Log Sale
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder={
                      p.pendingPayoutInr > 0
                        ? `Due: ₹${p.pendingPayoutInr}`
                        : 'Payout amount (₹)'
                    }
                    value={payoutInputs[p.id] ?? ''}
                    onChange={(e) =>
                      setPayoutInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    className="flex-1 h-8 px-2.5 rounded-lg border border-[#E6E2D8] text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `payout-${p.id}` || p.pendingPayoutInr <= 0}
                    onClick={() => void handleRecordPayout(p.id, p.pendingPayoutInr)}
                    className="px-3 h-8 rounded-lg bg-[#111111] text-[#EAD28B] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Wallet className="w-3 h-3" /> Mark Payout Paid
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
