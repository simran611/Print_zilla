import React, { Component, lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorState } from './components/common/EmptyState';
import { Layout } from './components/layout/Layout';
import { ToastContainer } from './components/common/ToastContainer';
import { StoreProvider } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CustomPrintPage } from './pages/CustomPrintPage';
import { HomePage } from './pages/HomePage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ShopPage } from './pages/ShopPage';
import { StaticInfoPage } from './pages/StaticInfoPage';
import { WishlistPage } from './pages/WishlistPage';

function lazyWithRetry<T extends React.ComponentType<Record<string, unknown>>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      // Recover gracefully from stale chunk hashes after a new Vercel deployment
      if (typeof window !== 'undefined' && !window.sessionStorage.getItem('pz_chunk_reloaded')) {
        window.sessionStorage.setItem('pz_chunk_reloaded', '1');
        window.location.reload();
      }
      throw err;
    }
  });
}

const ManageCatalogPage = lazyWithRetry(() =>
  import('./pages/ManageCatalogPage').then((m) => ({ default: m.ManageCatalogPage }))
);
const AdminPage = lazyWithRetry(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const STUDIO_CONSOLE_PATH = (import.meta.env.VITE_ADMIN_PATH || '/ops-vault-9x7m').trim();

class RouteErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unable to render this view.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="py-16 px-4">
          <ErrorState
            title="Something went wrong"
            message={this.state.message}
            onRetry={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

function RouteLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="h-8 w-56 rounded-lg bg-zinc-100 animate-pulse mb-6" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="aspect-[3/4] rounded-xl bg-zinc-100 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <RouteErrorBoundary>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route
                path={STUDIO_CONSOLE_PATH}
                element={
                  <>
                    <AdminPage />
                    <ToastContainer />
                  </>
                }
              />
              <Route
                path="*"
                element={
                  <Layout>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/shop" element={<ShopPage />} />
                      <Route path="/product/:slug" element={<ProductDetailPage />} />
                      <Route path="/custom-printing" element={<CustomPrintPage />} />
                      <Route path="/cart" element={<CartPage />} />
                      <Route path="/checkout" element={<CheckoutPage />} />
                      <Route path="/order-success" element={<OrderSuccessPage />} />
                      <Route path="/wishlist" element={<WishlistPage />} />
                      <Route path="/account" element={<AccountPage defaultTab="orders" />} />
                      <Route path="/manage" element={<ManageCatalogPage />} />
                      <Route path="/track-order" element={<AccountPage defaultTab="track" />} />
                      <Route path="/info/:topic" element={<StaticInfoPage />} />
                      <Route
                        path="*"
                        element={
                          <div className="py-16 px-4">
                            <ErrorState
                              title="Page Not Found"
                              message="The page you requested does not exist in our Printora storefront."
                              onRetry={() => (window.location.href = '/')}
                            />
                          </div>
                        }
                      />
                    </Routes>
                  </Layout>
                }
              />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
