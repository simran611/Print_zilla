import type { PrismaClient } from '@prisma/client';

export const DEFAULT_FREE_DELIVERY_THRESHOLD_PAISE = 99_900; // ₹999
export const DEFAULT_STANDARD_DELIVERY_FEE_PAISE = 7_900; // ₹79

export interface StoreDeliveryConfig {
  freeShippingThresholdPaise: number;
  standardDeliveryFeePaise: number;
}

/**
 * Loads the live store delivery settings from PostgreSQL, falling back safely
 * to defaults when no row exists or in isolated unit tests with mocked Prisma.
 */
export async function getStoreDeliveryConfig(
  prisma: PrismaClient
): Promise<StoreDeliveryConfig> {
  try {
    if (typeof prisma.storeSetting?.findUnique === 'function') {
      const row = await prisma.storeSetting.findUnique({
        where: { id: 'default' },
        select: {
          freeShippingThresholdPaise: true,
          standardDeliveryFeePaise: true,
        },
      });
      if (row) {
        return {
          freeShippingThresholdPaise: Math.max(0, row.freeShippingThresholdPaise),
          standardDeliveryFeePaise: Math.max(0, row.standardDeliveryFeePaise),
        };
      }
    }
  } catch {
    // Fall back safely if storeSetting is unavailable in lightweight mocks or transient errors.
  }

  return {
    freeShippingThresholdPaise: DEFAULT_FREE_DELIVERY_THRESHOLD_PAISE,
    standardDeliveryFeePaise: DEFAULT_STANDARD_DELIVERY_FEE_PAISE,
  };
}

/**
 * Computes delivery fee in paise for a non-empty order.
 * If `freeShippingThresholdPaise === 0`, the standard delivery fee applies to every order.
 */
export function calculateDeliveryFeePaise(
  merchandiseSubtotalPaise: number,
  itemCount: number,
  config: StoreDeliveryConfig
): number {
  if (itemCount <= 0 || merchandiseSubtotalPaise <= 0 || config.standardDeliveryFeePaise <= 0) {
    return 0;
  }
  if (
    config.freeShippingThresholdPaise > 0 &&
    merchandiseSubtotalPaise >= config.freeShippingThresholdPaise
  ) {
    return 0;
  }
  return config.standardDeliveryFeePaise;
}

export function calculateFreeDeliveryRemainingPaise(
  merchandiseSubtotalPaise: number,
  config: StoreDeliveryConfig
): number {
  if (config.standardDeliveryFeePaise <= 0 || config.freeShippingThresholdPaise <= 0) {
    return 0;
  }
  return Math.max(0, config.freeShippingThresholdPaise - merchandiseSubtotalPaise);
}
