import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  LayoutGrid,
  List,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState } from '../components/common/EmptyState';
import { FilterSidebar } from '../components/product/FilterSidebar';
import { ProductGrid } from '../components/product/ProductGrid';
import { trackStoreEvent } from '../services/analyticsTracker';
import { productService } from '../services/productService';
import type { Category, PaginatedResult, Product, ProductFilterState, SortOption } from '../types';

function isDefaultCatalogFilters(filters: ProductFilterState): boolean {
  return (
    !filters.search &&
    (!filters.category || filters.category === 'all') &&
    !filters.section &&
    (filters.sort ?? 'popular') === 'popular' &&
    (filters.page ?? 1) === 1 &&
    filters.minPrice === undefined &&
    filters.maxPrice === undefined &&
    filters.minRating === undefined &&
    (!filters.materials || filters.materials.length === 0) &&
    (!filters.colors || filters.colors.length === 0) &&
    (!filters.sizes || filters.sizes.length === 0) &&
    !filters.customizableOnly &&
    !filters.inStockOnly
  );
}

export const ShopPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const initialDefaultPage = useMemo(() => productService.getInitialDefaultProducts(), []);
  const initialCategories = useMemo(() => productService.getInitialCategories(), []);
  const initialQueryFilters = useMemo<ProductFilterState>(
    () => ({
      page: 1,
      limit: 24,
      search: searchParams.get('q') ?? undefined,
      category: searchParams.get('category') ?? 'all',
      section: searchParams.get('section') ?? undefined,
      sort: (searchParams.get('sort') as SortOption) ?? 'popular',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialCachedPage = useMemo(
    () => productService.getCachedProducts(initialQueryFilters),
    [initialQueryFilters]
  );
  const isInitialDefault = useMemo(
    () =>
      !searchParams.get('q') &&
      (!searchParams.get('category') || searchParams.get('category') === 'all') &&
      !searchParams.get('section') &&
      (!searchParams.get('sort') || searchParams.get('sort') === 'popular'),
    [searchParams]
  );
  const seedPage = initialCachedPage ?? (isInitialDefault ? initialDefaultPage : undefined);
  const [loading, setLoading] = useState(() => !(seedPage && seedPage.items.length > 0));
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [items, setItems] = useState<Product[]>(() => seedPage?.items ?? []);
  const [pagination, setPagination] = useState<Omit<PaginatedResult<Product>, 'items'>>(() =>
    seedPage && seedPage.items.length > 0
      ? {
          total: seedPage.total,
          page: seedPage.page,
          totalPages: seedPage.totalPages,
          hasMore: seedPage.hasMore,
        }
      : {
          total: 0,
          page: 1,
          totalPages: 1,
          hasMore: false,
        }
  );

  const [localFilters, setLocalFilters] = useState<
    Omit<ProductFilterState, 'search' | 'category' | 'section' | 'sort'>
  >({
    page: 1,
    limit: 24,
  });

  const filters: ProductFilterState = useMemo(
    () => ({
      ...localFilters,
      search: searchParams.get('q') ?? undefined,
      category: searchParams.get('category') ?? 'all',
      section: searchParams.get('section') ?? undefined,
      sort: (searchParams.get('sort') as SortOption) ?? 'popular',
    }),
    [localFilters, searchParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    productService
      .getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const searchKey = `${searchParams.get('q') ?? ''}|${searchParams.get('category') ?? ''}|${searchParams.get('section') ?? ''}|${searchParams.get('sort') ?? ''}`;

  useEffect(() => {
    const qParam = searchParams.get('q')?.trim();
    const catParam = searchParams.get('category')?.trim();
    if (qParam) {
      trackStoreEvent({ eventType: 'SEARCH_QUERY', searchQuery: qParam });
    }
    if (catParam && catParam !== 'all') {
      const matched = categories.find((c) => c.slug === catParam || c.id === catParam);
      trackStoreEvent({
        eventType: 'CATEGORY_CLICK',
        categorySlug: matched?.slug ?? catParam,
        categoryName: matched?.name ?? catParam,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey]);

  useEffect(() => {
    setLocalFilters((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
    const cached = productService.getCachedProducts({
      page: 1,
      limit: localFilters.limit ?? 24,
      search: searchParams.get('q') ?? undefined,
      category: searchParams.get('category') ?? 'all',
      section: searchParams.get('section') ?? undefined,
      sort: (searchParams.get('sort') as SortOption) ?? 'popular',
    });
    if (cached && cached.items.length > 0) {
      setItems(cached.items);
      setPagination({
        total: cached.total,
        page: cached.page,
        totalPages: cached.totalPages,
        hasMore: cached.hasMore,
      });
      setLoading(false);
    } else if (!isInitialDefault) {
      setItems([]);
    }
  }, [searchKey, isInitialDefault, localFilters.limit, searchParams]);

  const fetchCatalog = useCallback(
    async (signal?: AbortSignal) => {
      const cachedHit = productService.getCachedProducts(filters);
      const defaultView = isDefaultCatalogFilters(filters);
      const hasSeedItems = Boolean(cachedHit?.items.length) || (defaultView && initialDefaultPage.items.length > 0);
      if (cachedHit && cachedHit.items.length > 0 && (filters.page ?? 1) === 1) {
        setItems(cachedHit.items);
        setPagination({
          total: cachedHit.total,
          page: cachedHit.page,
          totalPages: cachedHit.totalPages,
          hasMore: cachedHit.hasMore,
        });
        setLoading(false);
      } else if (!hasSeedItems) {
        setLoading(true);
        if ((filters.page ?? 1) === 1) {
          setItems([]);
        }
      }
      setError(null);
      try {
        const res = await productService.queryProducts(filters, signal);
        if (!signal?.aborted) {
          setItems((prev) =>
            (filters.page ?? 1) > 1 ? [...prev, ...res.items] : res.items
          );
          setPagination({
            total: res.total,
            page: res.page,
            totalPages: res.totalPages,
            hasMore: res.hasMore,
          });
          setLoading(false);
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (!hasSeedItems) {
            setError(
              err instanceof Error ? err.message : 'Unable to load products from catalog.'
            );
          }
          setLoading(false);
        }
      }
    },
    [filters, initialDefaultPage.items.length]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchCatalog(controller.signal);
    return () => controller.abort();
  }, [fetchCatalog]);

  const handleFilterChange = (next: ProductFilterState) => {
    setLocalFilters({
      minPrice: next.minPrice,
      maxPrice: next.maxPrice,
      minRating: next.minRating,
      materials: next.materials,
      colors: next.colors,
      sizes: next.sizes,
      customizableOnly: next.customizableOnly,
      inStockOnly: next.inStockOnly,
      page: 1,
      limit: next.limit ?? 24,
    });

    const params = new URLSearchParams();
    if (next.search) params.set('q', next.search);
    if (next.category && next.category !== 'all') params.set('category', next.category);
    if (next.section) params.set('section', next.section);
    if (next.sort && next.sort !== 'popular') params.set('sort', next.sort);
    setSearchParams(params, { replace: true });
  };

  const resetFilters = () => {
    setLocalFilters({ page: 1, limit: 24 });
    setSearchParams({}, { replace: true });
  };

  const activeCategoryObj =
    filters.category && filters.category !== 'all'
      ? categories.find((c) => c.slug === filters.category || c.id === filters.category)
      : undefined;

  const sectionLabels: Record<string, string> = {
    trending: 'Trending Now',
    bestsellers: 'Best Sellers',
    'new-arrivals': 'New Arrivals',
    personalized: 'Personalized Favourites',
    'under-500': 'Gifts Under ₹500',
    offers: 'Special Offers',
  };

  const pageTitle = filters.search
    ? `Results for "${filters.search}"`
    : activeCategoryObj?.name ??
      (filters.section ? sectionLabels[filters.section] ?? 'Shop' : 'All 3D Printed Products');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-zinc-500 mb-4">
        <Link to="/" className="hover:text-[#111111]">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to="/shop" className="hover:text-[#111111]">
          Shop
        </Link>
        {(activeCategoryObj || filters.section) && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-[#111111]">{pageTitle}</span>
          </>
        )}
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E2D8]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
            {pageTitle}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Showing <strong className="text-[#111111]">{items.length}</strong> of{' '}
            <strong className="text-[#111111]">{pagination.total}</strong> designs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border border-[#E6E2D8] bg-white text-xs font-bold text-[#111111] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#9E7722]" />
            Filters
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="shop-sort" className="text-xs text-zinc-500 hidden sm:inline">
              Sort By:
            </label>
            <select
              id="shop-sort"
              value={filters.sort ?? 'popular'}
              onChange={(e) =>
                handleFilterChange({
                  ...filters,
                  sort: e.target.value as SortOption,
                  page: 1,
                })
              }
              className="h-10 px-3 rounded-lg border border-[#E6E2D8] bg-white text-xs sm:text-sm font-semibold text-[#111111] focus:outline-none focus:border-[#C69A3B] cursor-pointer"
            >
              <option value="popular">Popular</option>
              <option value="rating">Highest Rated</option>
              <option value="newest">New Arrivals</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Biggest Discount</option>
            </select>
          </div>

          <div className="hidden sm:inline-flex items-center border border-[#E6E2D8] rounded-lg p-0.5 bg-[#FAF9F6]">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              aria-label="Grid view"
              className={`p-2 rounded-md transition cursor-pointer ${
                layout === 'grid' ? 'bg-white text-[#111111] shadow-2xs' : 'text-zinc-500'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              aria-label="List view"
              className={`p-2 rounded-md transition cursor-pointer ${
                layout === 'list' ? 'bg-white text-[#111111] shadow-2xs' : 'text-zinc-500'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {(filters.search ||
        (filters.category && filters.category !== 'all') ||
        filters.section ||
        filters.minPrice !== undefined ||
        filters.minRating ||
        (filters.materials && filters.materials.length > 0) ||
        (filters.colors && filters.colors.length > 0) ||
        (filters.sizes && filters.sizes.length > 0) ||
        filters.customizableOnly ||
        filters.inStockOnly) && (
        <div className="flex flex-wrap items-center gap-2 py-3">
          {filters.search && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3DE] border border-[#DFC067] text-xs font-semibold">
              Search: &ldquo;{filters.search}&rdquo;
              <button
                type="button"
                onClick={() => handleFilterChange({ ...filters, search: undefined })}
                className="cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {filters.section && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-xs font-semibold">
              {sectionLabels[filters.section] ?? filters.section}
              <button
                type="button"
                onClick={() => handleFilterChange({ ...filters, section: undefined })}
                className="cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {filters.customizableOnly && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-xs font-semibold">
              Customizable Only
              <button
                type="button"
                onClick={() => handleFilterChange({ ...filters, customizableOnly: false })}
                className="cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-[#9E7722] hover:underline ml-1 cursor-pointer"
          >
            Clear all filters
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 mt-6">
        <div className="hidden lg:block lg:col-span-3">
          <FilterSidebar
            filters={filters}
            onChange={handleFilterChange}
            onReset={resetFilters}
          />
        </div>

        <div className="lg:col-span-9 space-y-8">
          {error ? (
            <ErrorState
              title="Failed to Load Products"
              message={error}
              onRetry={() => void fetchCatalog()}
            />
          ) : pagination.total === 0 && !loading ? (
            <EmptyState
              icon={<SearchX className="w-6 h-6" />}
              title={
                filters.search
                  ? `No products found for "${filters.search}".`
                  : 'No published products match your selection yet.'
              }
              description="Try adjusting your filters or browse another category across our auto-synced MakerWorld catalog."
              suggestions={[
                'Check spelling or try shorter keywords',
                'Clear category or price filters to view all published items',
                'Explore custom 3D printing if you have your own STL model',
              ]}
              actionLabel="RESET FILTERS"
              onAction={resetFilters}
            />
          ) : (
            <>
              <ProductGrid
                products={items}
                layout={layout}
                loading={loading && (filters.page ?? 1) === 1}
                skeletonCount={8}
              />

              {pagination.hasMore && (
                <div className="text-center pt-4">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      setLocalFilters((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))
                    }
                    className="h-11 px-8 rounded-xl gold-outline-btn text-sm font-bold tracking-wide cursor-pointer disabled:opacity-60"
                  >
                    {loading
                      ? 'Loading...'
                      : `Load More Products (${pagination.total - items.length} remaining)`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative w-80 max-w-[88vw] bg-[#FAF9F6] h-full overflow-y-auto p-3 z-10">
            <FilterSidebar
              filters={filters}
              onChange={handleFilterChange}
              onReset={resetFilters}
              isMobileDrawer
              onCloseMobile={() => setMobileFilterOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
