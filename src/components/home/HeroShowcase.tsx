import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  spotlightLabel: string;
  spotlightTitle: string;
  to: string;
}

interface HeroShowcaseProps {
  slides: HeroSlide[];
  autoPlayMs?: number;
}

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  slides,
  autoPlayMs = 5500,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const total = slides.length;

  useEffect(() => {
    if (total <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [total, autoPlayMs]);

  if (total === 0) {
    return (
      <div className="relative rounded-2xl overflow-hidden bg-[#FAF9F6] border border-[#E6E2D8] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.14)] aspect-[4/3]">
        <img
          src="/images/hero-showcase.jpg"
          alt="Print Zilla 3D printed studio showcase"
          className="w-full h-full object-cover"
        />
        <Link
          to="/shop"
          className="absolute bottom-4 left-4 right-4 sm:right-auto sm:min-w-[270px] sm:max-w-xs z-20 bg-white/95 backdrop-blur-md border border-[#E6E2D8] hover:border-[#C69A3B] rounded-xl p-3 flex items-center justify-between gap-3 shadow-lg transition"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9E7722]">
              Live 3D Print Catalog
            </p>
            <p className="text-xs font-bold text-[#111111] truncate">
              Explore Ready-to-Print Designs
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-[#111111] text-[#EAD28B] flex items-center justify-center shrink-0">
            <ArrowRight className="w-4 h-4" />
          </span>
        </Link>
      </div>
    );
  }

  const current = slides[activeIndex] ?? slides[0];

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden bg-[#FAF9F6] border border-[#E6E2D8] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.14)] group">
        {/* Crossfading Slides */}
        <div className="relative w-full aspect-[4/3]">
          {slides.map((slide, idx) => (
            <img
              key={slide.id}
              src={slide.image}
              alt={slide.alt}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
                idx === activeIndex ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            />
          ))}
        </div>

        {/* Top-Right Slide Counter */}
        {total > 1 && (
          <div className="absolute top-3.5 right-3.5 z-20 bg-white/95 backdrop-blur-md border border-[#E6E2D8] rounded-full px-3 py-1 shadow-xs">
            <span className="text-[11px] font-bold text-[#111111]">
              {activeIndex + 1} / {total}
            </span>
          </div>
        )}

        {/* Left / Right Navigation Arrows */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous showcase image"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 backdrop-blur-md border border-[#E6E2D8] text-[#111111] flex items-center justify-center shadow-md hover:border-[#C69A3B] hover:bg-white transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next showcase image"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 backdrop-blur-md border border-[#E6E2D8] text-[#111111] flex items-center justify-center shadow-md hover:border-[#C69A3B] hover:bg-white transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Floating Dynamic Studio Spotlight Callout */}
        <Link
          to={current.to}
          className="absolute bottom-4 left-4 right-4 sm:right-auto sm:min-w-[270px] sm:max-w-xs z-20 bg-white/95 backdrop-blur-md border border-[#E6E2D8] hover:border-[#C69A3B] rounded-xl p-3 flex items-center justify-between gap-3 shadow-lg transition"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9E7722]">
              {current.spotlightLabel}
            </p>
            <p className="text-xs font-bold text-[#111111] truncate">
              {current.spotlightTitle}
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-[#111111] text-[#EAD28B] flex items-center justify-center shrink-0">
            <ArrowRight className="w-4 h-4" />
          </span>
        </Link>
      </div>

      {/* Clickable Thumbnail & Progress Dots Switcher */}
      {total > 1 && (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            {slides.map((slide, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View slide ${idx + 1}: ${slide.spotlightTitle}`}
                  className={`relative w-14 h-10 rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                    active
                      ? 'border-[#C69A3B] ring-2 ring-[#C69A3B]/20 scale-105'
                      : 'border-[#E6E2D8] opacity-70 hover:opacity-100 hover:border-zinc-400'
                  }`}
                >
                  <img
                    src={slide.image}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Jump to slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex
                    ? 'w-6 gold-metallic-bg'
                    : 'w-1.5 bg-zinc-300 hover:bg-zinc-400'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
