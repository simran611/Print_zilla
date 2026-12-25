import React from 'react';
import type { Product } from '../../types';
import { ProductCardSkeleton } from '../common/Skeletons';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  products: Product[];
  layout?: 'grid' | 'list';
  columns?: 'default' | 'large';
  loading?: boolean;
  skeletonCount?: number;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  layout = 'grid',
  columns = 'default',
  loading = false,
  skeletonCount = 8,
}) => {
  const gridClass =
    columns === 'large'
      ? 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6'
      : 'grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5';

  if (loading) {
    return (
      <div className={gridClass}>
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <ProductCardSkeleton key={idx} />
        ))}
      </div>
    );
  }

  if (layout === 'list') {
    return (
      <div className="space-y-4">
        {products.map((product, idx) => (
          <ProductCard key={product.id} product={product} layout="list" priority={idx < 8} />
        ))}
      </div>
    );
  }

  return (
    <div className={gridClass}>
      {products.map((product, idx) => (
        <ProductCard key={product.id} product={product} layout="grid" priority={idx < 8} />
      ))}
    </div>
  );
};
