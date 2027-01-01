import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  spotlightLabel: string;
  spotlightTitle: string;
  to: string;
  priceInr?: number;
}

interface HeroShowcaseProps {
  slides: HeroSlide[];
  autoPlayMs?: number;
  onSlideChange?: (slide: HeroSlide, index: number) => void;
}

const FEATHER_MASK_STYLE: React.CSSProperties = {
  maskImage:
    'linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 8%, #000 92%, transparent 100%)',
  WebkitMaskImage:
    'linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 8%, #000 92%, transparent 100%)',
  maskComposite: 'intersect',
  WebkitMaskComposite: 'source-in',
};

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  slides,
  autoPlayMs = 5000,
  onSlideChange,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const total = slides.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;
  const current = slides[safeIndex];

  useEffect(() => {
    if (total <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [total, autoPlayMs]);

  useEffect(() => {
    if (current && onSlideChange) {
      onSlideChange(current, safeIndex);
    }
  }, [current, safeIndex, onSlideChange]);

  if (total === 0) {
    return (
      <div className="relative mx-auto w-full max-w-[540px] select-none">
        <Link
          to="/shop"
          className="block relative w-full aspect-[4/3] rounded-[32px] overflow-hidden"
          style={FEATHER_MASK_STYLE}
        >
          <img
            src="/images/hero-showcase.jpg"
            alt="Printora 3D printed studio showcase"
            className="w-full h-full object-cover"
          />
        </Link>
        <div
          aria-hidden="true"
          className="mx-auto -mt-2 h-5 w-[72%] rounded-full bg-[#111111]/16 blur-xl pointer-events-none"
        />
      </div>
    );
  }

  const goPrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const goNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % total);
  };

  return (
    <div className="relative mx-auto w-full max-w-[540px] select-none">
      {/* Crisp Full-Visibility Model Stage with Soft Outer-Rim Blend */}
      <div className="relative group">
        <Link
          to={current.to}
          className="block relative w-full aspect-[4/3] rounded-[32px] overflow-hidden"
          style={FEATHER_MASK_STYLE}
        >
          {slides.map((slide, idx) => (
            <img
              key={slide.id}
              src={slide.image}
              alt={slide.alt}
              className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                idx === safeIndex
                  ? 'opacity-100 scale-100 z-10'
                  : 'opacity-0 scale-[1.02] z-0 pointer-events-none'
              }`}
            />
          ))}
        </Link>

        {/* Subtle Hover Navigation Controls */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous showcase model"
              className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 backdrop-blur-md border border-[#111111]/10 text-[#111111] flex items-center justify-center shadow-sm opacity-80 lg:opacity-0 lg:group-hover:opacity-100 hover:border-[#C69A3B] hover:bg-white transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next showcase model"
              className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 backdrop-blur-md border border-[#111111]/10 text-[#111111] flex items-center justify-center shadow-sm opacity-80 lg:opacity-0 lg:group-hover:opacity-100 hover:border-[#C69A3B] hover:bg-white transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Soft Studio Contact Shadow Beneath Model */}
      <div
        aria-hidden="true"
        className="mx-auto -mt-2 h-4 w-[68%] rounded-full bg-[#111111]/16 blur-xl pointer-events-none"
      />

      {/* Minimal Bottom-Center Pagination Dots */}
      {total > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`View slide ${idx + 1}: ${slide.spotlightTitle}`}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  active
                    ? 'w-6 bg-[#111111]'
                    : 'w-2 bg-[#111111]/25 hover:bg-[#9E7722]'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
