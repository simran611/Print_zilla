import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Sparkles, Tag, X } from 'lucide-react';
import type { CartSummary } from '../../types';
import { calculateSummaryDisplayTotals, formatINR } from '../../utils/format';

interface PriceSummaryCardProps {
  summary: CartSummary;
  ctaLabel?: string;
  onCtaClick?: () => void;
  hideCta?: boolean;
  coupon?: { code: string; title: string; discountInr: number } | null;
  onApplyCoupon?: (code: string) => Promise<{ code: string; title: string; discountInr: number }>;
  onClearCoupon?: () => void;
}

export const PriceSummaryCard: React.FC<PriceSummaryCardProps> = ({
  summary,
  ctaLabel = 'PROCEED TO CHECKOUT',
  onCtaClick,
  hideCta = false,
  coupon = null,
  onApplyCoupon,
  onClearCoupon,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [applying, setApplying] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const { couponSaving, deliveryFee: displayDeliveryFee, finalTotal } =
    calculateSummaryDisplayTotals(summary, coupon?.discountInr ?? 0);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onApplyCoupon || !codeInput.trim()) return;
    setCodeError(null);
    setApplying(true);
    try {
      await onApplyCoupon(codeInput.trim());
      setCodeInput('');
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Discount code is invalid or unavailable.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-4 sticky top-28">
      <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 pb-3 border-b border-zinc-100">
        PRICE DETAILS ({summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'})
      </h2>

      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between text-zinc-700">
          <span>Subtotal</span>
          <span>{formatINR(summary.subtotalDiscounted)}</span>
        </div>

        {coupon && couponSaving > 0 && (
          <div className="flex items-center justify-between text-emerald-700 font-bold">
            <span>Discount ({coupon.code})</span>
            <span>− {formatINR(couponSaving)}</span>
          </div>
        )}

        <div className="flex items-center justify-between text-zinc-700">
          <span>Insured Delivery</span>
          {displayDeliveryFee === 0 ? (
            <span className="text-emerald-700 font-semibold">FREE</span>
          ) : (
            <span>{formatINR(displayDeliveryFee)}</span>
          )}
        </div>
      </div>

      {onApplyCoupon && (
        <div className="pt-3 border-t border-zinc-100 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-[#9E7722]" />
            Discount Code
          </p>
          {coupon ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF3DE] border border-[#DFC067] text-xs font-bold text-[#8E6919]">
              <span>
                {coupon.code} applied (−{formatINR(couponSaving)})
              </span>
              {onClearCoupon && (
                <button
                  type="button"
                  onClick={onClearCoupon}
                  className="p-0.5 hover:text-black cursor-pointer"
                  aria-label="Remove discount code"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleApply} className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value.toUpperCase());
                    if (codeError) setCodeError(null);
                  }}
                  placeholder="Enter discount code"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs font-bold uppercase focus:outline-none focus:border-[#C69A3B]"
                />
                <button
                  type="submit"
                  disabled={applying || !codeInput.trim()}
                  className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {applying ? '...' : 'Apply'}
                </button>
              </div>
              {codeError && (
                <p className="text-[11px] font-semibold text-red-600">{codeError}</p>
              )}
            </form>
          )}
        </div>
      )}

      <div className="pt-3 border-t border-dashed border-zinc-200 flex items-center justify-between">
        <span className="text-base font-extrabold text-[#111111]">Total Amount</span>
        <span className="text-xl font-extrabold text-[#111111]">
          {formatINR(finalTotal)}
        </span>
      </div>

      {couponSaving > 0 && (
        <div className="bg-[#FAF3DE] border border-[#DFC067] rounded-lg px-3 py-2 flex items-center gap-2 text-xs font-bold text-[#8E6919]">
          <Sparkles className="w-4 h-4 shrink-0" />
          You saved {formatINR(couponSaving)} with your discount code
        </div>
      )}

      {!hideCta && onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          className="w-full h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {ctaLabel}
          <ArrowRight className="w-4 h-4" />
        </button>
      )}

      <div className="flex items-center gap-2 text-[11px] text-zinc-500 pt-1">
        <ShieldCheck className="w-4 h-4 text-[#C69A3B] shrink-0" />
        <span>Safe &amp; insured transit packaging guaranteed by Printora.</span>
      </div>
    </div>
  );
};
