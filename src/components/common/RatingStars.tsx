import React from 'react';
import { Star } from 'lucide-react';

interface RatingStarsProps {
  rating: number;
  reviewCount?: number;
  size?: 'sm' | 'md';
  showCount?: boolean;
}

export const RatingStars: React.FC<RatingStarsProps> = ({
  rating,
  reviewCount,
  size = 'sm',
  showCount = true,
}) => {
  const starSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const filledStars = Math.round(rating);

  return (
    <div className="inline-flex items-center gap-1.5">
      <div className="inline-flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <Star
            key={idx}
            className={`${starSize} ${
              idx <= filledStars
                ? 'fill-[#C69A3B] text-[#C69A3B]'
                : 'fill-zinc-200 text-zinc-200'
            }`}
          />
        ))}
      </div>
      <span className="text-xs font-semibold text-[#111111]">{rating.toFixed(1)}</span>
      {showCount && typeof reviewCount === 'number' && (
        <span className="text-xs text-zinc-500">({reviewCount})</span>
      )}
    </div>
  );
};
