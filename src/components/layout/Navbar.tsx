import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Heart,
  Home,
  LayoutGrid,
  Menu,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { productService } from '../../services/productService';
import type { Category } from '../../types';
import { BrandLogo } from '../common/BrandLogo';
import { SearchBar } from './SearchBar';

export const Navbar: React.FC = () => {
  const {
    cartSummary,
    wishlistIds,
    isAuthenticated,
    user,
    openAuthModal,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    enablePushNotifications,
  } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pushState, setPushState] = useState<'default' | 'granted' | 'denied' | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    productService.getInitialCategories()
  );
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    productService
      .getCategories(controller.signal)
      .then(setCategories)
      .catch(() => {
        // Navbar retains instant cached/bootstrap categories if API unavailable
      });
    return () => controller.abort();
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs xl:text-[13px] font-semibold tracking-wide whitespace-nowrap transition-colors py-1 border-b-2 ${
      isActive
        ? 'text-[#111111] border-[#C69A3B]'
        : 'text-zinc-600 border-transparent hover:text-[#111111] hover:border-[#C69A3B]/50'
    }`;

  return (
    <>
      {/* Subtle Top Utility Announcement Bar */}
      <div className="bg-[#111111] text-white text-[11px] py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <p className="truncate">
            Free Insured Express Delivery on orders above{' '}
            <span className="text-[#EAD28B] font-semibold">₹999</span> • Precision 50-Micron 3D Prints
          </p>
          <div className="hidden sm:flex items-center gap-4 text-zinc-300 shrink-0">
            <Link to="/track-order" className="hover:text-[#EAD28B] transition">
              Track Order
            </Link>
            <Link to="/custom-printing" className="hover:text-[#EAD28B] transition">
              Custom STL Quote
            </Link>
            <Link to="/admin" className="text-[#EAD28B] hover:underline transition font-semibold">
              Admin Panel
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Marketplace Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E6E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {/* Primary Row: Logo + Search + Action Icons */}
          <div className="h-16 flex items-center justify-between gap-3 sm:gap-6">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-[#111111] hover:bg-zinc-100 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <BrandLogo size="md" />
            </div>

            {/* Desktop Search Bar */}
            <div className="hidden md:block flex-1 max-w-2xl">
              <SearchBar />
            </div>

            {/* Utility Actions */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {isAuthenticated ? (
                <Link
                  to="/account"
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] transition text-[#111111]"
                >
                  <User className="w-5 h-5 text-[#111111]" />
                  <div className="hidden xl:flex flex-col text-left leading-tight">
                    <span className="text-[10px] text-zinc-500">
                      Hello, {user.name.split(' ')[0]}
                    </span>
                    <span className="text-xs font-bold">Account</span>
                  </div>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('Log in or create an account to shop & track orders.')}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] transition text-[#111111] cursor-pointer"
                >
                  <User className="w-5 h-5 text-[#111111]" />
                  <div className="hidden xl:flex flex-col text-left leading-tight">
                    <span className="text-[10px] text-zinc-500">Sign In / OTP</span>
                    <span className="text-xs font-bold">Account</span>
                  </div>
                </button>
              )}

              {isAuthenticated && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    aria-label="Notifications"
                    className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] transition text-[#111111] cursor-pointer"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadNotificationsCount > 0 && (
                      <span className="absolute -top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C69A3B] text-[#111111] text-[10px] font-extrabold flex items-center justify-center">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E6E2D8] rounded-xl shadow-xl z-50 overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#FAF9F6] border-b border-[#E6E2D8] flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#111111]">Notifications</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void enablePushNotifications().then((ok) => {
                                if ('Notification' in window) {
                                  setPushState(Notification.permission);
                                } else if (ok) {
                                  setPushState('granted');
                                }
                              });
                            }}
                            className={`text-[11px] font-semibold cursor-pointer ${
                              pushState === 'granted'
                                ? 'text-emerald-700'
                                : pushState === 'denied'
                                  ? 'text-red-600'
                                  : 'text-[#9E7722] hover:underline'
                            }`}
                          >
                            {pushState === 'granted'
                              ? 'Push On'
                              : pushState === 'denied'
                                ? 'Push Blocked'
                                : 'Enable Alerts'}
                          </button>
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => void markAllNotificationsRead()}
                              className="text-[11px] font-semibold text-zinc-600 hover:text-[#111111] cursor-pointer"
                            >
                              Mark all read
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100">
                        {notifications.length === 0 ? (
                          <p className="px-4 py-6 text-xs text-center text-zinc-500">
                            No notifications yet. Order and quote updates will appear here.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (!n.isRead) void markNotificationRead(n.id);
                                setNotifOpen(false);
                                navigate(n.linkUrl || '/track-order');
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-[#FAF9F6] transition cursor-pointer ${
                                n.isRead ? 'opacity-70' : 'bg-[#FAF3DE]/25'
                              }`}
                            >
                              <p className="text-xs font-bold text-[#111111]">{n.title}</p>
                              <p className="text-[11px] text-zinc-600 mt-0.5">{n.body}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <Link
                to="/wishlist"
                className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF9F6] transition text-[#111111]"
                aria-label={`Wishlist (${wishlistIds.length} items)`}
              >
                <Heart className="w-5 h-5" />
                {wishlistIds.length > 0 && (
                  <span className="absolute -top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#111111] text-[#EAD28B] text-[10px] font-bold flex items-center justify-center">
                    {wishlistIds.length}
                  </span>
                )}
                <span className="hidden xl:inline text-xs font-semibold">Wishlist</span>
              </Link>

              <Link
                to="/cart"
                className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] hover:border-[#C69A3B] transition text-[#111111]"
                aria-label={`Cart (${cartSummary.itemCount} items)`}
              >
                <ShoppingBag className="w-5 h-5 text-[#9E7722]" />
                <span className="text-xs font-bold hidden sm:inline">Cart</span>
                <span className="min-w-[20px] h-5 px-1.5 rounded-full gold-metallic-bg text-[#111111] text-[11px] font-extrabold flex items-center justify-center">
                  {cartSummary.itemCount}
                </span>
              </Link>
            </div>
          </div>

          {/* Mobile Search Bar Row */}
          <div className="md:hidden pb-3">
            <SearchBar />
          </div>

          {/* Desktop Navigation Row */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center justify-between h-11 border-t border-zinc-100"
          >
            <div className="flex items-center gap-6">
              {/* Categories Mega-Dropdown Trigger */}
              <div
                className="relative"
                onMouseEnter={() => setCatMenuOpen(true)}
                onMouseLeave={() => setCatMenuOpen(false)}
              >
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111111] py-2 hover:text-[#9E7722] transition"
                >
                  <LayoutGrid className="w-4 h-4 text-[#9E7722]" />
                  Categories / Shop
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                </Link>

                {catMenuOpen && (
                  <div className="absolute left-0 top-full w-[540px] bg-white border border-[#E6E2D8] rounded-xl shadow-2xl p-4 grid grid-cols-2 gap-2 z-50">
                    {categories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/shop?category=${cat.slug}`}
                        onClick={() => setCatMenuOpen(false)}
                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#FAF9F6] transition"
                      >
                        <img
                          src={cat.image}
                          alt={cat.name}
                          className="w-9 h-9 rounded-md object-cover bg-[#FAF9F6] border border-zinc-100"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111111] truncate">{cat.name}</p>
                          <p className="text-[11px] text-zinc-500">{cat.itemCount} designs</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <NavLink
                to="/shop?section=new-arrivals"
                className={() =>
                  navLinkClass({ isActive: location.search.includes('new-arrivals') })
                }
              >
                New Arrivals
              </NavLink>
              <NavLink
                to="/shop?section=bestsellers"
                className={() =>
                  navLinkClass({ isActive: location.search.includes('bestsellers') })
                }
              >
                Best Sellers
              </NavLink>
              <NavLink to="/custom-printing" className={navLinkClass}>
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#C69A3B]" />
                  Customized Printing
                </span>
              </NavLink>
              <NavLink
                to="/shop?section=offers"
                className={() =>
                  navLinkClass({ isActive: location.search.includes('offers') })
                }
              >
                Offers
              </NavLink>
            </div>

            <div className="flex items-center gap-4 text-xs text-zinc-500">
              <span>Made to Order &amp; Ready-to-Ship</span>
              <span className="w-1 h-1 rounded-full bg-[#C69A3B]" />
              <Link to="/shop?section=under-500" className="font-semibold text-[#9E7722] hover:underline">
                Gifts Under ₹500
              </Link>
            </div>
          </nav>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col overflow-y-auto">
            <div className="p-4 border-b border-zinc-100 flex items-center justify-between">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-1 border-b border-zinc-100">
              {[
                { label: 'Shop All Products', to: '/shop' },
                { label: 'New Arrivals', to: '/shop?section=new-arrivals' },
                { label: 'Best Sellers', to: '/shop?section=bestsellers' },
                { label: 'Customized Printing', to: '/custom-printing' },
                { label: 'Offers & Deals', to: '/shop?section=offers' },
                { label: 'Gifts Under ₹500', to: '/shop?section=under-500' },
                { label: 'Track Order', to: '/track-order' },
                { label: 'My Account', to: '/account' },
              ].map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-[#111111] hover:bg-[#FAF9F6]"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-3">
                Explore Categories
              </p>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/shop?category=${cat.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 p-2 rounded-lg border border-zinc-100 hover:border-[#C69A3B] text-xs font-medium text-[#111111]"
                  >
                    <img src={cat.image} alt="" className="w-6 h-6 rounded object-cover" />
                    <span className="truncate">{cat.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E2D8] px-2 py-1.5 flex items-center justify-around"
      >
        <Link
          to="/"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            location.pathname === '/' ? 'text-[#9E7722]' : 'text-zinc-600'
          }`}
        >
          <Home className="w-5 h-5" />
          Home
        </Link>
        <Link
          to="/shop"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            location.pathname === '/shop' ? 'text-[#9E7722]' : 'text-zinc-600'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          Shop
        </Link>
        <Link
          to="/custom-printing"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            location.pathname === '/custom-printing' ? 'text-[#9E7722]' : 'text-zinc-600'
          }`}
        >
          <Sparkles className="w-5 h-5" />
          Custom
        </Link>
        <Link
          to="/wishlist"
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            location.pathname === '/wishlist' ? 'text-[#9E7722]' : 'text-zinc-600'
          }`}
        >
          <Heart className="w-5 h-5" />
          Wishlist
        </Link>
        <Link
          to="/cart"
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            location.pathname === '/cart' ? 'text-[#9E7722]' : 'text-zinc-600'
          }`}
        >
          <ShoppingBag className="w-5 h-5" />
          {cartSummary.itemCount > 0 && (
            <span className="absolute top-0 right-1.5 min-w-[16px] h-4 px-1 rounded-full gold-metallic-bg text-[#111111] text-[9px] font-extrabold flex items-center justify-center">
              {cartSummary.itemCount}
            </span>
          )}
          Cart
        </Link>
      </nav>
    </>
  );
};
