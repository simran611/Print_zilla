import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorState } from './components/common/EmptyState';
import { Layout } from './components/layout/Layout';
import { StoreProvider } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CustomPrintPage } from './pages/CustomPrintPage';
import { HomePage } from './pages/HomePage';
import { ManageCatalogPage } from './pages/ManageCatalogPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ShopPage } from './pages/ShopPage';
import { StaticInfoPage } from './pages/StaticInfoPage';
import { WishlistPage } from './pages/WishlistPage';

export function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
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
        </Layout>
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
