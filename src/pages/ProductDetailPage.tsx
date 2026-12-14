import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, ShieldCheck, Star } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState } from '../components/common/EmptyState';
import { ProductDetailSkeleton } from '../components/common/Skeletons';
import { ProductAttributionCard } from '../components/product/ProductAttributionCard';
import { ProductDetails } from '../components/product/ProductDetails';
import { ProductGallery } from '../components/product/ProductGallery';
import { ProductGrid } from '../components/product/ProductGrid';
import { ReviewCard } from '../components/product/ReviewCard';
import { useStore } from '../context/StoreContext';
import { trackStoreEvent } from '../services/analyticsTracker';
import { ApiError } from '../services/apiClient';
import { productService, type ProductDetailResponse } from '../services/productService';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { recordProductView, isAuthenticated, openAuthModal, pushToast } = useStore();
  const [activeTab, setActiveTab] = useState<'description' | 'specs' | 'delivery' | 'reviews'>(
    'description'
  );
  const initialDetail = slug ? productService.getCachedProductDetail(slug) ?? null : null;
  const [detail, setDetail] = useState<ProductDetailResponse | null>(initialDetail);
  const [loading, setLoading] = useState(!initialDetail);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = useCallback(
    async (signal?: AbortSignal) => {
      if (!slug) return;
      const cached = productService.getCachedProductDetail(slug);
      if (cached) {
        setDetail(cached);
        setLoading(false);
        recordProductView(cached.product);
        trackStoreEvent({
          eventType: 'PRODUCT_VIEW',
          productId: cached.product.id,
          productName: cached.product.name,
          categoryName: cached.product.categoryName,
        });
        return;
      }
      setLoading(true);
      setNotFound(false);
      setError(null);
      try {
        const res = await productService.getProductBySlugOrId(slug, signal);
        if (!signal?.aborted) {
          setDetail(res);
          setLoading(false);
          recordProductView(res.product);
          trackStoreEvent({
            eventType: 'PRODUCT_VIEW',
            productId: res.product.id,
            productName: res.product.name,
            categoryName: res.product.categoryName,
          });
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (err instanceof ApiError && err.status === 404) {
            setNotFound(true);
          } else {
            setError(
              err instanceof Error ? err.message : 'Unable to load product details.'
            );
          }
          setLoading(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProduct(controller.signal);
    return () => controller.abort();
  }, [loadProduct]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <ProductDetailSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <ErrorState
          title="Could Not Load Product"
          message={error}
          onRetry={() => void loadProduct()}
        />
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <EmptyState
          title="Product Not Found"
          description="This design may have moved or has not been published for commercial sale."
          actionLabel="EXPLORE SHOP"
          actionTo="/shop"
        />
      </div>
    );
  }

  const { product, related, alsoBought } = detail;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-12">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
        <Link to="/" className="hover:text-[#111111]">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to="/shop" className="hover:text-[#111111]">
          Shop
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/shop?category=${product.categoryId}`} className="hover:text-[#111111]">
          {product.categoryName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-semibold text-[#111111] truncate">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        <div className="lg:col-span-6">
          <ProductGallery
            images={product.images}
            fallbackImage={product.fallbackImage ?? undefined}
            productName={product.name}
          />
        </div>
        <div className="lg:col-span-6">
          <ProductDetails product={product} />
        </div>
      </div>

      <section className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-5 sm:p-8">
        <div className="flex flex-wrap gap-2 border-b border-[#E6E2D8] pb-4 mb-6">
          {[
            { id: 'description', label: 'Description' },
            { id: 'specs', label: 'Specifications' },
            { id: 'delivery', label: 'Delivery & Care' },
            { id: 'reviews', label: `Reviews (${product.reviews.length || product.reviewCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(tab.id as 'description' | 'specs' | 'delivery' | 'reviews')
              }
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#111111] text-[#EAD28B]'
                  : 'bg-white border border-[#E6E2D8] text-zinc-700 hover:border-[#C69A3B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'description' && (
          <div className="space-y-4 max-w-3xl">
            <h2 className="text-lg font-bold text-[#111111]">Craftsmanship &amp; Story</h2>
            <p className="text-sm sm:text-base text-zinc-700 leading-relaxed">
              {product.description}
            </p>
            <div className="flex items-center gap-2 text-xs text-zinc-600 pt-2">
              <ShieldCheck className="w-4 h-4 text-[#9E7722]" />
              <span>
                Printed on demand &amp; hand-checked for surface smoothness before dispatch.
              </span>
            </div>
            <ProductAttributionCard
              attribution={product.attribution}
              productName={product.name}
            />
          </div>
        )}

        {activeTab === 'specs' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
            {[
              { label: 'Primary Material', value: product.specifications.material },
              { label: 'Dimensions', value: product.specifications.dimensions },
              { label: 'Approx. Weight', value: product.specifications.weight },
              { label: 'Layer Resolution', value: product.specifications.layerResolution },
              { label: 'Surface Finish', value: product.specifications.finish },
              {
                label: 'Customization Available',
                value: product.customizable ? 'Yes — Personalized input supported' : 'Standard Edition',
              },
              { label: 'Studio Origin', value: product.specifications.origin },
            ].map((row) => (
              <div
                key={row.label}
                className="bg-white border border-[#E6E2D8] rounded-xl p-3.5"
              >
                <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                  {row.label}
                </p>
                <p className="text-sm font-bold text-[#111111] mt-1">{row.value}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'delivery' && (
          <div className="space-y-3 text-sm text-zinc-700 max-w-3xl leading-relaxed">
            <p>
              <strong>Estimated Dispatch &amp; Delivery:</strong> {product.deliveryDays}. Orders
              above ₹999 qualify for complimentary insured express shipping across India.
            </p>
            <p>
              <strong>Packaging:</strong> Precision-cut high-density foam inserts inside a rigid
              corrugated outer box ensure delicate edges arrive intact.
            </p>
            <p>
              <strong>Care Instructions:</strong> Wipe gently with a dry microfiber cloth. Avoid
              prolonged direct heat above 55°C for PLA items.
            </p>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E6E2D8] rounded-xl p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Customer Review Rating
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-2xl font-extrabold text-[#111111]">
                    {product.reviewCount > 0 ? product.rating.toFixed(1) : '0.0'}
                  </span>
                  <div className="flex items-center gap-0.5 text-[#C69A3B]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 ${
                          star <= Math.round(product.rating)
                            ? 'fill-[#C69A3B] text-[#C69A3B]'
                            : 'text-zinc-300'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-zinc-500">
                    ({product.reviewCount} customer {product.reviewCount === 1 ? 'review' : 'reviews'})
                  </span>
                </div>
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => openAuthModal('Sign in to write a review for this 3D print.')}
                  className="px-4 py-2 rounded-lg bg-[#111111] text-[#EAD28B] text-xs font-bold hover:bg-zinc-800 cursor-pointer self-start sm:self-center"
                >
                  Sign In to Write a Review
                </button>
              )}
            </div>

            {isAuthenticated && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!detail) return;
                  setSubmittingReview(true);
                  try {
                    const res = await productService.submitReview(detail.product.slug, {
                      rating: reviewRating,
                      title: reviewTitle.trim(),
                      comment: reviewComment.trim(),
                      variantLabel: detail.product.sizes[0],
                    });
                    setDetail((prev) =>
                      prev
                        ? {
                            ...prev,
                            product: {
                              ...prev.product,
                              rating: res.rating,
                              reviewCount: res.reviewCount,
                              reviews: [
                                res.review,
                                ...prev.product.reviews.filter((r) => r.id !== res.review.id),
                              ],
                            },
                          }
                        : prev
                    );
                    setReviewTitle('');
                    setReviewComment('');
                    pushToast({
                      title: 'Review published',
                      description: `Product rating updated to ${res.rating}★`,
                      variant: 'gold',
                    });
                  } catch (err) {
                    pushToast({
                      title: 'Could not submit review',
                      description: err instanceof Error ? err.message : 'Please try again',
                      variant: 'error',
                    });
                  } finally {
                    setSubmittingReview(false);
                  }
                }}
                className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#111111]">Write a Customer Review</h3>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= reviewRating
                              ? 'fill-[#C69A3B] text-[#C69A3B]'
                              : 'text-zinc-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Review headline (e.g. Clean layer lines & solid finish)"
                  className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm"
                />
                <textarea
                  required
                  minLength={4}
                  maxLength={1500}
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share print quality, finish, sizing, or delivery feedback..."
                  className="w-full p-3 rounded-lg border border-[#E6E2D8] text-sm"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-5 py-2.5 rounded-lg gold-shimmer-btn text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            )}

            {product.reviews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {product.reviews.map((rev) => (
                  <ReviewCard key={rev.id} review={rev} />
                ))}
              </div>
            ) : (
              <div className="bg-white border border-[#E6E2D8] rounded-xl p-6 text-center">
                <p className="text-sm font-bold text-[#111111]">
                  No customer reviews yet
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Product rating is calculated directly from customer reviews. Be the first to review!
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {related.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-[2px] gold-metallic-bg rounded-full" />
            <h2 className="text-xl sm:text-2xl font-bold text-[#111111]">You may also like</h2>
          </div>
          <ProductGrid products={related} />
        </section>
      )}

      {alsoBought.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-[2px] gold-metallic-bg rounded-full" />
            <h2 className="text-xl sm:text-2xl font-bold text-[#111111]">Customers also bought</h2>
          </div>
          <ProductGrid products={alsoBought} />
        </section>
      )}
    </div>
  );
};
