import React from 'react';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import type { CartSummary } from '../../types';
import { formatINR } from '../../utils/format';

interface PriceSummaryCardProps {
  summary: CartSummary;
  ctaLabel?: string;
  onCtaClick?: () => void;
  hideCta?: boolean;
  coupon?: { code: string; title: string; discountInr: number } | null;
}

export const PriceSummaryCard: React.FC<PriceSummaryCardProps> = ({
  summary,
  ctaLabel = 'PROCEED TO CHECKOUT',
  onCtaClick,
  hideCta = false,
  coupon = null,
}) => {
  const couponSaving = coupon?.discountInr ?? 0;
  const finalTotal = Math.max(0, summary.grandTotal - couponSaving);
  const totalSaved = summary.totalDiscount + couponSaving;

  return (
    <div className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-4 sticky top-28">
      <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 pb-3 border-b border-zinc-100">
        PRICE DETAILS ({summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'})
      </h2>

      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between text-zinc-700">
          <span>Subtotal (MRP)</span>
          <span>{formatINR(summary.subtotalOriginal)}</span>
        </div>
        <div className="flex items-center justify-between text-emerald-700 font-medium">
          <span>Atelier Discount</span>
          <span>− {formatINR(Math.max(0, summary.totalDiscount - (summary.bulkDiscountInr ?? 0)))}</span>
        </div>
        {(summary.bulkDiscountInr ?? 0) > 0 && (
          <div className="flex items-center justify-between text-emerald-700 font-semibold">
            <span>Bulk Tier Savings ({summary.bulkDiscountPercent}% Off)</span>
            <span>− {formatINR(summary.bulkDiscountInr ?? 0)}</span>
          </div>
        )}
        {coupon && couponSaving > 0 && (
          <div className="flex items-center justify-between text-[#9E7722] font-bold">
            <span>Coupon ({coupon.code})</span>
            <span>− {formatINR(couponSaving)}</span>
          </div>
        )}
        <div className="flex items-center justify-between text-zinc-700">
          <span>Insured Delivery</span>
          {summary.deliveryFee === 0 ? (
            <span className="text-emerald-700 font-semibold">FREE</span>
          ) : (
            <span>{formatINR(summary.deliveryFee)}</span>
          )}
        </div>
      </div>

      <div className="pt-3 border-t border-dashed border-zinc-200 flex items-center justify-between">
        <span className="text-base font-extrabold text-[#111111]">Total Amount</span>
        <span className="text-xl font-extrabold text-[#111111]">
          {formatINR(finalTotal)}
        </span>
      </div>

      {totalSaved > 0 && (
        <div className="bg-[#FAF3DE] border border-[#DFC067] rounded-lg px-3 py-2 flex items-center gap-2 text-xs font-bold text-[#8E6919]">
          <Sparkles className="w-4 h-4 shrink-0" />
          You saved {formatINR(totalSaved)} on this order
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
        <span>Safe &amp; insured transit packaging guaranteed by Print Zilla.</span>
      </div>
    </div>
  );
};
