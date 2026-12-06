import React, { useEffect, useState } from 'react';
import { Bookmark, ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CartItem } from '../components/cart/CartItem';
import { PriceSummaryCard } from '../components/cart/PriceSummaryCard';
import { EmptyState } from '../components/common/EmptyState';
import { ProductGrid } from '../components/product/ProductGrid';
import { useStore } from '../context/StoreContext';
import { productService } from '../services/productService';
import type { Product } from '../types';
import { formatINR } from '../utils/format';

export const CartPage: React.FC = () => {
  const {
    cart,
    savedForLater,
    cartSummary,
    isAuthenticated,
    openAuthModal,
    updateCartQuantity,
    removeFromCart,
    saveItemForLater,
    moveSavedToCart,
    removeSavedItem,
  } = useStore();
  const navigate = useNavigate();
  const [recommended, setRecommended] = useState<Product[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    productService
      .queryProducts({ section: 'bestsellers', limit: 4 }, controller.signal)
      .then((res) => setRecommended(res.items))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      <div className="flex items-baseline justify-between border-b border-[#E6E2D8] pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
          Shopping Cart
        </h1>
        <span className="text-xs sm:text-sm text-zinc-500 font-medium">
          {cartSummary.itemCount} {cartSummary.itemCount === 1 ? 'item' : 'items'}
        </span>
      </div>

      {!isAuthenticated ? (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="Sign in to add & buy designs"
          description="You can browse all 3D printed designs freely. Sign in with your phone OTP or account to add items to your cart and place orders."
          actionLabel="SIGN IN / CREATE ACCOUNT"
          onAction={() => openAuthModal('Sign in to access your shopping cart.')}
        />
      ) : cart.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="Your cart is empty"
          description="Start exploring our collection of precision 3D-printed decor, figurines, and personalized gifts."
          actionLabel="SHOP NOW"
          actionTo="/shop"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {cart.map((item) => (
              <CartItem
                key={item.id}
                item={item}
                onUpdateQty={updateCartQuantity}
                onRemove={removeFromCart}
                onSaveForLater={saveItemForLater}
              />
            ))}
          </div>

          <div className="lg:col-span-4">
            <PriceSummaryCard
              summary={cartSummary}
              ctaLabel="PROCEED TO CHECKOUT"
              onCtaClick={() => navigate('/checkout')}
            />
          </div>
        </div>
      )}

      {/* Saved For Later Section */}
      {savedForLater.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-[#E6E2D8]">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#9E7722]" />
            <h2 className="text-lg font-bold text-[#111111]">
              Saved for later ({savedForLater.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedForLater.map((saved) => (
              <div
                key={saved.id}
                className="bg-white border border-[#E6E2D8] rounded-xl p-4 flex gap-3.5 items-center"
              >
                <img
                  src={saved.product.images[0]}
                  alt={saved.product.name}
                  className="w-16 h-16 rounded-lg object-cover bg-[#FAF9F6] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/product/${saved.product.slug}`}
                    className="text-sm font-bold text-[#111111] line-clamp-1 hover:text-[#9E7722]"
                  >
                    {saved.product.name}
                  </Link>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {saved.selectedSize} • {saved.selectedColor}
                  </p>
                  <p className="text-sm font-extrabold text-[#111111] mt-1">
                    {formatINR(saved.product.price)}
                  </p>
                  <div className="flex items-center gap-3 mt-2">
                    <button
                      type="button"
                      onClick={() => moveSavedToCart(saved.id)}
                      className="text-xs font-bold text-[#9E7722] hover:underline cursor-pointer"
                    >
                      Move to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSavedItem(saved.id)}
                      className="text-xs text-zinc-400 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recommended Products Underneath */}
      {recommended.length > 0 && (
        <section className="space-y-5 pt-6 border-t border-zinc-100">
          <div className="flex items-center gap-2">
            <span className="w-5 h-[2px] gold-metallic-bg rounded-full" />
            <h2 className="text-xl font-bold text-[#111111]">Recommended for you</h2>
          </div>
          <ProductGrid products={recommended} />
        </section>
      )}
    </div>
  );
};
