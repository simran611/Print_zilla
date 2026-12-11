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
import { formatINR } from '../../utils/format';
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
  const [customWeightInput, setCustomWeightInput] = useState('');
  const [customNote, setCustomNote] = useState('');
  const { addToCart, isWishlisted, toggleWishlist } = useStore();
  const navigate = useNavigate();

  const wishlisted = isWishlisted(product.id);
  const ratePerGram = product.pricePerGramInr ?? 5;

  const activeVariant =
    product.variantOptions?.find(
      (v) => v.sizeLabel === selectedSize && v.colorName === selectedColor
    ) ?? product.variantOptions?.find((v) => v.sizeLabel === selectedSize);

  const parsedCustomWeight = Number.parseInt(customWeightInput.trim(), 10);
  const validCustomWeight =
    Number.isFinite(parsedCustomWeight) && parsedCustomWeight >= 5 && parsedCustomWeight <= 5000
      ? parsedCustomWeight
      : undefined;

  const displayPrice = validCustomWeight
    ? validCustomWeight * ratePerGram
    : activeVariant?.price ?? product.price;
  const displayOriginalPrice =
    validCustomWeight
      ? Math.round(displayPrice * 1.25)
      : activeVariant && activeVariant.price !== product.price && product.price > 0
      ? Math.round((activeVariant.price / product.price) * product.originalPrice)
      : product.originalPrice;

  const effectiveDisplayWeightG =
    validCustomWeight ?? activeVariant?.estimatedFilamentG ?? product.weightGrams ?? null;
  const isOptionAvailable =
    product.inStock && (validCustomWeight ? true : activeVariant?.inStock ?? true);

  const handleAdd = () => {
    if (!isOptionAvailable) return;
    addToCart(
      activeVariant || validCustomWeight
        ? { ...product, price: displayPrice, originalPrice: displayOriginalPrice }
        : product,
      {
        size: selectedSize,
        color: selectedColor,
        customWeightGrams: validCustomWeight,
        customNote: customNote.trim() || undefined,
        quantity,
      }
    );
  };

  const handleBuyNow = () => {
    if (!isOptionAvailable) return;
    const added = addToCart(
      activeVariant || validCustomWeight
        ? { ...product, price: displayPrice, originalPrice: displayOriginalPrice }
        : product,
      {
        size: selectedSize,
        color: selectedColor,
        customWeightGrams: validCustomWeight,
        customNote: customNote.trim() || undefined,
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
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded border ${
              isOptionAvailable
                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                : 'text-red-700 bg-red-50 border-red-200'
            }`}
          >
            {isOptionAvailable
              ? `Available (${product.stockCount} ready)`
              : 'Not Available (Out of Stock)'}
          </span>
        </div>
      </div>

      {/* Pricing */}
      <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
        <PriceDisplay
          price={displayPrice}
          originalPrice={displayOriginalPrice}
          discountPercent={validCustomWeight ? 0 : product.discountPercent}
          size="lg"
        />
        <p className="text-xs text-zinc-500 mt-1">
          {product.isAutoPriced === false && !validCustomWeight
            ? `Custom studio pricing${effectiveDisplayWeightG ? ` (${Math.round(effectiveDisplayWeightG)}g = ${formatINR(displayPrice)})` : ''}`
            : `Weight-based pricing: ${formatINR(ratePerGram)}/gm${effectiveDisplayWeightG ? ` (${Math.round(effectiveDisplayWeightG)}g = ${formatINR(displayPrice)})` : ''}`}
          {' '}• Inclusive of all taxes
        </p>
      </div>

      {/* Choose Weight / Size Option */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Choose Weight / Size Option
          </span>
          <span className="text-xs text-zinc-500">
            {validCustomWeight ? `${validCustomWeight}g (Custom)` : selectedSize}
          </span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {product.sizes.map((size) => {
            const matchedVar =
              product.variantOptions?.find(
                (v) => v.sizeLabel === size && v.colorName === selectedColor
              ) ?? product.variantOptions?.find((v) => v.sizeLabel === size);
            const variantAvailable = product.inStock && (matchedVar?.inStock ?? true);
            const active = !validCustomWeight && selectedSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => {
                  setCustomWeightInput('');
                  setSelectedSize(size);
                }}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  !variantAvailable
                    ? 'border-zinc-200 bg-zinc-100 text-zinc-400 line-through'
                    : active
                    ? 'border-[#C69A3B] bg-[#111111] text-[#EAD28B] shadow-xs'
                    : 'border-[#E6E2D8] bg-white text-[#111111] hover:border-[#C69A3B]'
                }`}
              >
                <span>{size}</span>
                {matchedVar && (
                  <span
                    className={
                      !variantAvailable
                        ? 'text-zinc-400 font-semibold'
                        : active
                        ? 'text-[#EAD28B]/90 font-bold'
                        : 'text-[#9E7722] font-bold'
                    }
                  >
                    • {formatINR(matchedVar.price)}
                  </span>
                )}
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

      {/* Additional Note & Custom Weight (Always available on every product) */}
      <div className="p-4 rounded-xl bg-[#FAF3DE]/40 border border-[#DFC067] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8E6919]">
            <Sparkles className="w-3.5 h-3.5" />
            Additional Note &amp; Custom Weight (Optional)
          </label>
          <span className="text-[11px] font-semibold text-[#8E6919]">
            {formatINR(ratePerGram)} / gram
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
          <div>
            <input
              type="number"
              min={5}
              max={5000}
              value={customWeightInput}
              onChange={(e) => setCustomWeightInput(e.target.value)}
              placeholder="Custom weight (gm)"
              className="w-full h-10 px-3 rounded-lg bg-white border border-[#E6E2D8] text-sm font-semibold focus:outline-none focus:border-[#C69A3B]"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder={
                product.customizationHint ??
                'Add custom height, dimensions, weight, color, or print instructions...'
              }
              className="w-full h-10 px-3 rounded-lg bg-white border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
            />
          </div>
        </div>

        {validCustomWeight && (
          <p className="text-xs font-semibold text-[#8E6919]">
            Custom weight selected: {validCustomWeight}g × {formatINR(ratePerGram)}/gm ={' '}
            {formatINR(validCustomWeight * ratePerGram)}
          </p>
        )}
      </div>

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
            disabled={!isOptionAvailable}
            onClick={handleAdd}
            className="sm:col-span-5 h-12 rounded-xl border border-[#111111] bg-white text-[#111111] font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2 hover:bg-[#FAF9F6] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-4 h-4" />
            {isOptionAvailable ? 'ADD TO CART' : 'NOT AVAILABLE'}
          </button>

          <button
            type="button"
            disabled={!isOptionAvailable}
            onClick={handleBuyNow}
            className="sm:col-span-5 h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Zap className="w-4 h-4" />
            {isOptionAvailable ? 'BUY NOW' : 'OUT OF STOCK'}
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl p-3.5">
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Material:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.material}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Weight:</span>
          <span className="font-semibold text-[#111111]">
            {effectiveDisplayWeightG ? `${Math.round(effectiveDisplayWeightG)} g` : product.specifications.weight}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Size / Height:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.dimensions}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-[#9E7722]" />
          <span className="text-zinc-500">Nozzle / Layer:</span>
          <span className="font-semibold text-[#111111]">{product.specifications.layerResolution}</span>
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
