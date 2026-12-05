import React from 'react';
import { Bookmark, Minus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CartItem as CartItemType } from '../../types';
import { formatINR } from '../../utils/format';

interface CartItemProps {
  item: CartItemType;
  onUpdateQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onSaveForLater: (id: string) => void;
}

export const CartItem: React.FC<CartItemProps> = ({
  item,
  onUpdateQty,
  onRemove,
  onSaveForLater,
}) => {
  const { product } = item;

  return (
    <div className="bg-white border border-[#E6E2D8] rounded-xl p-4 flex gap-4 transition hover:border-[#C69A3B]/60">
      <Link
        to={`/product/${product.slug}`}
        className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg bg-[#FAF9F6] border border-zinc-100 overflow-hidden shrink-0"
      >
        <img
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-cover"
        />
      </Link>

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={`/product/${product.slug}`}
              className="text-sm sm:text-base font-bold text-[#111111] hover:text-[#9E7722] transition line-clamp-1"
            >
              {product.name}
            </Link>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-zinc-500">
              <span>Size: <strong className="text-[#111111]">{item.selectedSize}</strong></span>
              <span>•</span>
              <span>Color: <strong className="text-[#111111]">{item.selectedColor}</strong></span>
            </div>
            {item.customNote && (
              <p className="mt-1 text-xs text-[#8E6919] bg-[#FAF3DE] inline-block px-2 py-0.5 rounded">
                Custom Note: &ldquo;{item.customNote}&rdquo;
              </p>
            )}
          </div>

          <div className="text-left sm:text-right shrink-0">
            <p className="text-base font-extrabold text-[#111111]">
              {formatINR(product.price * item.quantity)}
            </p>
            {product.originalPrice > product.price && (
              <p className="text-xs text-zinc-400 line-through">
                {formatINR(product.originalPrice * item.quantity)}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
          {/* Quantity Stepper */}
          <div className="inline-flex items-center border border-[#E6E2D8] rounded-lg bg-[#FAF9F6]">
            <button
              type="button"
              onClick={() => onUpdateQty(item.id, item.quantity - 1)}
              aria-label="Decrease quantity"
              className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-l-lg cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-9 text-center text-xs font-bold">{item.quantity}</span>
            <button
              type="button"
              onClick={() => onUpdateQty(item.id, item.quantity + 1)}
              aria-label="Increase quantity"
              className="w-8 h-8 flex items-center justify-center hover:bg-white rounded-r-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onSaveForLater(item.id)}
              className="inline-flex items-center gap-1.5 text-zinc-600 hover:text-[#9E7722] transition cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save for later
            </button>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="inline-flex items-center gap-1 text-zinc-500 hover:text-red-600 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
