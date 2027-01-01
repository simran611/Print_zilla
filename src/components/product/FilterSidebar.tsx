import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Flame, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { CATEGORY_FALLBACK_IMAGES } from '../../data/bootstrapCatalog';
import { productService } from '../../services/productService';
import type { Category, ProductFilterState } from '../../types';

interface FilterSidebarProps {
  filters: ProductFilterState;
  onChange: (next: ProductFilterState) => void;
  onReset: () => void;
  isMobileDrawer?: boolean;
  onCloseMobile?: () => void;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  onChange,
  onReset,
  isMobileDrawer = false,
  onCloseMobile,
}) => {
  const [categories, setCategories] = useState<Category[]>(() =>
    productService.getInitialCategories()
  );

  useEffect(() => {
    const controller = new AbortController();
    productService
      .getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const selectCategory = (slug: string) => {
    onChange({ ...filters, category: slug, page: 1 });
    if (isMobileDrawer && onCloseMobile) {
      onCloseMobile();
    }
  };

  const isAllCategories = !filters.category || filters.category === 'all';

  return (
    <aside className="bg-white border border-[#E6E2D8] rounded-2xl p-4 sm:p-5 space-y-6 shadow-2xs">
      <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#9E7722]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#111111]">
            Filters
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#9E7722] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1 rounded-lg hover:bg-zinc-100 cursor-pointer"
              aria-label="Close filters"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Visual Category Filter Cards */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">
          Category
        </h4>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => selectCategory('all')}
            className={`w-full text-left group relative rounded-xl p-2.5 flex items-center gap-3 transition-all duration-200 cursor-pointer ${
              isAllCategories
                ? 'border-2 border-[#C69A3B] bg-gradient-to-r from-[#FAF3DE] via-[#F7E8BC] to-[#FAF3DE] shadow-[0_8px_22px_-8px_rgba(198,154,59,0.55)]'
                : 'border border-[#DFC067] bg-[#FAF6EA] hover:border-[#C69A3B] hover:bg-[#FAF3DE] shadow-[0_4px_14px_-8px_rgba(198,154,59,0.35)]'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                isAllCategories
                  ? 'bg-[#111111] border-[#C69A3B] text-[#EAD28B] shadow-xs'
                  : 'bg-[#111111]/90 border-[#DFC067] text-[#EAD28B]'
              }`}
            >
              <Flame className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-xs sm:text-[13px] font-extrabold text-[#111111] line-clamp-1">
                  Trending
                </p>
                <span className="px-1.5 py-0.5 rounded-full bg-[#111111] text-[#EAD28B] text-[9px] font-bold uppercase tracking-wider shrink-0">
                  Hot
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#7B5B14] mt-0.5">
                Top curated 3D designs
              </p>
            </div>
            <ArrowUpRight
              className={`w-4 h-4 shrink-0 transition-colors ${
                isAllCategories
                  ? 'text-[#8E6919]'
                  : 'text-[#9E7722] group-hover:text-[#111111]'
              }`}
            />
          </button>

          {categories.map((cat) => {
            const active = filters.category === cat.slug;
            const fallbackSrc =
              CATEGORY_FALLBACK_IMAGES[cat.slug] ?? '/images/hero-showcase.jpg';
            const imgSrc = cat.image?.trim() || fallbackSrc;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selectCategory(cat.slug)}
                className={`w-full text-left group relative border rounded-xl p-2.5 flex items-center gap-3 transition-all duration-200 cursor-pointer ${
                  active
                    ? 'border-[#C69A3B] bg-[#FAF3DE]/50 shadow-[0_6px_18px_-10px_rgba(198,154,59,0.35)]'
                    : 'border-[#E6E2D8] bg-white hover:border-[#C69A3B] hover:bg-[#FAF9F6] hover:shadow-[0_6px_18px_-10px_rgba(198,154,59,0.35)]'
                }`}
              >
                <div className="w-11 h-11 rounded-lg bg-[#FAF9F6] border border-[#F0ECE1] overflow-hidden flex items-center justify-center relative shrink-0">
                  <img
                    src={imgSrc}
                    alt={cat.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.src !== fallbackSrc) {
                        e.currentTarget.src = fallbackSrc;
                      }
                    }}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-xs sm:text-[13px] font-bold transition-colors line-clamp-1 ${
                      active
                        ? 'text-[#9E7722]'
                        : 'text-[#111111] group-hover:text-[#9E7722]'
                    }`}
                  >
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {cat.itemCount > 0
                      ? `${cat.itemCount} ${cat.itemCount === 1 ? 'design' : 'designs'}`
                      : 'Browse category'}
                  </p>
                </div>
                <ArrowUpRight
                  className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                    active ? 'text-[#9E7722]' : 'text-zinc-400 group-hover:text-[#9E7722]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
