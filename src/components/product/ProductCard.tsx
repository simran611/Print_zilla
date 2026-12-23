import React, { useState } from 'react';
import { Heart, Plus, ShoppingBag, Sparkles, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import type { Product } from '../../types';
import { PriceDisplay } from '../common/PriceDisplay';
import { ProductMediaImage } from '../common/ProductMediaImage';
import { RatingStars } from '../common/RatingStars';

interface ProductCardProps {
  product: Product;
  layout?: 'grid' | 'list';
  priority?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  layout = 'grid',
  priority = false,
}) => {
  const { isWishlisted, toggleWishlist, addToCart, buyNow } = useStore();
  const [heartAnimating, setHeartAnimating] = useState(false);
  const wishlisted = isWishlisted(product.id);

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setHeartAnimating(true);
    toggleWishlist(product);
    window.setTimeout(() => setHeartAnimating(false), 360);
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(product);
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void buyNow(product);
  };

  const visibleBadges = product.badges.filter((badge) => badge !== 'Bestseller');

  const badgeStyles: Record<string, string> = {
    Bestseller: 'bg-[#111111] text-[#EAD28B]',
    New: 'bg-[#FAF9F6] text-[#111111] border border-[#E6E2D8]',
    Customizable: 'bg-[#FAF3DE] text-[#8E6919] border border-[#DFC067]',
    Limited: 'bg-[#111111] text-white',
  };

  if (layout === 'list') {
    return (
      <div className="group bg-white border border-[#E6E2D8] rounded-xl p-4 flex flex-col sm:flex-row gap-5 transition-all duration-300 hover:border-[#C69A3B] hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)]">
        <Link
          to={`/product/${product.slug}`}
          className="relative w-full sm:w-48 aspect-square rounded-lg bg-[#FAF9F6] border border-[#F0ECE1] p-2.5 overflow-hidden shrink-0"
        >
          <ProductMediaImage
            src={product.images[0]}
            fallbackSrc={product.fallbackImage ?? undefined}
            alt={product.name}
            loading={priority ? 'eager' : 'lazy'}
            debugContext={`product-card-list:${product.slug}`}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        <div className="flex-1 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleBadges.map((badge) => (
                  <span
                    key={badge}
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      badgeStyles[badge] ?? 'bg-zinc-100 text-zinc-700'
                    }`}
                  >
                    {badge === 'Customizable' && (
                      <Sparkles className="w-2.5 h-2.5 inline mr-1 -mt-0.5" />
                    )}
                    {badge}
                  </span>
                ))}
                <span className="text-[11px] text-zinc-500">
                  {product.categoryName} • {product.material}
                </span>
              </div>

              <button
                type="button"
                onClick={handleWishlist}
                aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className="w-8 h-8 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center shadow-2xs hover:border-[#C69A3B] shrink-0 cursor-pointer"
              >
                <Heart
                  className={`w-4 h-4 transition-colors ${heartAnimating ? 'animate-heart-pop' : ''} ${
                    wishlisted ? 'fill-[#C69A3B] text-[#C69A3B]' : 'text-zinc-600'
                  }`}
                />
              </button>
            </div>

            <Link
              to={`/product/${product.slug}`}
              className="text-lg font-bold text-[#111111] hover:text-[#9E7722] transition-colors"
            >
              {product.name}
            </Link>
            <p className="text-sm text-zinc-600 mt-1 line-clamp-2">
              {product.shortDescription}
            </p>
            <div className="mt-2.5">
              <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-zinc-100">
            <PriceDisplay
              price={product.price}
              originalPrice={product.originalPrice}
              discountPercent={product.discountPercent}
              showDiscountTag={false}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!product.inStock}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold tracking-wide border border-[#111111] bg-white text-[#111111] hover:bg-[#FAF9F6] transition cursor-pointer disabled:opacity-50"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {product.inStock ? 'Add to Cart' : 'Not Available'}
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!product.inStock}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-extrabold tracking-wide gold-shimmer-btn cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" />
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group bg-white border border-[#E6E2D8] rounded-xl p-3 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-[#C69A3B] hover:shadow-[0_14px_30px_-16px_rgba(198,154,59,0.32)]">
      <div>
        {/* Dedicated Non-Overlapping Header Row (Badges + Wishlist) */}
        <div className="flex items-center justify-between gap-2 min-h-[2rem] mb-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {visibleBadges.slice(0, 2).map((badge) => (
              <span
                key={badge}
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded whitespace-nowrap ${
                  badgeStyles[badge] ?? 'bg-zinc-100 text-zinc-700'
                }`}
              >
                {badge === 'Customizable' && (
                  <Sparkles className="w-2.5 h-2.5 inline mr-1 -mt-0.5" />
                )}
                {badge}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={handleWishlist}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="w-8 h-8 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] flex items-center justify-center hover:border-[#C69A3B] transition shrink-0 cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${heartAnimating ? 'animate-heart-pop' : ''} ${
                wishlisted ? 'fill-[#C69A3B] text-[#C69A3B]' : 'text-zinc-600'
              }`}
            />
          </button>
        </div>

        {/* Clean Neutral Image Container with Full Model Visibility (object-contain) */}
        <Link
          to={`/product/${product.slug}`}
          className="block aspect-square w-full rounded-lg bg-[#FAF9F6] border border-[#F0ECE1] p-2.5 overflow-hidden"
        >
          <ProductMediaImage
            src={product.images[0]}
            fallbackSrc={product.fallbackImage ?? undefined}
            alt={product.name}
            loading={priority ? 'eager' : 'lazy'}
            debugContext={`product-card-grid:${product.slug}`}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        {/* Product Info */}
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <span className="truncate">{product.categoryName}</span>
            <span className="shrink-0 text-[#9E7722]">{product.specifications.weight}</span>
          </div>
          <Link
            to={`/product/${product.slug}`}
            className="block text-sm font-bold text-[#111111] leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-[#9E7722] transition-colors"
          >
            {product.name}
          </Link>
          <p className="text-xs text-zinc-500 line-clamp-2 min-h-[2rem]">
            {product.shortDescription}
          </p>
          <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
        </div>
      </div>

      {/* Pricing & CTA */}
      <div className="mt-3 pt-2.5 border-t border-zinc-100 space-y-2.5">
        <PriceDisplay
          price={product.price}
          originalPrice={product.originalPrice}
          discountPercent={product.discountPercent}
          size="sm"
          showDiscountTag={false}
        />

        {product.inStock ? (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleAddToCart}
              className="h-9 rounded-lg text-[11px] font-bold tracking-wide inline-flex items-center justify-center gap-1 border border-[#111111] bg-white text-[#111111] hover:bg-[#FAF9F6] transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to Cart
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              className="h-9 rounded-lg text-[11px] font-extrabold tracking-wide inline-flex items-center justify-center gap-1 gold-shimmer-btn cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Buy Now
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled
            className="w-full h-9 rounded-lg text-xs font-bold tracking-wide inline-flex items-center justify-center gap-1.5 bg-zinc-100 text-zinc-400 border border-zinc-200 cursor-not-allowed"
          >
            Not Available
          </button>
        )}
      </div>
    </div>
  );
};
