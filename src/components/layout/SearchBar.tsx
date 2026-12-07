import React, { useEffect, useRef, useState } from 'react';
import { Clock, Search, Sparkles, TrendingUp, X, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { productService } from '../../services/productService';
import type { Category, Product } from '../../types';
import { formatINR } from '../../utils/format';
import { SearchDropdownSkeleton } from '../common/Skeletons';

const POPULAR_SEARCHES = [
  'organizer',
  'lamp',
  'vase',
  'figurine',
  'keychain',
  'planter',
];

interface SearchBarProps {
  className?: string;
  onSubmitted?: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({ className = '', onSubmitted }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<{
    products: Product[];
    categories: Category[];
  }>({ products: [], categories: [] });
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { recentSearches, addRecentSearch, clearRecentSearches } = useStore();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    productService
      .getCategories(controller.signal)
      .then((cats) => setAllCategories(cats.slice(0, 6)))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions({ products: [], categories: [] });
      setLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    setLoadingSuggestions(true);
    const timer = window.setTimeout(() => {
      productService
        .searchSuggestions(trimmed, controller.signal)
        .then((res) => {
          setSuggestions(res);
          setLoadingSuggestions(false);
          productService.prefetchSearch(trimmed);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setLoadingSuggestions(false);
          }
        });
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      navigate('/shop');
      setOpen(false);
      onSubmitted?.();
      return;
    }
    addRecentSearch(trimmed);
    setOpen(false);
    navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
    onSubmitted?.();
  };

  const handleSelectTerm = (term: string) => {
    setQuery(term);
    addRecentSearch(term);
    setOpen(false);
    navigate(`/shop?q=${encodeURIComponent(term)}`);
    onSubmitted?.();
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search for 3D printed products..."
          aria-label="Search for 3D printed products"
          className="w-full h-10 pl-10 pr-20 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] text-sm text-[#111111] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#C69A3B] focus:ring-2 focus:ring-[#C69A3B]/15 transition"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-11 text-zinc-400 hover:text-[#111111] p-1 cursor-pointer"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="submit"
          aria-label="Search"
          className="absolute right-1 h-8 px-3 rounded-md bg-[#111111] text-white text-xs font-semibold hover:bg-[#27272A] transition cursor-pointer"
        >
          Go
        </button>
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-[#E6E2D8] rounded-xl shadow-2xl z-50 overflow-hidden">
          {!query.trim() ? (
            <div className="p-4 space-y-4">
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#9E7722]" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-[11px] text-zinc-400 hover:text-[#111111] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => handleSelectTerm(term)}
                        className="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E2D8] text-xs font-medium text-[#111111] hover:border-[#C69A3B] hover:bg-[#FAF3DE]/50 transition cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 mb-2">
                  <TrendingUp className="w-3.5 h-3.5 text-[#9E7722]" />
                  Popular Searches
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_SEARCHES.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleSelectTerm(term)}
                      className="px-2.5 py-1 rounded-full bg-white border border-zinc-200 text-xs text-zinc-700 hover:border-[#C69A3B] hover:text-[#111111] transition cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-100">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#9E7722]" />
                  Suggested Categories
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {allCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate(`/shop?category=${cat.slug}`);
                        onSubmitted?.();
                      }}
                      className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-[#FAF9F6] text-left transition cursor-pointer"
                    >
                      <img
                        src={cat.image}
                        alt={cat.name}
                        className="w-7 h-7 rounded object-cover bg-[#FAF9F6] border border-zinc-100"
                      />
                      <span className="text-xs font-medium text-[#111111] truncate">
                        {cat.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : loadingSuggestions ? (
            <SearchDropdownSkeleton />
          ) : (
            <div className="divide-y divide-zinc-100 max-h-[70vh] overflow-y-auto">
              {suggestions.products.length === 0 && suggestions.categories.length === 0 ? (
                <div className="p-5 text-center">
                  <p className="text-sm font-medium text-[#111111]">
                    No instant matches for &ldquo;{query}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectTerm(query)}
                    className="mt-2 text-xs font-semibold text-[#9E7722] hover:underline cursor-pointer"
                  >
                    Search full catalog →
                  </button>
                </div>
              ) : (
                <>
                  {suggestions.products.length > 0 && (
                    <div className="p-3">
                      <p className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Products
                      </p>
                      <div className="space-y-1">
                        {suggestions.products.map((prod) => (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => {
                              addRecentSearch(query);
                              setOpen(false);
                              navigate(`/product/${prod.slug}`);
                              onSubmitted?.();
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#FAF9F6] transition text-left cursor-pointer"
                          >
                            <img
                              src={prod.images[0]}
                              alt={prod.name}
                              className="w-11 h-11 rounded-lg object-cover bg-[#FAF9F6] border border-zinc-100 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-[#111111] truncate">
                                {prod.name}
                              </p>
                              <p className="text-xs text-zinc-500 truncate">
                                {prod.categoryName} • {prod.material}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-bold text-[#111111]">
                                {formatINR(prod.price)}
                              </p>
                              <p className="text-[11px] text-[#9E7722] font-medium">
                                {prod.discountPercent}% OFF
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestions.categories.length > 0 && (
                    <div className="p-3 bg-[#FAF9F6]/60">
                      <p className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Categories
                      </p>
                      <div className="flex flex-wrap gap-2 px-1">
                        {suggestions.categories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              addRecentSearch(query);
                              setOpen(false);
                              navigate(`/shop?category=${cat.slug}`);
                              onSubmitted?.();
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E6E2D8] text-xs font-semibold text-[#111111] hover:border-[#C69A3B] transition cursor-pointer"
                          >
                            {cat.name}
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#9E7722]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
