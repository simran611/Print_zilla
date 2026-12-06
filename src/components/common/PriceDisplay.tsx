import React from 'react';
import { formatINR } from '../../utils/format';

interface PriceDisplayProps {
  price: number;
  originalPrice: number;
  discountPercent: number;
  size?: 'sm' | 'md' | 'lg';
  showDiscountTag?: boolean;
}

export const PriceDisplay: React.FC<PriceDisplayProps> = ({
  price,
  originalPrice,
  discountPercent,
  size = 'md',
  showDiscountTag = true,
}) => {
  const mainClass =
    size === 'lg'
      ? 'text-2xl sm:text-3xl font-bold text-[#111111]'
      : size === 'sm'
      ? 'text-base font-bold text-[#111111]'
      : 'text-lg font-bold text-[#111111]';

  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className={mainClass}>{formatINR(price)}</span>
      {originalPrice > price && (
        <>
          <span className="text-xs sm:text-sm text-zinc-400 line-through">
            {formatINR(originalPrice)}
          </span>
          {showDiscountTag && (
            <span className="text-[11px] font-semibold tracking-wide text-[#9E7722] bg-[#FAF3DE] border border-[#E7D49A] px-1.5 py-0.5 rounded">
              {discountPercent}% OFF
            </span>
          )}
        </>
      )}
    </div>
  );
};
