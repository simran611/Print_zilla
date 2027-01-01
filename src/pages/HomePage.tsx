import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Layers,
  Mail,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState } from '../components/common/EmptyState';
import { ProductCardSkeleton } from '../components/common/Skeletons';
import { HeroShowcase, type HeroSlide } from '../components/home/HeroShowcase';
import { InstagramIcon } from '../components/layout/Footer';
import { CategoryCard } from '../components/product/CategoryCard';
import { ProductGrid } from '../components/product/ProductGrid';
import { productService, type HomeCatalogResponse } from '../services/productService';
import type { Product } from '../types';

const HOME_LOAD_MORE_COUNT = 40;

interface PrefetchedBatch {
  items: Product[];
  nextApiPage: number;
  total: number;
  exhausted: boolean;
}

export const HomePage: React.FC = () => {
  const initialHome = React.useMemo(() => productService.getInitialHomeData(), []);
  const [homeData, setHomeData] = useState<HomeCatalogResponse>(initialHome);
  const [exploreProducts, setExploreProducts] = useState<Product[]>(
    () => initialHome.explore?.items ?? []
  );
  const [totalProducts, setTotalProducts] = useState<number>(
    () => initialHome.explore?.total ?? initialHome.explore?.items.length ?? 0
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSlide, setActiveSlide] = useState<HeroSlide | null>(null);
  const initialCount = initialHome.explore?.items.length ?? 0;
  const nextApiPageRef = useRef<number>(
    Math.max(2, Math.floor(initialCount / HOME_LOAD_MORE_COUNT) + 1)
  );
  const userPaginatedRef = useRef(false);
  const prefetchedBatchRef = useRef<PrefetchedBatch | null>(null);
  const prefetchPromiseRef = useRef<Promise<PrefetchedBatch> | null>(null);

  const fetchNextBatch = useCallback(
    async (currentItems: Product[], explicitStartPage?: number): Promise<PrefetchedBatch> => {
      const seen = new Set(currentItems.map((p) => p.id));
      const collected: Product[] = [];
      let cursorPage =
        explicitStartPage ??
        Math.max(2, Math.floor(currentItems.length / HOME_LOAD_MORE_COUNT) + 1);
      let latestTotal = currentItems.length;
      let exhausted = false;

      for (let hop = 0; hop < 8 && collected.length < HOME_LOAD_MORE_COUNT; hop++) {
        const res = await productService.queryProducts({
          limit: HOME_LOAD_MORE_COUNT,
          page: cursorPage,
          sort: 'popular',
        });
        latestTotal = res.total;
        for (const item of res.items) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          collected.push(item);
          if (collected.length >= HOME_LOAD_MORE_COUNT) break;
        }
        cursorPage += 1;
        if (!res.hasMore || res.items.length === 0) {
          exhausted = true;
          break;
        }
      }

      return {
        items: collected,
        nextApiPage: cursorPage,
        total: latestTotal,
        exhausted,
      };
    },
    []
  );

  const schedulePrefetch = useCallback(
    (currentItems: Product[], totalKnown: number, startPage?: number) => {
      if (currentItems.length >= totalKnown && totalKnown > 0) {
        prefetchedBatchRef.current = null;
        return;
      }
      if (prefetchedBatchRef.current || prefetchPromiseRef.current) return;
      const job = fetchNextBatch(currentItems, startPage)
        .then((batch) => {
          prefetchedBatchRef.current = batch;
          return batch;
        })
        .catch(() => ({
          items: [] as Product[],
          nextApiPage: startPage ?? 2,
          total: totalKnown,
          exhausted: false,
        }))
        .finally(() => {
          prefetchPromiseRef.current = null;
        });
      prefetchPromiseRef.current = job;
    },
    [fetchNextBatch]
  );

  const loadHome = useCallback(
    async (signal?: AbortSignal, showLoader = false) => {
      if (showLoader) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await productService.getHomeData(signal);
        if (signal?.aborted) return;

        const prodPage =
          data.explore ??
          (await productService.queryProducts(
            { limit: HOME_LOAD_MORE_COUNT, page: 1, sort: 'popular' },
            signal
          ));

        if (!signal?.aborted) {
          setHomeData(data);
          setTotalProducts(prodPage.total);
          if (!userPaginatedRef.current) {
            setExploreProducts(prodPage.items);
            const startPage = Math.max(
              2,
              Math.floor(prodPage.items.length / HOME_LOAD_MORE_COUNT) + 1
            );
            nextApiPageRef.current = startPage;
            prefetchedBatchRef.current = null;
            prefetchPromiseRef.current = null;
            schedulePrefetch(prodPage.items, prodPage.total, startPage);
          }
          setLoading(false);
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (showLoader) {
            setError(
              err instanceof Error
                ? err.message
                : 'Unable to connect to Printora catalog service.'
            );
          }
          setLoading(false);
        }
      }
    },
    [schedulePrefetch]
  );

  const handleLoadMore = async () => {
    if (loadingMore) return;
    userPaginatedRef.current = true;
    const readyBatch = prefetchedBatchRef.current;
    if (readyBatch && readyBatch.items.length > 0) {
      prefetchedBatchRef.current = null;
      const seen = new Set(exploreProducts.map((p) => p.id));
      const nextList = [
        ...exploreProducts,
        ...readyBatch.items.filter((p) => !seen.has(p.id)),
      ];
      nextApiPageRef.current = readyBatch.nextApiPage;
      setExploreProducts(nextList);
      setTotalProducts(readyBatch.total);
      if (!readyBatch.exhausted) {
        schedulePrefetch(nextList, readyBatch.total, readyBatch.nextApiPage);
      }
      return;
    }

    setLoadingMore(true);
    try {
      const batch = prefetchPromiseRef.current
        ? await prefetchPromiseRef.current
        : await fetchNextBatch(exploreProducts, nextApiPageRef.current);
      prefetchedBatchRef.current = null;
      let combinedItems = batch.items;
      let nextPage = batch.nextApiPage;
      let batchTotal = batch.total;
      let batchExhausted = batch.exhausted;

      if (combinedItems.length === 0 && !batchExhausted) {
        const fresh = await fetchNextBatch(exploreProducts, nextApiPageRef.current);
        combinedItems = fresh.items;
        nextPage = fresh.nextApiPage;
        batchTotal = fresh.total;
        batchExhausted = fresh.exhausted;
      }

      const seen = new Set(exploreProducts.map((p) => p.id));
      const nextList = [
        ...exploreProducts,
        ...combinedItems.filter((p) => !seen.has(p.id)),
      ];
      nextApiPageRef.current = nextPage;
      setExploreProducts(nextList);
      setTotalProducts(batchTotal);
      if (!batchExhausted) {
        schedulePrefetch(nextList, batchTotal, nextPage);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    if (exploreProducts.length > 0 && totalProducts > exploreProducts.length) {
      schedulePrefetch(exploreProducts, totalProducts, nextApiPageRef.current);
    }
    void loadHome(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadHome]);

  const categories = homeData?.categories ?? [];
  const totalCatalogCount = totalProducts || exploreProducts.length;
  const heroSlides: HeroSlide[] = React.useMemo(() => {
    const pinnedSlides = homeData?.heroSlides ?? [];
    const candidates = [
      ...pinnedSlides,
      ...(homeData?.sections.trending ?? []),
      ...exploreProducts,
      ...(homeData?.sections.bestsellers ?? []),
      ...(homeData?.sections.newArrivals ?? []),
    ];
    const seen = new Set<string>();
    const slides: HeroSlide[] = [];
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
        priceInr: product.price,
      });
      if (slides.length >= 5) break;
    }
    if (slides.length === 0) {
      slides.push({
        id: 'studio-hero',
        image: '/images/hero-showcase.jpg',
        alt: 'Printora 3D printed studio showcase',
        spotlightLabel: 'Live 3D Print Catalog',
        spotlightTitle: 'Explore Ready-to-Print Designs',
        to: '/shop',
      });
    }
    return slides;
  }, [homeData, exploreProducts]);

  const currentHeroSlide = activeSlide ?? heroSlides[0];

  return (
    <div className="bg-white">
      {/* 1. EDITORIAL CENTER-STAGE HERO SECTION */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_46%,_#FFFFFF_0%,_#F5F2EA_58%,_#ECE7DC_100%)] border-b border-[#E6E2D8]">
        {/* Oversized Subtle Editorial Watermark Centered Behind Model */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 top-[44%] -translate-y-1/2 flex items-center justify-center overflow-hidden"
        >
          <span className="text-[15vw] sm:text-[12vw] lg:text-[130px] font-black tracking-[0.08em] uppercase text-[#111111]/[0.038] whitespace-nowrap leading-none">
            PRINTORA
          </span>
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-4 items-end min-h-[430px]">
            {/* Left Editorial Title + Pill CTA (Bottom-Left Anchor) */}
            <div className="lg:col-span-4 order-2 lg:order-1 space-y-4 lg:pb-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 backdrop-blur-sm border border-[#DFC067] shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full gold-metallic-bg" />
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8E6919]">
                  The Printora Atelier
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[52px] font-black text-[#111111] tracking-tight leading-[1.03] uppercase">
                The Art of{' '}
                <span className="block font-editorial italic font-semibold normal-case gold-metallic-text mt-0.5">
                  Form
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] text-zinc-600 leading-relaxed max-w-sm">
                Curated sculptural objects and bespoke 3D collector creations with 50 μm studio precision.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/shop"
                  className="h-11 px-6 rounded-full bg-[#111111] text-[#EAD28B] hover:bg-zinc-900 font-bold text-xs tracking-widest uppercase inline-flex items-center justify-center gap-2 shadow-md transition"
                >
                  Shop Now
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/custom-printing"
                  className="h-11 px-5 rounded-full bg-white/85 hover:bg-white border border-[#111111]/15 hover:border-[#C69A3B] text-[#111111] font-bold text-xs tracking-wider uppercase inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#9E7722]" />
                  Custom 3D
                </Link>
              </div>
            </div>

            {/* Center Featured Model Slideshow Stage */}
            <div className="lg:col-span-5 order-1 lg:order-2 self-center">
              <HeroShowcase
                slides={heroSlides}
                onSlideChange={(slide) => setActiveSlide(slide)}
              />
            </div>

            {/* Right Studio Options: Single-Colour Notice + Active Model Spotlight + Social Icons */}
            <div className="lg:col-span-3 order-3 lg:self-stretch flex flex-col justify-between gap-4 lg:items-end lg:pb-3">
              {/* Top-Right Single-Colour Availability Note */}
              <div className="w-full lg:max-w-[245px] rounded-2xl bg-white/75 backdrop-blur-md border border-[#DFC067]/75 px-3.5 py-3 shadow-2xs text-left">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#9E7722] shrink-0" />
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#8E6919]">
                    Note • Print Finish
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-700 leading-relaxed">
                  Only <span className="font-bold text-[#111111]">single colour</span> is available right now —{' '}
                  <span className="font-semibold text-[#111111]">multicolour will be available soon</span>. Multi-colour models shown will be printed in a single colour only.
                </p>
              </div>

              <div className="w-full flex flex-col gap-4 lg:items-end">
                {currentHeroSlide && (
                  <Link
                    to={currentHeroSlide.to}
                    className="group w-full lg:max-w-[245px] rounded-2xl bg-white/65 hover:bg-white/90 backdrop-blur-md border border-[#111111]/10 hover:border-[#C69A3B] p-3.5 shadow-2xs transition text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#9E7722] truncate">
                        {currentHeroSlide.spotlightLabel}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#111111] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition shrink-0" />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#111111] line-clamp-2 leading-snug">
                      {currentHeroSlide.spotlightTitle}
                    </p>
                    {typeof currentHeroSlide.priceInr === 'number' && currentHeroSlide.priceInr > 0 && (
                      <p className="mt-1.5 text-[11px] font-extrabold text-[#111111]">
                        ₹{currentHeroSlide.priceInr.toLocaleString('en-IN')}
                      </p>
                    )}
                  </Link>
                )}

                <div className="flex items-center justify-between lg:justify-end gap-3">
                  <div className="flex lg:hidden items-center gap-2 text-[11px] font-semibold text-zinc-600">
                    <Link to="/shop?category=anime-figures" className="hover:text-[#111111]">
                      Action Figures
                    </Link>
                    <span>•</span>
                    <Link to="/shop?category=lamps-lighting" className="hover:text-[#111111]">
                      Lamps
                    </Link>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <a
                      href="https://www.instagram.com/printora__lim?bqrl=cnM1NGh3ZjM2enMx"
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Printora Instagram"
                      className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#9E7722] flex items-center justify-center shadow-xs transition"
                    >
                      <InstagramIcon className="w-4 h-4" />
                    </a>
                    <a
                      href="mailto:printora.lim@gmail.com"
                      aria-label="Email Printora"
                      className="w-9 h-9 rounded-full bg-[#111111] text-white hover:bg-[#9E7722] flex items-center justify-center shadow-xs transition"
                    >
                      <Mail className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. EXPLORE CATEGORIES (LEFT VERTICAL SIDEBAR) + EXPLORE PRODUCTS (SINGLE-PAGE FLOW) */}
      <section className="py-8 sm:py-10 border-b border-zinc-100">
        <div className="w-full px-3 sm:px-5 lg:px-6">
          <div className="flex flex-col lg:flex-row lg:items-start gap-5 lg:gap-6">
            {/* Left Vertical Categories Sidebar */}
            <aside className="w-full lg:w-[290px] xl:w-[320px] shrink-0 lg:self-start bg-white border border-[#E6E2D8] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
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

              <div className="mt-3">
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

              <div className="mt-3 pt-3 border-t border-[#EFECE4]">
                <Link
                  to="/shop"
                  className="w-full inline-flex items-center justify-between text-xs font-bold text-[#111111] hover:text-[#9E7722] transition"
                >
                  <span>All Categories</span>
                  <ArrowRight className="w-4 h-4 text-[#C69A3B]" />
                </Link>
              </div>
            </aside>

            {/* Right Main Catalog Area: Explore Products */}
            <div className="flex-1 min-w-0">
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
                        className="h-11 px-7 rounded-xl gold-outline-btn font-bold text-sm tracking-wide cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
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
            <span>Every Printora piece passes a 6-point studio inspection before dispatch.</span>
          </div>
        </div>
      </section>
    </div>
  );
};
