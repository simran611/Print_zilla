import React, { useEffect, useState } from 'react';
import { Bookmark, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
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
    updateCartQuantity,
    removeFromCart,
    saveItemForLater,
    moveSavedToCart,
    removeSavedItem,
    appliedCoupon,
    applyCouponCode,
    clearCouponCode,
    pushToast,
  } = useStore();
  const navigate = useNavigate();
  const [recommended, setRecommended] = useState<Product[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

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

      {cart.length === 0 ? (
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

          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#E6E2D8] rounded-xl p-4 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-600 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#9E7722]" />
                Apply Promo Code
              </p>
              {appliedCoupon ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF3DE] border border-[#DFC067] text-xs font-bold text-[#8E6919]">
                  <span>
                    {appliedCoupon.code} (−₹{appliedCoupon.discountInr})
                  </span>
                  <button
                    type="button"
                    onClick={clearCouponCode}
                    className="p-0.5 hover:text-black cursor-pointer"
                    aria-label="Remove coupon"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Try WELCOME10 or PRINT100"
                    className="flex-1 h-9 px-3 rounded-lg border border-[#E6E2D8] text-xs font-bold uppercase"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon || !couponInput.trim()}
                    onClick={async () => {
                      setApplyingCoupon(true);
                      try {
                        await applyCouponCode(couponInput);
                        setCouponInput('');
                      } catch (err) {
                        pushToast({
                          title: 'Coupon invalid',
                          description: err instanceof Error ? err.message : 'Check code and try again',
                          variant: 'error',
                        });
                      } finally {
                        setApplyingCoupon(false);
                      }
                    }}
                    className="px-3.5 h-9 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {applyingCoupon ? '...' : 'Apply'}
                  </button>
                </div>
              )}
            </div>

            <PriceSummaryCard
              summary={cartSummary}
              coupon={appliedCoupon}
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
