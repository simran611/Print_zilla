import React, { useRef } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Product } from '../../types';
import { ProductCard } from './ProductCard';

interface ProductRowProps {
  title: string;
  subtitle?: string;
  products: Product[];
  viewAllTo: string;
}

export const ProductRow: React.FC<ProductRowProps> = ({
  title,
  subtitle,
  products,
  viewAllTo,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const offset = direction === 'left' ? -320 : 320;
    scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section className="py-8 sm:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-[2px] gold-metallic-bg rounded-full" />
              <h2 className="text-xl sm:text-2xl font-bold text-[#111111] tracking-tight">
                {title}
              </h2>
            </div>
            {subtitle && <p className="text-xs sm:text-sm text-zinc-500 mt-1">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 mr-2">
              <button
                type="button"
                onClick={() => scrollByAmount('left')}
                aria-label={`Scroll ${title} left`}
                className="w-8 h-8 rounded-full border border-[#E6E2D8] bg-white flex items-center justify-center hover:border-[#C69A3B] transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByAmount('right')}
                aria-label={`Scroll ${title} right`}
                className="w-8 h-8 rounded-full border border-[#E6E2D8] bg-white flex items-center justify-center hover:border-[#C69A3B] transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <Link
              to={viewAllTo}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#111111] hover:text-[#9E7722] transition"
            >
              View All
              <ArrowRight className="w-4 h-4 text-[#C69A3B]" />
            </Link>
          </div>
        </div>

        {/* Horizontal Scrollable Row */}
        <div
          ref={scrollRef}
          className="flex gap-3 sm:gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory"
        >
          {products.map((product) => (
            <div
              key={product.id}
              className="w-[46%] sm:w-[240px] lg:w-[260px] shrink-0 snap-start"
            >
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
