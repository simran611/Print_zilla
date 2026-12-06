import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorState } from './components/common/EmptyState';
import { Layout } from './components/layout/Layout';
import { StoreProvider } from './context/StoreContext';
import { HomePage } from './pages/HomePage';

const ShopPage = lazy(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CustomPrintPage = lazy(() =>
  import('./pages/CustomPrintPage').then((m) => ({ default: m.CustomPrintPage }))
);
const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderSuccessPage = lazy(() =>
  import('./pages/OrderSuccessPage').then((m) => ({ default: m.OrderSuccessPage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const ManageCatalogPage = lazy(() =>
  import('./pages/ManageCatalogPage').then((m) => ({ default: m.ManageCatalogPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const StaticInfoPage = lazy(() =>
  import('./pages/StaticInfoPage').then((m) => ({ default: m.StaticInfoPage }))
);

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
        <Layout>
          <Suspense fallback={<RouteLoadingFallback />}>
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
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/track-order" element={<AccountPage defaultTab="track" />} />
              <Route path="/info/:topic" element={<StaticInfoPage />} />
              <Route
                path="*"
                element={
                  <div className="py-16 px-4">
                    <ErrorState
                      title="Page Not Found"
                      message="The page you requested does not exist in our Print Zilla storefront."
                      onRetry={() => (window.location.href = '/')}
                    />
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </Layout>
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
