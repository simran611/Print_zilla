import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ADDRESSES,
  INITIAL_PAYMENT_METHODS,
  MOCK_USER,
} from '../data/mockUser';
import type {
  Address,
  CartItem,
  CartSummary,
  Order,
  PaymentMethodType,
  Product,
  SavedForLaterItem,
  SavedPaymentMethod,
  UserProfile,
} from '../types';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'gold' | 'error';
}

interface StoreContextValue {
  // Cart
  cart: CartItem[];
  savedForLater: SavedForLaterItem[];
  cartSummary: CartSummary;
  addToCart: (
    product: Product,
    options?: { size?: string; color?: string; customNote?: string; quantity?: number }
  ) => void;
  updateCartQuantity: (itemId: string, quantity: number) => void;
  removeFromCart: (itemId: string) => void;
  saveItemForLater: (itemId: string) => void;
  moveSavedToCart: (savedId: string) => void;
  removeSavedItem: (savedId: string) => void;
  clearCart: () => void;

  // Wishlist
  wishlistIds: string[];
  wishlistProducts: Product[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;

  // Search & Recently Viewed
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
  recentlyViewedIds: string[];
  recentlyViewedProducts: Product[];
  recordProductView: (product: Product) => void;

  // User, Addresses, Payment, Orders (placeholder until auth phase)
  user: UserProfile;
  isAuthenticated: boolean;
  loginDemo: () => void;
  logoutDemo: () => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => Address;
  removeAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  paymentMethods: SavedPaymentMethod[];
  orders: Order[];
  placeMockOrder: (params: {
    address: Address;
    paymentMethod: PaymentMethodType;
  }) => Order;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const STORAGE_KEY = 'print_zilla_store_v3';

interface PersistedState {
  cart: CartItem[];
  savedForLater: SavedForLaterItem[];
  wishlistItems: Product[];
  recentSearches: string[];
  recentlyViewedItems: Product[];
  addresses: Address[];
  orders: Order[];
  isAuthenticated: boolean;
  user: UserProfile;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        cart: parsed.cart ?? [],
        savedForLater: parsed.savedForLater ?? [],
        wishlistItems: parsed.wishlistItems ?? [],
        recentSearches: parsed.recentSearches ?? [],
        recentlyViewedItems: parsed.recentlyViewedItems ?? [],
        addresses: parsed.addresses?.length ? parsed.addresses : INITIAL_ADDRESSES,
        orders: parsed.orders ?? [],
        isAuthenticated: parsed.isAuthenticated ?? true,
        user: parsed.user ?? MOCK_USER,
      };
    }
  } catch {
    // Fallback to empty state if storage unavailable
  }

  return {
    cart: [],
    savedForLater: [],
    wishlistItems: [],
    recentSearches: [],
    recentlyViewedItems: [],
    addresses: INITIAL_ADDRESSES,
    orders: [],
    isAuthenticated: true,
    user: MOCK_USER,
  };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadState);
  const [paymentMethods] = useState<SavedPaymentMethod[]>(INITIAL_PAYMENT_METHODS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const addToCart: StoreContextValue['addToCart'] = (product, options) => {
    const size = options?.size ?? product.sizes[0] ?? 'Standard';
    const color = options?.color ?? product.colors[0]?.name ?? 'Default';
    const customNote = options?.customNote?.trim() || undefined;
    const qty = Math.max(1, options?.quantity ?? 1);
    const key = `${product.id}__${size}__${color}${customNote ? `__${customNote}` : ''}`;

    setState((prev) => {
      const existing = prev.cart.find((item) => item.id === key);
      if (existing) {
        return {
          ...prev,
          cart: prev.cart.map((item) =>
            item.id === key ? { ...item, quantity: item.quantity + qty } : item
          ),
        };
      }
      return {
        ...prev,
        cart: [
          ...prev.cart,
          {
            id: key,
            productId: product.id,
            product,
            selectedSize: size,
            selectedColor: color,
            customNote,
            quantity: qty,
          },
        ],
      };
    });

    pushToast({
      title: 'Added to Cart',
      description: `${product.name} (${size})`,
      variant: 'gold',
    });
  };

  const updateCartQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    setState((prev) => ({
      ...prev,
      cart: prev.cart.map((item) => (item.id === itemId ? { ...item, quantity } : item)),
    }));
  };

  const removeFromCart = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((item) => item.id !== itemId),
    }));
  };

  const saveItemForLater = (itemId: string) => {
    setState((prev) => {
      const target = prev.cart.find((c) => c.id === itemId);
      if (!target) return prev;
      const alreadySaved = prev.savedForLater.some((s) => s.id === target.id);
      return {
        ...prev,
        cart: prev.cart.filter((c) => c.id !== itemId),
        savedForLater: alreadySaved
          ? prev.savedForLater
          : [
              ...prev.savedForLater,
              {
                id: target.id,
                product: target.product,
                selectedSize: target.selectedSize,
                selectedColor: target.selectedColor,
                customNote: target.customNote,
              },
            ],
      };
    });
    pushToast({ title: 'Saved for later' });
  };

  const moveSavedToCart = (savedId: string) => {
    const target = state.savedForLater.find((s) => s.id === savedId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      savedForLater: prev.savedForLater.filter((s) => s.id !== savedId),
    }));
    addToCart(target.product, {
      size: target.selectedSize,
      color: target.selectedColor,
      customNote: target.customNote,
      quantity: 1,
    });
  };

  const removeSavedItem = (savedId: string) => {
    setState((prev) => ({
      ...prev,
      savedForLater: prev.savedForLater.filter((s) => s.id !== savedId),
    }));
  };

  const clearCart = () => {
    setState((prev) => ({ ...prev, cart: [] }));
  };

  const cartSummary = useMemo<CartSummary>(() => {
    const freeDeliveryThreshold = 999;
    const subtotalOriginal = state.cart.reduce(
      (sum, item) => sum + item.product.originalPrice * item.quantity,
      0
    );
    const subtotalDiscounted = state.cart.reduce(
      (sum, item) => sum + item.product.price * item.quantity,
      0
    );
    const totalDiscount = Math.max(0, subtotalOriginal - subtotalDiscounted);
    const deliveryFee =
      subtotalDiscounted === 0 || subtotalDiscounted >= freeDeliveryThreshold ? 0 : 79;
    const grandTotal = subtotalDiscounted + deliveryFee;
    const itemCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);

    return {
      subtotalOriginal,
      subtotalDiscounted,
      totalDiscount,
      deliveryFee,
      freeDeliveryThreshold,
      grandTotal,
      itemCount,
    };
  }, [state.cart]);

  const wishlistIds = useMemo(
    () => state.wishlistItems.map((p) => p.id),
    [state.wishlistItems]
  );

  const isWishlisted = (productId: string) => wishlistIds.includes(productId);

  const toggleWishlist = (product: Product) => {
    const exists = wishlistIds.includes(product.id);
    setState((prev) => ({
      ...prev,
      wishlistItems: exists
        ? prev.wishlistItems.filter((item) => item.id !== product.id)
        : [product, ...prev.wishlistItems],
    }));
    pushToast({
      title: exists ? 'Removed from Wishlist' : 'Saved to Wishlist',
      description: product.name,
      variant: exists ? 'default' : 'gold',
    });
  };

  const addRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      recentSearches: [
        clean,
        ...prev.recentSearches.filter((s) => s.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 6),
    }));
  };

  const clearRecentSearches = () => {
    setState((prev) => ({ ...prev, recentSearches: [] }));
  };

  const recordProductView = (product: Product) => {
    setState((prev) => ({
      ...prev,
      recentlyViewedItems: [
        product,
        ...prev.recentlyViewedItems.filter((item) => item.id !== product.id),
      ].slice(0, 10),
    }));
  };

  const recentlyViewedIds = useMemo(
    () => state.recentlyViewedItems.map((p) => p.id),
    [state.recentlyViewedItems]
  );

  const loginDemo = () => {
    setState((prev) => ({ ...prev, isAuthenticated: true }));
    pushToast({ title: 'Signed in as Aarav Mehta', variant: 'gold' });
  };

  const logoutDemo = () => {
    setState((prev) => ({ ...prev, isAuthenticated: false }));
    pushToast({ title: 'Signed out successfully' });
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setState((prev) => ({ ...prev, user: { ...prev.user, ...updates } }));
    pushToast({ title: 'Profile updated', variant: 'gold' });
  };

  const addAddress = (addr: Omit<Address, 'id'>): Address => {
    const newAddr: Address = {
      ...addr,
      id: `addr-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      addresses: addr.isDefault
        ? [newAddr, ...prev.addresses.map((a) => ({ ...a, isDefault: false }))]
        : [...prev.addresses, newAddr],
    }));
    pushToast({ title: 'Delivery address saved', variant: 'gold' });
    return newAddr;
  };

  const removeAddress = (id: string) => {
    setState((prev) => ({
      ...prev,
      addresses: prev.addresses.filter((a) => a.id !== id),
    }));
  };

  const setDefaultAddress = (id: string) => {
    setState((prev) => ({
      ...prev,
      addresses: prev.addresses.map((a) => ({ ...a, isDefault: a.id === id })),
    }));
  };

  const placeMockOrder: StoreContextValue['placeMockOrder'] = ({
    address,
    paymentMethod,
  }) => {
    const randomDigits = Math.floor(100000 + Math.random() * 899999);
    const newOrder: Order = {
      id: `#PZ${randomDigits}`,
      createdAt: '04 Dec 2026',
      estimatedDelivery: '09 Dec 2026',
      status: 'Order Placed',
      items: [...state.cart],
      address,
      paymentMethod,
      subtotalOriginal: cartSummary.subtotalOriginal,
      discount: cartSummary.totalDiscount,
      deliveryFee: cartSummary.deliveryFee,
      totalAmount: cartSummary.grandTotal,
      timeline: [
        { label: 'Order Placed', date: 'Just now', completed: true, current: true },
        { label: '3D Printing in Progress', date: 'Scheduled today', completed: false },
        { label: 'Quality Inspection', date: 'Pending', completed: false },
        { label: 'Shipped', date: 'Pending', completed: false },
        { label: 'Delivered', date: 'Est. 09 Dec', completed: false },
      ],
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      cart: [],
    }));

    return newOrder;
  };

  return (
    <StoreContext.Provider
      value={{
        cart: state.cart,
        savedForLater: state.savedForLater,
        cartSummary,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        saveItemForLater,
        moveSavedToCart,
        removeSavedItem,
        clearCart,
        wishlistIds,
        wishlistProducts: state.wishlistItems,
        isWishlisted,
        toggleWishlist,
        recentSearches: state.recentSearches,
        addRecentSearch,
        clearRecentSearches,
        recentlyViewedIds,
        recentlyViewedProducts: state.recentlyViewedItems,
        recordProductView,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        loginDemo,
        logoutDemo,
        updateProfile,
        addresses: state.addresses,
        addAddress,
        removeAddress,
        setDefaultAddress,
        paymentMethods,
        orders: state.orders,
        placeMockOrder,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
