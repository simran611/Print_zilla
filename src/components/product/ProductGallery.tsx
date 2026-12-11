import React, { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { ProductMediaImage } from '../common/ProductMediaImage';

interface ProductGalleryProps {
  images: string[];
  fallbackImage?: string;
  productName: string;
}

export const ProductGallery: React.FC<ProductGalleryProps> = ({
  images,
  fallbackImage,
  productName,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const safeIndex = selectedIndex < images.length ? selectedIndex : 0;
  const activeImage = images[safeIndex];
  const hasImage = Boolean(activeImage?.trim());

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasImage) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setOrigin({ x, y });
  };

  return (
    <div className="space-y-4">
      <div
        className={`relative aspect-square w-full rounded-2xl bg-[#FAF9F6] border border-[#E6E2D8] p-3 overflow-hidden group ${
          hasImage ? 'cursor-zoom-in' : ''
        }`}
        onMouseEnter={() => hasImage && setZoomed(true)}
        onMouseLeave={() => setZoomed(false)}
        onMouseMove={handleMouseMove}
        onClick={() => hasImage && setZoomed((z) => !z)}
      >
        <ProductMediaImage
          src={activeImage}
          fallbackSrc={safeIndex === 0 ? fallbackImage : undefined}
          alt={`${productName} view ${safeIndex + 1}`}
          loading="eager"
          debugContext={`product-gallery-main:${productName}`}
          className="transition-transform duration-300 ease-out"
          style={
            hasImage
              ? {
                  transform: zoomed ? 'scale(1.65)' : 'scale(1)',
                  transformOrigin: `${origin.x}% ${origin.y}%`,
                }
              : undefined
          }
        />
        {hasImage && (
          <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-white/90 border border-[#E6E2D8] text-[11px] font-medium text-zinc-700 inline-flex items-center gap-1.5 pointer-events-none">
            <ZoomIn className="w-3.5 h-3.5 text-[#9E7722]" />
            {zoomed ? 'Zoomed' : 'Hover or tap to zoom'}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
          {images.map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              aria-pressed={safeIndex === idx}
              onClick={() => setSelectedIndex(idx)}
              className={`aspect-square rounded-xl overflow-hidden bg-[#FAF9F6] p-1.5 border-2 transition cursor-pointer ${
                safeIndex === idx
                  ? 'border-[#C69A3B] ring-2 ring-[#C69A3B]/20'
                  : 'border-[#E6E2D8] hover:border-zinc-400'
              }`}
            >
              <ProductMediaImage
                src={img}
                fallbackSrc={idx === 0 ? fallbackImage : undefined}
                alt={`${productName} thumbnail ${idx + 1}`}
                debugContext={`product-gallery-thumb:${productName}:${idx}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
