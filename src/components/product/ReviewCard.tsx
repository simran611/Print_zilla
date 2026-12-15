import React, { useState } from 'react';
import { CheckCircle2, ThumbsUp } from 'lucide-react';
import { productService } from '../../services/productService';
import type { Review } from '../../types';
import { RatingStars } from '../common/RatingStars';

interface ReviewCardProps {
  review: Review;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({ review }) => {
  const [helpful, setHelpful] = useState(false);
  const [count, setCount] = useState(review.helpfulCount);

  const handleHelpful = () => {
    if (helpful) return;
    setHelpful(true);
    setCount((c) => c + 1);
    void productService.markReviewHelpful(review.id).catch(() => {});
  };

  return (
    <div className="bg-white border border-[#E6E2D8] rounded-xl p-4 sm:p-5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#111111] text-[#EAD28B] text-xs font-bold flex items-center justify-center">
            {review.userName
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)}
          </div>
          <div>
            <p className="text-sm font-bold text-[#111111]">{review.userName}</p>
            <p className="text-[11px] text-zinc-500">{review.date}</p>
          </div>
        </div>
        {review.verifiedPurchase && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9E7722] bg-[#FAF3DE] px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            Verified Buyer
          </span>
        )}
      </div>

      <RatingStars rating={review.rating} showCount={false} />
      <h4 className="text-sm font-bold text-[#111111]">{review.title}</h4>
      <p className="text-sm text-zinc-600 leading-relaxed">{review.comment}</p>

      {review.photoUrls && review.photoUrls.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {review.photoUrls.map((src, i) => (
            <a
              key={`${review.id}-img-${i}`}
              href={src}
              target="_blank"
              rel="noreferrer"
              className="block w-16 h-16 rounded-lg overflow-hidden border border-[#E6E2D8] bg-[#FAF9F6]"
            >
              <img src={src} alt="Customer 3D print photo" className="w-full h-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 border-t border-zinc-100">
        <span>Purchased: {review.variant}</span>
        <button
          type="button"
          onClick={handleHelpful}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition cursor-pointer ${
            helpful
              ? 'border-[#C69A3B] bg-[#FAF3DE]/60 text-[#9E7722] font-semibold'
              : 'border-zinc-200 hover:border-zinc-400'
          }`}
        >
          <ThumbsUp className="w-3.5 h-3.5" />
          Helpful ({count})
        </button>
      </div>
    </div>
  );
};
