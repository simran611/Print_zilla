import React, { useState } from 'react';
import { Box } from 'lucide-react';

interface ProductMediaImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  style?: React.CSSProperties;
  debugContext?: string;
}

export const ProductMediaImage: React.FC<ProductMediaImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
  loading = 'lazy',
  style,
  debugContext,
}) => {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedPrimary, setFailedPrimary] = useState<string | null>(null);
  const [failedFallback, setFailedFallback] = useState<string | null>(null);

  const primaryClean = src?.trim() ?? '';
  const fallbackClean = fallbackSrc?.trim() ?? '';
  const usingFallback = Boolean(primaryClean && failedPrimary === primaryClean && fallbackClean);
  const cleanSrc = usingFallback ? fallbackClean : primaryClean;
  const hasError = usingFallback
    ? failedFallback === fallbackClean
    : Boolean(primaryClean) && failedPrimary === primaryClean && !fallbackClean;
  const isLoaded = Boolean(cleanSrc) && loadedSrc === cleanSrc;

  if (!cleanSrc || hasError) {
    return (
      <div
        role="img"
        aria-label={`${alt} — studio preview placeholder`}
        className="w-full h-full flex flex-col items-center justify-center bg-[#FAF9F6] text-center px-4 select-none"
      >
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#E6E2D8] flex items-center justify-center shadow-2xs mb-2.5">
          <Box className="w-6 h-6 text-[#9E7722]" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#111111]">
          Print Zilla Studio
        </span>
        <span className="text-[11px] text-zinc-500 mt-0.5">
          {hasError ? 'Image Unavailable' : 'Studio Photography Pending'}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF9F6] animate-pulse"
        >
          <Box className="w-6 h-6 text-[#C69A3B]/60" />
        </div>
      )}
      <img
        src={cleanSrc}
        alt={alt}
        loading={loading}
        fetchPriority={loading === 'eager' ? 'high' : undefined}
        decoding="async"
        referrerPolicy="no-referrer"
        style={style}
        onLoad={() => setLoadedSrc(cleanSrc)}
        onError={(e) => {
          console.error('[PrintZilla] Product image failed to load', {
            src: cleanSrc,
            alt,
            context: debugContext ?? 'storefront',
            currentSrc: e.currentTarget.currentSrc,
          });
          if (usingFallback) {
            setFailedFallback(cleanSrc);
          } else {
            setFailedPrimary(primaryClean);
          }
        }}
        className={`w-full h-full object-contain transition-opacity duration-200 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
};
