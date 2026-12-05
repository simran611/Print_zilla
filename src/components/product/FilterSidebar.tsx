import React, { useEffect, useState } from 'react';
import { RotateCcw, SlidersHorizontal, Star, X } from 'lucide-react';
import { productService } from '../../services/productService';
import type { Category, MaterialType, ProductFilterState } from '../../types';

interface FilterSidebarProps {
  filters: ProductFilterState;
  onChange: (next: ProductFilterState) => void;
  onReset: () => void;
  isMobileDrawer?: boolean;
  onCloseMobile?: () => void;
}

const MATERIALS: MaterialType[] = [
  'PLA+',
  'Silk Gold PLA',
  'Matte Obsidian PLA',
  'Tough Resin',
  'Marble PLA',
  'Wood-Fill PLA',
];

const COLORS = [
  { label: 'Obsidian Black', hex: '#18181B' },
  { label: 'Pearl White', hex: '#F4F4F0' },
  { label: 'Metallic Gold', hex: '#C69A3B' },
  { label: 'Marble Stone', hex: '#DCDAD3' },
];

const SIZES = ['Small', 'Medium', 'Large', 'Standard'];

const PRICE_RANGES = [
  { label: 'Under ₹500', min: 0, max: 500 },
  { label: '₹500 – ₹1,000', min: 500, max: 1000 },
  { label: '₹1,000 – ₹2,000', min: 1000, max: 2000 },
  { label: 'Above ₹2,000', min: 2000, max: undefined },
];

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  onChange,
  onReset,
  isMobileDrawer = false,
  onCloseMobile,
}) => {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    productService
      .getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const toggleArrayValue = <T,>(arr: T[] | undefined, value: T): T[] => {
    const current = arr ?? [];
    return current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  };

  return (
    <aside className="bg-white border border-[#E6E2D8] rounded-xl p-4 sm:p-5 space-y-6">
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

      {/* Category Filter */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Category
        </h4>
        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer py-0.5">
            <input
              type="radio"
              name={isMobileDrawer ? 'cat-mobile' : 'cat-desktop'}
              checked={!filters.category || filters.category === 'all'}
              onChange={() => onChange({ ...filters, category: 'all', page: 1 })}
              className="accent-[#C69A3B]"
            />
            <span className="text-[#111111] font-medium">All Categories</span>
          </label>
          {categories.map((cat) => (
            <label key={cat.id} className="flex items-center justify-between text-sm cursor-pointer py-0.5">
              <span className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name={isMobileDrawer ? 'cat-mobile' : 'cat-desktop'}
                  checked={filters.category === cat.slug}
                  onChange={() => onChange({ ...filters, category: cat.slug, page: 1 })}
                  className="accent-[#C69A3B]"
                />
                <span className="text-zinc-700 hover:text-[#111111]">{cat.name}</span>
              </span>
              <span className="text-[11px] text-zinc-400">{cat.itemCount}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Price Filter */}
      <div className="pt-4 border-t border-zinc-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Price
        </h4>
        <div className="space-y-1.5">
          {PRICE_RANGES.map((range) => {
            const active =
              filters.minPrice === range.min && filters.maxPrice === range.max;
            return (
              <label key={range.label} className="flex items-center gap-2.5 text-sm cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    onChange({
                      ...filters,
                      minPrice: active ? undefined : range.min,
                      maxPrice: active ? undefined : range.max,
                      page: 1,
                    })
                  }
                  className="accent-[#C69A3B] rounded"
                />
                <span className="text-zinc-700">{range.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Rating Filter */}
      <div className="pt-4 border-t border-zinc-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Customer Rating
        </h4>
        <div className="space-y-1.5">
          {[4.5, 4, 3.5].map((r) => {
            const active = filters.minRating === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() =>
                  onChange({ ...filters, minRating: active ? undefined : r, page: 1 })
                }
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'border-[#C69A3B] bg-[#FAF3DE]/60 text-[#111111]'
                    : 'border-zinc-200 text-zinc-700 hover:border-zinc-300'
                }`}
              >
                <Star className="w-3.5 h-3.5 fill-[#C69A3B] text-[#C69A3B]" />
                <span>{r}★ &amp; above</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Material Filter */}
      <div className="pt-4 border-t border-zinc-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Material
        </h4>
        <div className="space-y-1.5">
          {MATERIALS.map((mat) => (
            <label key={mat} className="flex items-center gap-2.5 text-sm cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={filters.materials?.includes(mat) ?? false}
                onChange={() =>
                  onChange({
                    ...filters,
                    materials: toggleArrayValue(filters.materials, mat),
                    page: 1,
                  })
                }
                className="accent-[#C69A3B]"
              />
              <span className="text-zinc-700">{mat}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Color Filter */}
      <div className="pt-4 border-t border-zinc-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Color
        </h4>
        <div className="space-y-1.5">
          {COLORS.map((c) => {
            const active = filters.colors?.includes(c.label) ?? false;
            return (
              <label key={c.label} className="flex items-center gap-2.5 text-sm cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    onChange({
                      ...filters,
                      colors: toggleArrayValue(filters.colors, c.label),
                      page: 1,
                    })
                  }
                  className="accent-[#C69A3B]"
                />
                <span
                  className="w-3.5 h-3.5 rounded-full border border-zinc-300 shrink-0"
                  style={{ backgroundColor: c.hex }}
                />
                <span className="text-zinc-700">{c.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Size Filter */}
      <div className="pt-4 border-t border-zinc-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
          Size
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {SIZES.map((size) => {
            const active = filters.sizes?.includes(size) ?? false;
            return (
              <button
                key={size}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    sizes: toggleArrayValue(filters.sizes, size),
                    page: 1,
                  })
                }
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'border-[#C69A3B] bg-[#111111] text-[#EAD28B]'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-[#C69A3B]'
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Customizable & Availability */}
      <div className="pt-4 border-t border-zinc-100 space-y-2.5">
        <label className="flex items-center justify-between text-sm cursor-pointer">
          <span className="font-medium text-[#111111]">Customizable Only</span>
          <input
            type="checkbox"
            checked={Boolean(filters.customizableOnly)}
            onChange={(e) =>
              onChange({ ...filters, customizableOnly: e.target.checked, page: 1 })
            }
            className="accent-[#C69A3B]"
          />
        </label>
        <label className="flex items-center justify-between text-sm cursor-pointer">
          <span className="font-medium text-[#111111]">In Stock Only</span>
          <input
            type="checkbox"
            checked={Boolean(filters.inStockOnly)}
            onChange={(e) =>
              onChange({ ...filters, inStockOnly: e.target.checked, page: 1 })
            }
            className="accent-[#C69A3B]"
          />
        </label>
      </div>
    </aside>
  );
};
