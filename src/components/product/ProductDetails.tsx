import React, { useState } from 'react';
import {
  Check,
  Heart,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import type { Product } from '../../types';
import { PriceDisplay } from '../common/PriceDisplay';
import { RatingStars } from '../common/RatingStars';
import { ProductAttributionCard } from './ProductAttributionCard';

interface ProductDetailsProps {
  product: Product;
}

export const ProductDetails: React.FC<ProductDetailsProps> = ({ product }) => {
  const [selectedSize, setSelectedSize] = useState(product.sizes[0] ?? 'Standard');
  const [selectedColor, setSelectedColor] = useState(
    product.colors[0]?.name ?? 'Default'
  );
  const [quantity, setQuantity] = useState(1);
  const [customNote, setCustomNote] = useState('');
  const { addToCart, isWishlisted, toggleWishlist } = useStore();
  const navigate = useNavigate();

  const wishlisted = isWishlisted(product.id);

  const activeVariant =
    product.variantOptions?.find(
      (v) => v.sizeLabel === selectedSize && v.colorName === selectedColor
    ) ?? product.variantOptions?.find((v) => v.sizeLabel === selectedSize);

  const displayPrice = activeVariant?.price ?? product.price;
  const displayOriginalPrice =
    activeVariant && activeVariant.price !== product.price && product.price > 0
      ? Math.round((activeVariant.price / product.price) * product.originalPrice)
      : product.originalPrice;

  const handleAdd = () => {
    addToCart(
      activeVariant ? { ...product, price: displayPrice, originalPrice: displayOriginalPrice } : product,
      {
        size: selectedSize,
        color: selectedColor,
        customNote: product.customizable ? customNote : undefined,
        quantity,
      }
    );
  };

  const handleBuyNow = () => {
    const added = addToCart(
      activeVariant ? { ...product, price: displayPrice, originalPrice: displayOriginalPrice } : product,
      {
        size: selectedSize,
        color: selectedColor,
        customNote: product.customizable ? customNote : undefined,
        quantity,
      }
    );
    if (added) {
      navigate('/checkout');
    }
  };

  return (
    <div className="space-y-6">
      {/* Badges & Category */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-widest text-[#9E7722]">
          {product.categoryName}
        </span>
        {product.badges.map((b) => (
          <span
            key={b}
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#111111] text-[#EAD28B]"
          >
            {b}
          </span>
        ))}
      </div>

      {/* Title & Rating */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
          {product.name}
        </h1>
        <p className="text-sm sm:text-base text-zinc-600 mt-2">{product.shortDescription}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <RatingStars rating={product.rating} reviewCount={product.reviewCount} size="md" />
          {typeof product.externalPrintsCount === 'number' && product.externalPrintsCount > 0 && (
            <span className="text-xs text-zinc-500">
              {product.externalPrintsCount.toLocaleString('en-IN')} community prints
            </span>
          )}
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
            {product.inStock ? `In Stock (${product.stockCount} ready)` : 'Made to Order'}
          </span>
        </div>
      </div>

      {/* Pricing */}
      <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
        <PriceDisplay
          price={displayPrice}
          originalPrice={displayOriginalPrice}
          discountPercent={product.discountPercent}
          size="lg"
        />
        <p className="text-xs text-zinc-500 mt-1">
          Inclusive of all taxes • Free delivery on orders above ₹999
        </p>
      </div>

      {/* Choose Size */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Choose Size
          </span>
          <span className="text-xs text-zinc-500">{selectedSize}</span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {product.sizes.map((size) => {
            const active = selectedSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                  active
                    ? 'border-[#C69A3B] bg-[#111111] text-[#EAD28B] shadow-xs'
                    : 'border-[#E6E2D8] bg-white text-[#111111] hover:border-[#C69A3B]'
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Choose Color */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Choose Color
          </span>
          <span className="text-xs text-zinc-600 font-medium">{selectedColor}</span>
        </div>
        <div className="flex flex-wrap gap-3">
          {product.colors.map((color) => {
            const active = selectedColor === color.name;
            return (
              <button
                key={color.name}
                type="button"
                onClick={() => setSelectedColor(color.name)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'border-[#C69A3B] bg-[#FAF3DE]/60 text-[#111111] ring-1 ring-[#C69A3B]'
                    : 'border-[#E6E2D8] bg-white text-zinc-700 hover:border-zinc-400'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full border border-zinc-300 shrink-0"
                  style={{ backgroundColor: color.hex }}
                />
                {color.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Personalization Field if Customizable */}
      {product.customizable && (
        <div className="p-4 rounded-xl bg-[#FAF3DE]/40 border border-[#DFC067] space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8E6919]">
            <Sparkles className="w-3.5 h-3.5" />
            Personalization Details (Optional)
          </label>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder={product.customizationHint ?? 'Enter name, date, or custom note'}
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
          />
        </div>
      )}

      {/* Quantity + CTA Buttons */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center gap-4">
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Quantity
          </span>
          <div className="inline-flex items-center border border-[#E6E2D8] rounded-lg bg-white">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-9 h-9 flex items-center justify-center hover:bg-zinc-50 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-10 text-center text-sm font-bold">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(10, q + 1))}
              aria-label="Increase quantity"
              className="w-9 h-9 flex items-center justify-center hover:bg-zinc-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
          <button
            type="button"
            onClick={handleAdd}
            className="sm:col-span-5 h-12 rounded-xl border border-[#111111] bg-white text-[#111111] font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 hover:bg-[#FAF9F6] transition cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            ADD TO CART
          </button>

          <button
            type="button"
            onClick={handleBuyNow}
            className="sm:col-span-5 h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            BUY NOW
          </button>

          <button
            type="button"
            onClick={() => toggleWishlist(product)}
            aria-label="Toggle wishlist"
            className={`sm:col-span-2 h-12 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              wishlisted
                ? 'border-[#C69A3B] bg-[#FAF3DE] text-[#9E7722]'
                : 'border-[#E6E2D8] bg-white text-zinc-700 hover:border-[#C69A3B]'
            }`}
          >
            <Heart className={`w-5 h-5 ${wishlisted ? 'fill-[#C69A3B]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Trust & Delivery Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-zinc-100">
        <div className="flex items-center gap-2.5 text-xs text-zinc-700">
          <ShieldCheck className="w-4 h-4 text-[#C69A3B] shrink-0" />
          <span>Premium 50μm Quality</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-zinc-700">
          <PackageCheck className="w-4 h-4 text-[#C69A3B] shrink-0" />
          <span>Foam-Cradled Packaging</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-zinc-700">
          <Truck className="w-4 h-4 text-[#C69A3B] shrink-0" />
          <span>Est. {product.deliveryDays}</span>
        </div>
      </div>

      {/* Quick Spec Summary */}
      <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-3.5">
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Material:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.material}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Weight:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.weight}</span>
        </div>
        <div className="flex items-center gap-1.5 col-span-2">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Dimensions:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.dimensions}</span>
        </div>
      </div>

      {/* Attribution & Commercial Print Disclosure */}
      <ProductAttributionCard
        attribution={product.attribution}
        productName={product.name}
      />
    </div>
  );
};
