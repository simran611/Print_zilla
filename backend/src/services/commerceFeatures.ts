import type { Coupon, PrismaClient } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';

export function calculateBulkDiscount(subtotalPaise: number, itemCount: number): {
  bulkDiscountPercent: number;
  bulkDiscountPaise: number;
} {
  if (subtotalPaise <= 0 || itemCount < 2) {
    return { bulkDiscountPercent: 0, bulkDiscountPaise: 0 };
  }
  const bulkDiscountPercent = itemCount >= 5 ? 10 : 5;
  const bulkDiscountPaise = Math.round((subtotalPaise * bulkDiscountPercent) / 100);
  return { bulkDiscountPercent, bulkDiscountPaise };
}

export async function validateAndComputeCoupon(params: {
  prisma: PrismaClient;
  code: string;
  subtotalAfterBulkPaise: number;
  userId?: string | null;
}): Promise<{
  coupon: Coupon;
  couponDiscountPaise: number;
}> {
  const normalizedCode = params.code.trim().toUpperCase();
  if (!normalizedCode) {
    throw new AppError('Enter a valid promo code.', 400, 'INVALID_COUPON');
  }

  const coupon = await params.prisma.coupon.findUnique({
    where: { code: normalizedCode },
  });

  if (!coupon || !coupon.isActive) {
    throw new AppError(`Promo code "${normalizedCode}" is invalid or inactive.`, 404, 'COUPON_NOT_FOUND');
  }

  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new AppError(`Promo code "${normalizedCode}" has expired.`, 400, 'COUPON_EXPIRED');
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    throw new AppError(`Promo code "${normalizedCode}" has reached its usage limit.`, 400, 'COUPON_LIMIT_REACHED');
  }

  if (params.subtotalAfterBulkPaise < coupon.minOrderPaise) {
    const minInr = Math.round(coupon.minOrderPaise / 100);
    throw new AppError(
      `Minimum order of ₹${minInr} is required to apply "${normalizedCode}".`,
      400,
      'COUPON_MIN_ORDER'
    );
  }

  if (coupon.firstOrderOnly && params.userId) {
    const priorOrders = await params.prisma.order.count({
      where: {
        userId: params.userId,
        deletedAt: null,
        status: { not: 'CANCELLED' },
      },
    });
    if (priorOrders > 0) {
      throw new AppError(
        `Promo code "${normalizedCode}" is valid only on a customer's first order.`,
        400,
        'COUPON_FIRST_ORDER_ONLY'
      );
    }
  }

  let rawDiscountPaise =
    coupon.discountType === 'PERCENT'
      ? Math.round((params.subtotalAfterBulkPaise * coupon.discountValue) / 100)
      : coupon.discountValue * 100;

  if (coupon.maxDiscountPaise !== null && coupon.maxDiscountPaise > 0) {
    rawDiscountPaise = Math.min(rawDiscountPaise, coupon.maxDiscountPaise);
  }

  const couponDiscountPaise = Math.max(0, Math.min(params.subtotalAfterBulkPaise, rawDiscountPaise));
  return { coupon, couponDiscountPaise };
}

export function estimateDeliveryForPinCode(rawPin: string): {
  pinCode: string;
  serviceable: boolean;
  zone: string;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  estimatedDeliveryText: string;
  codAvailable: boolean;
  expressCourier: string;
} {
  const pinCode = rawPin.replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9]\d{5}$/.test(pinCode)) {
    throw new AppError('Enter a valid 6-digit Indian PIN code.', 400, 'INVALID_PINCODE');
  }

  const prefix2 = Number(pinCode.slice(0, 2));
  let zone = 'Pan-India Insured Network';
  let minDays = 4;
  let maxDays = 6;
  let expressCourier = 'Delhivery Air / BlueDart';

  if ([11, 12, 14, 16, 20, 40, 41, 50, 56, 60, 70].includes(prefix2)) {
    zone = 'Metro Priority Express';
    minDays = 2;
    maxDays = 3;
    expressCourier = 'BlueDart Express Air';
  } else if (prefix2 >= 78 && prefix2 <= 79) {
    zone = 'North-East Express';
    minDays = 5;
    maxDays = 7;
    expressCourier = 'Delhivery Surface & Air';
  } else if (pinCode.startsWith('744') || prefix2 === 19) {
    zone = 'Remote & Mountain Courier';
    minDays = 5;
    maxDays = 8;
    expressCourier = 'India Post Speed / Delhivery';
  } else {
    zone = 'Tier-1 / Tier-2 Express';
    minDays = 3;
    maxDays = 5;
    expressCourier = 'Delhivery Express';
  }

  const start = new Date(Date.now() + minDays * 86_400_000);
  const end = new Date(Date.now() + maxDays * 86_400_000);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  return {
    pinCode,
    serviceable: true,
    zone,
    estimatedDaysMin: minDays,
    estimatedDaysMax: maxDays,
    estimatedDeliveryText: `${fmt(start)} – ${fmt(end)}`,
    codAvailable: true,
    expressCourier,
  };
}

export function calculateRewardPointsEarned(totalAmountPaise: number): number {
  const inr = Math.floor(totalAmountPaise / 100);
  if (inr <= 0) return 0;
  return Math.max(1, Math.floor(inr * 0.05));
}
