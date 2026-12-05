import React from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState';
import { PriceDisplay } from '../components/common/PriceDisplay';
import { RatingStars } from '../components/common/RatingStars';
import { useStore } from '../context/StoreContext';

export const WishlistPage: React.FC = () => {
  const { wishlistProducts, toggleWishlist, addToCart } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-baseline justify-between border-b border-[#E6E2D8] pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
          My Wishlist
        </h1>
        <span className="text-xs sm:text-sm text-zinc-500">
          {wishlistProducts.length} saved {wishlistProducts.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {wishlistProducts.length === 0 ? (
        <EmptyState
          icon={<Heart className="w-6 h-6" />}
          title="Your wishlist is waiting for something special."
          description="Nothing saved yet. Tap the heart icon on any 3D-printed design to save it for later."
          actionLabel="EXPLORE PRODUCTS"
          actionTo="/shop"
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {wishlistProducts.map((product) => (
            <div
              key={product.id}
              className="bg-white border border-[#E6E2D8] rounded-xl p-3 flex flex-col justify-between hover:border-[#C69A3B] transition"
            >
              <div>
                <Link
                  to={`/product/${product.slug}`}
                  className="block aspect-square rounded-lg bg-[#FAF9F6] overflow-hidden"
                >
                  <img
                    src={product.images[0]}
                    alt={product.name}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
                  />
                </Link>
                <div className="mt-3 space-y-1.5">
                  <Link
                    to={`/product/${product.slug}`}
                    className="block text-sm font-bold text-[#111111] line-clamp-1 hover:text-[#9E7722]"
                  >
                    {product.name}
                  </Link>
                  <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
                  <PriceDisplay
                    price={product.price}
                    originalPrice={product.originalPrice}
                    discountPercent={product.discountPercent}
                    size="sm"
                  />
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-zinc-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addToCart(product)}
                  className="flex-1 h-9 rounded-lg gold-shimmer-btn text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Add to Cart
                </button>
                <button
                  type="button"
                  onClick={() => toggleWishlist(product)}
                  aria-label="Remove from wishlist"
                  className="w-9 h-9 rounded-lg border border-[#E6E2D8] flex items-center justify-center text-zinc-500 hover:text-red-600 hover:border-red-200 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
