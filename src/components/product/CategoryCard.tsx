import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Category } from '../../types';

interface CategoryCardProps {
  category: Category;
}

export const CategoryCard: React.FC<CategoryCardProps> = ({ category }) => {
  return (
    <Link
      to={`/shop?category=${category.slug}`}
      className="group relative bg-white border border-[#E6E2D8] rounded-xl p-3 flex flex-col items-center text-center transition-all duration-300 hover:-translate-y-1 hover:border-[#C69A3B] hover:shadow-[0_10px_24px_-12px_rgba(198,154,59,0.3)]"
    >
      <div className="w-full aspect-square rounded-lg bg-[#FAF9F6] overflow-hidden flex items-center justify-center relative">
        <img
          src={category.image}
          alt={category.name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/90 border border-[#E6E2D8] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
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
