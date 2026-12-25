import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORY_FALLBACK_IMAGES } from '../../data/bootstrapCatalog';
import type { Category } from '../../types';

interface CategoryCardProps {
  category: Category;
  variant?: 'grid' | 'sidebar';
}

export const CategoryCard: React.FC<CategoryCardProps> = ({ category, variant = 'grid' }) => {
  const fallbackSrc = CATEGORY_FALLBACK_IMAGES[category.slug] ?? '/images/hero-showcase.jpg';
  const primarySrc = category.image?.trim() || fallbackSrc;
  const [loadedSrc, setLoadedSrc] = useState<string | null>(
    primarySrc === fallbackSrc ? primarySrc : null
  );
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const showFallbackUnderlay = primarySrc !== fallbackSrc && loadedSrc !== primarySrc;
  const effectiveSrc = failedSrc === primarySrc ? fallbackSrc : primarySrc;

  if (variant === 'sidebar') {
    return (
      <Link
        to={`/shop?category=${category.slug}`}
        className="group relative bg-white border border-[#E6E2D8] rounded-xl p-2.5 flex items-center gap-3 transition-all duration-200 hover:border-[#C69A3B] hover:bg-[#FAF9F6] hover:shadow-[0_6px_18px_-10px_rgba(198,154,59,0.35)]"
      >
        <div className="w-12 h-12 rounded-lg bg-[#FAF9F6] border border-[#F0ECE1] overflow-hidden flex items-center justify-center relative shrink-0">
          {showFallbackUnderlay && (
            <img
              src={fallbackSrc}
              alt={category.name}
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
            />
          )}
          <img
            src={effectiveSrc}
            alt={category.name}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoadedSrc(effectiveSrc)}
            onError={() => setFailedSrc(effectiveSrc)}
            className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.05] ${
              showFallbackUnderlay ? 'absolute inset-0 opacity-0' : 'opacity-100'
            }`}
          />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-xs sm:text-[13px] font-bold text-[#111111] group-hover:text-[#9E7722] transition-colors line-clamp-1">
            {category.name}
          </h3>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            {category.itemCount > 0
              ? `${category.itemCount} ${category.itemCount === 1 ? 'design' : 'designs'}`
              : 'Browse category'}
          </p>
        </div>
        <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#9E7722] transition-colors shrink-0" />
      </Link>
    );
  }

  return (
    <Link
      to={`/shop?category=${category.slug}`}
      className="group relative bg-white border border-[#E6E2D8] rounded-xl p-3 flex flex-col items-center text-center transition-all duration-300 hover:-translate-y-1 hover:border-[#C69A3B] hover:shadow-[0_10px_24px_-12px_rgba(198,154,59,0.3)]"
    >
      <div className="w-full aspect-square rounded-lg bg-[#FAF9F6] overflow-hidden flex items-center justify-center relative">
        {showFallbackUnderlay && (
          <img
            src={fallbackSrc}
            alt={category.name}
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        )}
        <img
          src={effectiveSrc}
          alt={category.name}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedSrc(effectiveSrc)}
          onError={() => setFailedSrc(effectiveSrc)}
          className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.04] ${
            showFallbackUnderlay ? 'absolute inset-0 opacity-0' : 'opacity-100'
          }`}
        />
        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/90 border border-[#E6E2D8] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10">
          <ArrowUpRight className="w-3.5 h-3.5 text-[#9E7722]" />
        </span>
      </div>
      <h3 className="mt-2.5 text-xs sm:text-sm font-bold text-[#111111] group-hover:text-[#9E7722] transition-colors line-clamp-1">
        {category.name}
      </h3>
      <p className="text-[11px] text-zinc-500 mt-0.5">
        {category.itemCount > 0
          ? `${category.itemCount} ${category.itemCount === 1 ? 'design' : 'designs'}`
          : 'Browse category'}
      </p>
    </Link>
  );
};
