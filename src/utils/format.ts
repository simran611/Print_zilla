import type { CartSummary } from '../types';

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function calculateSummaryDisplayTotals(
  summary: CartSummary,
  couponDiscountInr = 0
): {
  couponSaving: number;
  netMerchandise: number;
  deliveryFee: number;
  finalTotal: number;
} {
  const couponSaving = Math.max(0, couponDiscountInr);
  const netMerchandise = Math.max(0, summary.subtotalDiscounted - couponSaving);
  const deliveryFee =
    summary.itemCount <= 0 || netMerchandise <= 0
      ? 0
      : summary.standardDeliveryFee !== undefined
        ? summary.standardDeliveryFee <= 0
          ? 0
          : summary.freeDeliveryThreshold > 0 && netMerchandise >= summary.freeDeliveryThreshold
            ? 0
            : summary.standardDeliveryFee
        : summary.deliveryFee;
  return {
    couponSaving,
    netMerchandise,
    deliveryFee,
    finalTotal: netMerchandise + deliveryFee,
  };
}
