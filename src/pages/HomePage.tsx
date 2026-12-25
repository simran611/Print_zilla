import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Layers,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState } from '../components/common/EmptyState';
import { ProductCardSkeleton } from '../components/common/Skeletons';
import { HeroShowcase, type HeroSlide } from '../components/home/HeroShowcase';
import { CategoryCard } from '../components/product/CategoryCard';
import { ProductGrid } from '../components/product/ProductGrid';
import { productService, type HomeCatalogResponse } from '../services/productService';
import type { Product } from '../types';

export const HomePage: React.FC = () => {
  const initialHome = React.useMemo(() => productService.getInitialHomeData(), []);
  const [homeData, setHomeData] = useState<HomeCatalogResponse>(initialHome);
  const [exploreProducts, setExploreProducts] = useState<Product[]>(
    () => initialHome.explore?.items ?? []
  );
  const [totalProducts, setTotalProducts] = useState<number>(
    () => initialHome.explore?.total ?? initialHome.explore?.items.length ?? 0
  );
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHome = useCallback(async (signal?: AbortSignal, showLoader = false) => {
    if (showLoader) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await productService.getHomeData(signal);
      if (signal?.aborted) return;

      const prodPage =
        data.explore ??
        (await productService.queryProducts({ limit: 24, page: 1, sort: 'popular' }, signal));

      if (!signal?.aborted) {
        setHomeData(data);
        setExploreProducts(prodPage.items);
        setTotalProducts(prodPage.total);
        setPage(1);
        setLoading(false);
      }
    } catch (err) {
      if (!signal?.aborted) {
        if (showLoader) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to connect to Print Zilla catalog service.'
          );
        }
        setLoading(false);
      }
    }
  }, []);

  const handleLoadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const next = await productService.queryProducts({
        limit: 24,
        page: nextPage,
        sort: 'popular',
      });
      setExploreProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...next.items.filter((p) => !seen.has(p.id))];
      });
      setTotalProducts(next.total);
      setPage(nextPage);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadHome(controller.signal);
    return () => controller.abort();
  }, [loadHome]);

  const categories = homeData?.categories ?? [];
  const totalCatalogCount = totalProducts || exploreProducts.length;
  const heroSlides: HeroSlide[] = React.useMemo(() => {
    const candidates = [
      ...(homeData?.sections.trending ?? []),
      ...exploreProducts,
      ...(homeData?.sections.bestsellers ?? []),
      ...(homeData?.sections.newArrivals ?? []),
    ];
    const seen = new Set<string>();
    const slides: HeroSlide[] = [
      {
        id: 'studio-hero',
        image: '/images/hero-showcase.jpg',
        alt: 'Print Zilla 3D printed studio showcase',
        spotlightLabel: 'Live 3D Print Catalog',
        spotlightTitle: 'Explore Ready-to-Print Designs',
        to: '/shop',
      },
    ];
    for (const product of candidates) {
      if (seen.has(product.id) || !product.images[0]) continue;
      seen.add(product.id);
      slides.push({
        id: product.id,
        image: product.images[0],
        alt: product.name,
        spotlightLabel: product.categoryName,
        spotlightTitle: product.name,
        to: `/product/${product.slug}`,
      });
      if (slides.length >= 4) break;
    }
    return slides;
  }, [homeData, exploreProducts]);

  return (
    <div className="bg-white">
      {/* 1. LUXURY ECOMMERCE HERO SECTION */}
      <section className="relative bg-gradient-to-b from-[#FAF9F6] via-white to-white border-b border-[#E6E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#DFC067] shadow-2xs">
                <span className="w-2 h-2 rounded-full gold-metallic-bg" />
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8E6919]">
                  Curated 3D-Printed Atelier &amp; Marketplace
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-[#111111] tracking-tight leading-[1.08]">
                Bring Imagination{' '}
                <span className="font-editorial italic font-semibold gold-metallic-text">
                  to Life
                </span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
                Premium 3D printed designs, personalized creations and unique products made for
                you. Crafted at 50-micron precision in luxury matte, resin, and metallic silk
                finishes.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                <Link
                  to="/shop"
                  className="h-12 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2"
                >
                  SHOP NOW
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/custom-printing"
                  className="h-12 px-7 rounded-xl gold-outline-btn font-bold text-sm tracking-wide inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-[#C69A3B]" />
                  CUSTOMIZE YOUR PRINT
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#E6E2D8] max-w-md">
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#111111]">
                    {categories.length > 0 ? categories.length : 13}
                  </p>
                  <p className="text-[11px] text-zinc-500">Curated Categories</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#111111]">50 μm</p>
                  <p className="text-[11px] text-zinc-500">Studio Precision</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#111111]">MakerWorld</p>
                  <p className="text-[11px] text-zinc-500">Auto-Synced Catalogue</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroShowcase slides={heroSlides} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. EXPLORE CATEGORIES (FULL-LEFT VERTICAL SCROLLABLE SIDEBAR) + EXPLORE PRODUCTS (RIGHT SCROLLABLE GRID) */}
      <section className="py-8 sm:py-10 border-b border-zinc-100">
        <div className="w-full px-3 sm:px-5 lg:px-6">
          <div className="flex flex-col lg:flex-row lg:items-start gap-5 lg:gap-6">
            {/* Left Vertical Categories Sidebar (independent scroll pane on desktop) */}
            <aside className="w-full lg:w-[290px] xl:w-[320px] shrink-0 lg:sticky lg:top-24 lg:h-[calc(100vh-7rem)] lg:flex lg:flex-col bg-white border border-[#E6E2D8] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4] shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-[2px] gold-metallic-bg rounded-full" />
                    <h2 className="text-base sm:text-lg font-bold text-[#111111] tracking-tight">
                      Explore Categories
                    </h2>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Browse curated collections across decor, collectibles, lighting, and custom gifts.
                  </p>
                </div>
              </div>

              <div className="mt-3 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
                {loading ? (
                  <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="bg-zinc-100 animate-pulse rounded-xl h-16"
                      />
                    ))}
                  </div>
                ) : error ? (
                  <ErrorState
                    title="Catalog Unavailable"
                    message={error}
                    onRetry={() => void loadHome(undefined, true)}
                  />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                    {categories.map((cat) => (
                      <CategoryCard key={cat.id} category={cat} variant="sidebar" />
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-[#EFECE4] shrink-0">
                <Link
                  to="/shop"
                  className="w-full inline-flex items-center justify-between text-xs font-bold text-[#111111] hover:text-[#9E7722] transition"
                >
                  <span>All Categories</span>
                  <ArrowRight className="w-4 h-4 text-[#C69A3B]" />
                </Link>
              </div>
            </aside>

            {/* Right Main Catalog Area: Explore Products (independent scroll pane on desktop) */}
            <div className="flex-1 min-w-0 lg:h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-2">
              {loading && (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <ProductCardSkeleton key={i} />
                  ))}
                </div>
              )}

              {!loading && !error && totalCatalogCount === 0 && (
                <EmptyState
                  icon={<Layers className="w-6 h-6" />}
                  title="No 3D designs synced yet"
                  description="Your PostgreSQL catalog is connected and ready. Run the MakerWorld sync to populate products automatically."
                  actionLabel="START CUSTOM PRINTING"
                  actionTo="/custom-printing"
                />
              )}

              {!loading && !error && exploreProducts.length > 0 && (
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-[2px] gold-metallic-bg rounded-full" />
                        <h2 className="text-xl sm:text-2xl font-bold text-[#111111] tracking-tight">
                          Explore Products
                        </h2>
                      </div>
                      <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                        Showing {exploreProducts.length} of {totalCatalogCount} MakerWorld designs ready to 3D print
                      </p>
                    </div>
                    <Link
                      to="/shop"
                      className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#111111] hover:text-[#9E7722] transition shrink-0"
                    >
                      Filter &amp; Search All
                      <ArrowRight className="w-4 h-4 text-[#C69A3B]" />
                    </Link>
                  </div>

                  <ProductGrid products={exploreProducts} layout="grid" />

                  {exploreProducts.length < totalCatalogCount && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void handleLoadMore()}
                        className="h-11 px-7 rounded-xl gold-outline-btn font-bold text-sm tracking-wide disabled:opacity-50"
                      >
                        {loadingMore
                          ? 'Loading more designs...'
                          : `LOAD MORE DESIGNS (${totalCatalogCount - exploreProducts.length} MORE)`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. CUSTOM 3D PRINTING PROMO BANNER */}
      <section className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-2xl bg-[#111111] text-white p-7 sm:p-10 lg:p-12 border border-[#C69A3B]/40">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-4">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#EAD28B]">
                  <Layers className="w-3.5 h-3.5" />
                  Bespoke On-Demand Studio
                </span>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
                  Have Your Own Idea?
                </h2>
                <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
                  Turn your concept, 3D model (.STL / .OBJ / .3MF), or custom gift idea into a
                  gallery-finished physical product. Instant material selection, sizing, and studio
                  quote.
                </p>
              </div>
              <div className="lg:col-span-4 flex lg:justify-end">
                <Link
                  to="/custom-printing"
                  className="h-12 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  START CUSTOM PRINTING
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. TRUST & CRAFT STRIP */}
      <section className="py-10 border-t border-[#E6E2D8] bg-[#FAF9F6]/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: Award,
                title: '50-Micron Precision',
                desc: 'Industrial resin & calibrated FDM extrusion with hand-inspected finishing.',
              },
              {
                icon: Sparkles,
                title: 'Made-to-Personalize',
                desc: 'Engraved plaques, custom portraits, and bespoke color/size combinations.',
              },
              {
                icon: PackageCheck,
                title: 'Foam-Cradled Packaging',
                desc: 'Every delicate sculpture ships in custom-fitted impact-safe boxes.',
              },
              {
                icon: Truck,
                title: 'Pan-India Express',
                desc: 'Free insured shipping above ₹999 with real-time stage tracking.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="bg-white border border-[#E6E2D8] rounded-xl p-5 flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-lg bg-[#FAF3DE] border border-[#DFC067] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#9E7722]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111111]">{title}</h3>
                  <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-[#C69A3B]" />
            <span>Every Print Zilla piece passes a 6-point studio inspection before dispatch.</span>
          </div>
        </div>
      </section>
    </div>
  );
};
