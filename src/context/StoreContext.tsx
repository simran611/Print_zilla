import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { trackStoreEvent } from '../services/analyticsTracker';
import { openRazorpayCheckout } from '../utils/razorpay';
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  getAuthToken,
  getOrCreateDeviceId,
  resolveMediaUrl,
  setAuthToken,
} from '../services/apiClient';
import type {
  Address,
  CartItem,
  CartSummary,
  MaterialType,
  Order,
  OrderReturnRequestItem,
  OrderStatus,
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

export interface UserNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  linkUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface OptionalSignupAddress {
  label: 'Home' | 'Work' | 'Studio';
  fullName?: string;
  phone?: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface AddToCartOptions {
  size?: string;
  color?: string;
  customWeightGrams?: number;
  customNote?: string;
  quantity?: number;
}

interface StoreContextValue {
  // Cart
  cart: CartItem[];
  savedForLater: SavedForLaterItem[];
  cartSummary: CartSummary;
  addToCart: (product: Product, options?: AddToCartOptions) => boolean;
  buyNow: (product: Product, options?: AddToCartOptions) => Promise<boolean>;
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

  // User, Auth Modal, OTP, 6-month Device Session & Soft-Delete Addresses
  user: UserProfile;
  isAuthenticated: boolean;
  authLoading: boolean;
  authModalOpen: boolean;
  authModalReason: string | null;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  requestPhoneOtp: (phone: string) => Promise<{
    sent: boolean;
    phone: string;
    deliveryMode?: 'sms' | 'demo';
    devOtp?: string;
  }>;
  verifyPhoneOtp: (params: {
    phone: string;
    otp: string;
    fullName?: string;
    email?: string;
    password?: string;
    address?: OptionalSignupAddress;
  }) => Promise<void>;
  loginWithPassword: (params: { emailOrPhone: string; password: string }) => Promise<void>;
  loginWithGoogle: (
    payload: string | { idToken?: string; code?: string; redirectUri?: string }
  ) => Promise<void>;
  registerWithPassword: (params: {
    fullName: string;
    phone?: string;
    email?: string;
    password: string;
    address?: OptionalSignupAddress;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;

  appliedCoupon: { code: string; title: string; discountInr: number } | null;
  applyCouponCode: (code: string) => Promise<{ code: string; title: string; discountInr: number }>;
  clearCouponCode: () => void;
  refreshCheckoutPricing: () => Promise<void>;

  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => Promise<Address>;
  removeAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
  paymentMethods: SavedPaymentMethod[];
  orders: Order[];
  placeOrder: (params: {
    address: Address;
    paymentMethod: PaymentMethodType;
    couponCode?: string;
    isGift?: boolean;
    giftMessage?: string;
    gstin?: string;
  }) => Promise<Order>;
  cancelOrder: (orderNumber: string, reason?: string) => Promise<Order>;
  requestOrderReturn: (
    orderNumber: string,
    payload: {
      type: 'RETURN' | 'REPLACEMENT';
      reason: string;
      note?: string;
      photoUrl?: string;
    }
  ) => Promise<void>;
  reorderItems: (order: Order) => Promise<void>;

  // Notifications & Web Push (app closed support)
  notifications: UserNotification[];
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  enablePushNotifications: () => Promise<boolean>;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const LOCAL_PREFS_KEY = 'printora_prefs_v1';
const LOCAL_GUEST_CART_KEY = 'printora_guest_cart_v1';
const FREE_DELIVERY_THRESHOLD_INR = 999;
const STANDARD_DELIVERY_FEE_INR = 79;

interface StoreDeliveryConfig {
  freeDeliveryThreshold: number;
  standardDeliveryFee: number;
}

function calculateFrontendDeliveryFee(
  merchandiseSubtotalInr: number,
  itemCount: number,
  config: StoreDeliveryConfig
): number {
  if (itemCount <= 0 || merchandiseSubtotalInr <= 0 || config.standardDeliveryFee <= 0) {
    return 0;
  }
  if (
    config.freeDeliveryThreshold > 0 &&
    merchandiseSubtotalInr >= config.freeDeliveryThreshold
  ) {
    return 0;
  }
  return config.standardDeliveryFee;
}

const EMPTY_CART_SUMMARY: CartSummary = {
  subtotalOriginal: 0,
  subtotalDiscounted: 0,
  totalDiscount: 0,
  deliveryFee: 0,
  standardDeliveryFee: STANDARD_DELIVERY_FEE_INR,
  freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
  grandTotal: 0,
  itemCount: 0,
};

function computeCartSummary(
  items: CartItem[],
  config: StoreDeliveryConfig = {
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
    standardDeliveryFee: STANDARD_DELIVERY_FEE_INR,
  }
): CartSummary {
  let itemCount = 0;
  let subtotalDiscounted = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotalDiscounted += item.product.price * item.quantity;
  }
  const deliveryFee = calculateFrontendDeliveryFee(subtotalDiscounted, itemCount, config);
  return {
    subtotalOriginal: subtotalDiscounted,
    subtotalDiscounted,
    totalDiscount: 0,
    bulkDiscountPercent: 0,
    bulkDiscountInr: 0,
    deliveryFee,
    standardDeliveryFee: config.standardDeliveryFee,
    freeDeliveryThreshold: config.freeDeliveryThreshold,
    grandTotal: subtotalDiscounted + deliveryFee,
    itemCount,
  };
}

function loadLocalGuestCart(): { items: CartItem[]; savedForLater: SavedForLaterItem[] } {
  try {
    const raw = localStorage.getItem(LOCAL_GUEST_CART_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        items?: CartItem[];
        savedForLater?: SavedForLaterItem[];
      };
      return {
        items: parsed.items ?? [],
        savedForLater: parsed.savedForLater ?? [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return { items: [], savedForLater: [] };
}

function saveLocalGuestCart(items: CartItem[], savedForLater: SavedForLaterItem[]): void {
  try {
    localStorage.setItem(LOCAL_GUEST_CART_KEY, JSON.stringify({ items, savedForLater }));
  } catch {
    // ignore storage errors
  }
}

function clearLocalGuestCart(): void {
  try {
    localStorage.removeItem(LOCAL_GUEST_CART_KEY);
  } catch {
    // ignore storage errors
  }
}

const EMPTY_USER: UserProfile = {
  name: 'Guest',
  email: '',
  phone: '',
  memberSince: new Date().getFullYear().toString(),
  tier: 'Standard',
};

interface BackendCartLine {
  id: string;
  productId: string;
  slug: string;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  selectedSize: string;
  selectedColor: string;
  material: MaterialType;
  unitPriceInr: number;
  unitMrpInr: number;
  quantity: number;
  customWeightGrams?: number;
  customNote?: string | null;
}

interface BackendCartResponse {
  items: BackendCartLine[];
  savedForLater: BackendCartLine[];
  summary: {
    itemCount: number;
    subtotalMrpInr: number;
    subtotalInr: number;
    discountInr: number;
    bulkDiscountPercent?: number;
    bulkDiscountInr?: number;
    deliveryFeeInr: number;
    standardDeliveryFeeInr?: number;
    freeDeliveryThresholdInr?: number;
    totalInr: number;
    freeDeliveryRemainingInr: number;
  };
}

interface BackendOrderPayload {
  id: string;
  createdAt: string;
  estimatedDelivery: string;
  status: string;
  paymentStatus?: string;
  paymentMethod: PaymentMethodType;
  subtotalMrpInr: number;
  discountInr: number;
  couponCode?: string | null;
  couponDiscountInr?: number;
  deliveryFeeInr: number;
  totalAmount: number;
  isGift?: boolean;
  giftMessage?: string | null;
  gstin?: string | null;
  address: Address;
  items: Array<{
    id: string;
    productId: string | null;
    name: string;
    imageUrl: string | null;
    selectedSize: string;
    selectedColor: string;
    material: MaterialType;
    customNote?: string;
    quantity: number;
    unitPriceInr: number;
    unitMrpInr: number;
  }>;
  statusHistory?: Array<{
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
  returnRequests?: OrderReturnRequestItem[];
}

function mapStatusToUi(raw: string): OrderStatus | 'Cancelled' {
  switch (raw) {
    case 'CANCELLED':
      return 'Cancelled';
    case 'PRINTING':
      return '3D Printing in Progress';
    case 'QUALITY_INSPECTION':
      return 'Quality Inspection';
    case 'SHIPPED':
      return 'Shipped';
    case 'DELIVERED':
      return 'Delivered';
    default:
      return 'Order Placed';
  }
}

function mapBackendCartLine(line: BackendCartLine): CartItem {
  const placeholderProduct: Product = {
    id: line.productId,
    slug: line.slug,
    name: line.name,
    shortDescription: '',
    description: '',
    categoryId: '',
    categoryName: line.categoryName,
    images: [line.imageUrl ? resolveMediaUrl(line.imageUrl) : '/images/hero-showcase.jpg'],
    originalPrice: line.unitMrpInr,
    price: line.unitPriceInr,
    discountPercent: 0,
    rating: 0,
    reviewCount: 0,
    badges: [],
    sizes: [line.selectedSize],
    colors: [{ name: line.selectedColor, hex: '#18181B' }],
    material: line.material,
    customizable: false,
    inStock: true,
    stockCount: 25,
    deliveryDays: '3–5 business days',
    tags: [],
    sections: [],
    specifications: {
      material: line.material,
      dimensions: 'Standard',
      weight: 'Estimated',
      layerResolution: '0.16 mm',
      finish: 'Studio Finish',
      origin: 'Printora Studio',
    },
    reviews: [],
  };

  return {
    id: line.id,
    productId: line.productId,
    product: placeholderProduct,
    selectedSize: line.selectedSize,
    selectedColor: line.selectedColor,
    customWeightGrams: line.customWeightGrams,
    customNote: line.customNote ?? undefined,
    quantity: line.quantity,
  };
}

function mapBackendOrder(o: BackendOrderPayload): Order {
  const mappedStatus = mapStatusToUi(o.status);
  const stages: OrderStatus[] = [
    'Order Placed',
    '3D Printing in Progress',
    'Quality Inspection',
    'Shipped',
    'Delivered',
  ];
  const currentIdx = mappedStatus === 'Cancelled' ? 0 : Math.max(0, stages.indexOf(mappedStatus));

  return {
    id: o.id,
    createdAt: new Date(o.createdAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    estimatedDelivery: o.estimatedDelivery,
    status: mappedStatus,
    paymentStatus: o.paymentStatus,
    address: o.address,
    paymentMethod: o.paymentMethod,
    subtotalOriginal: o.subtotalMrpInr,
    discount: o.discountInr,
    couponCode: o.couponCode ?? null,
    couponDiscountInr: o.couponDiscountInr ?? 0,
    deliveryFee: o.deliveryFeeInr,
    totalAmount: o.totalAmount,
    isGift: o.isGift,
    giftMessage: o.giftMessage ?? null,
    gstin: o.gstin ?? null,
    returnRequests: o.returnRequests ?? [],
    items: o.items.map((item) => ({
      id: item.id,
      productId: item.productId ?? item.id,
      selectedSize: item.selectedSize,
      selectedColor: item.selectedColor,
      customNote: item.customNote,
      quantity: item.quantity,
      product: {
        id: item.productId ?? item.id,
        slug: item.id,
        name: item.name,
        shortDescription: '',
        description: '',
        categoryId: '',
        categoryName: '',
        images: [item.imageUrl ? resolveMediaUrl(item.imageUrl) : '/images/hero-showcase.jpg'],
        originalPrice: item.unitMrpInr,
        price: item.unitPriceInr,
        discountPercent: 0,
        rating: 0,
        reviewCount: 0,
        badges: [],
        sizes: [item.selectedSize],
        colors: [{ name: item.selectedColor, hex: '#18181B' }],
        material: item.material,
        customizable: false,
        inStock: true,
        stockCount: 10,
        deliveryDays: '3–5 business days',
        tags: [],
        sections: [],
        specifications: {
          material: item.material,
          dimensions: 'Standard',
          weight: 'Estimated',
          layerResolution: '0.16 mm',
          finish: 'Studio Finish',
          origin: 'Printora Studio',
        },
        reviews: [],
      },
    })),
    timeline: stages.map((label, idx) => ({
      label,
      date: idx <= currentIdx ? 'Completed' : 'Pending',
      completed: idx < currentIdx || (idx === 0 && currentIdx === 0),
      current: idx === currentIdx,
    })),
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function loadLocalPrefs(): {
  wishlistItems: Product[];
  recentSearches: string[];
  recentlyViewedItems: Product[];
} {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        wishlistItems?: Product[];
        recentSearches?: string[];
        recentlyViewedItems?: Product[];
      };
      return {
        wishlistItems: parsed.wishlistItems ?? [],
        recentSearches: parsed.recentSearches ?? [],
        recentlyViewedItems: parsed.recentlyViewedItems ?? [],
      };
    }
  } catch {
    // ignore
  }
  return { wishlistItems: [], recentSearches: [], recentlyViewedItems: [] };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialPrefs = useMemo(() => loadLocalPrefs(), []);
  const [wishlistItems, setWishlistItems] = useState<Product[]>(initialPrefs.wishlistItems);
  const [recentSearches, setRecentSearches] = useState<string[]>(initialPrefs.recentSearches);
  const [recentlyViewedItems, setRecentlyViewedItems] = useState<Product[]>(
    initialPrefs.recentlyViewedItems
  );

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(Boolean(getAuthToken()));
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(getAuthToken()));
  const [user, setUser] = useState<UserProfile>(EMPTY_USER);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [savedForLater, setSavedForLater] = useState<SavedForLaterItem[]>([]);
  const [deliveryConfig, setDeliveryConfig] = useState<StoreDeliveryConfig>({
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_INR,
    standardDeliveryFee: STANDARD_DELIVERY_FEE_INR,
  });
  const deliveryConfigRef = useRef<StoreDeliveryConfig>(deliveryConfig);
  useEffect(() => {
    deliveryConfigRef.current = deliveryConfig;
  }, [deliveryConfig]);
  const [cartSummary, setCartSummary] = useState<CartSummary>(EMPTY_CART_SUMMARY);
  const [orders, setOrders] = useState<Order[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    title: string;
    discountInr: number;
  } | null>(null);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const pendingOnlineOrderRef = useRef<{
    id: string;
    signature: string;
  } | null>(null);
  const paymentMethods = useMemo<SavedPaymentMethod[]>(() => {
    const seen = new Set<PaymentMethodType>();
    const list: SavedPaymentMethod[] = [];
    for (const order of orders) {
      if (seen.has(order.paymentMethod)) continue;
      seen.add(order.paymentMethod);
      list.push({
        id: `pm-${order.paymentMethod.toLowerCase()}`,
        type: order.paymentMethod,
        label:
          order.paymentMethod === 'UPI'
            ? 'UPI'
            : order.paymentMethod === 'CARD'
              ? 'Credit / Debit Card'
              : order.paymentMethod === 'COD'
                ? 'Cash on Delivery'
                : 'Net Banking & Wallets',
        detail: `Used on order ${order.id}`,
        isDefault: list.length === 0,
      });
    }
    return list;
  }, [orders]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_PREFS_KEY,
        JSON.stringify({ wishlistItems, recentSearches, recentlyViewedItems })
      );
    } catch {
      // ignore storage errors
    }
  }, [wishlistItems, recentSearches, recentlyViewedItems]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const navigate = useNavigate();

  const pendingCartAddRef = useRef<{
    product: Product;
    options?: AddToCartOptions;
    goToCheckout?: boolean;
  } | null>(null);

  const openAuthModal = (reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
    pendingCartAddRef.current = null;
  };

  const applyCartPayload = useCallback((res: BackendCartResponse) => {
    pendingOnlineOrderRef.current = null;
    const nextConfig: StoreDeliveryConfig = {
      freeDeliveryThreshold:
        res.summary.freeDeliveryThresholdInr ?? deliveryConfigRef.current.freeDeliveryThreshold,
      standardDeliveryFee:
        res.summary.standardDeliveryFeeInr ?? deliveryConfigRef.current.standardDeliveryFee,
    };
    deliveryConfigRef.current = nextConfig;
    setDeliveryConfig(nextConfig);
    setCart(res.items.map(mapBackendCartLine));
    setSavedForLater(
      res.savedForLater.map((s) => {
        const mapped = mapBackendCartLine(s);
        return {
          id: mapped.id,
          product: mapped.product,
          selectedSize: mapped.selectedSize,
          selectedColor: mapped.selectedColor,
          customNote: mapped.customNote,
        };
      })
    );
    setCartSummary({
      subtotalOriginal: res.summary.subtotalInr,
      subtotalDiscounted: res.summary.subtotalInr,
      totalDiscount: 0,
      bulkDiscountPercent: 0,
      bulkDiscountInr: 0,
      deliveryFee: res.summary.deliveryFeeInr,
      standardDeliveryFee: nextConfig.standardDeliveryFee,
      freeDeliveryThreshold: nextConfig.freeDeliveryThreshold,
      grandTotal: res.summary.totalInr,
      itemCount: res.summary.itemCount,
    });
  }, []);

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !getAuthToken()
    ) {
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const keyRes = await apiGet<{ publicKey: string | null; enabled: boolean }>(
        '/api/v1/notifications/vapid-public-key'
      );
      if (!keyRes.enabled || !keyRes.publicKey) return false;

      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return false;
      } else if (Notification.permission !== 'granted') {
        return false;
      }

      const existingSub = await reg.pushManager.getSubscription();
      const sub =
        existingSub ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey) as unknown as BufferSource,
        }));

      const subJson = sub.toJSON();
      if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
        await apiPost('/api/v1/notifications/push-subscribe', {
          deviceId: getOrCreateDeviceId(),
          subscription: {
            endpoint: subJson.endpoint,
            keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth },
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const applyLocalGuestCart = useCallback(
    (nextItems: CartItem[], nextSaved: SavedForLaterItem[]) => {
      setCart(nextItems);
      setSavedForLater(nextSaved);
      setCartSummary(computeCartSummary(nextItems, deliveryConfigRef.current));
      saveLocalGuestCart(nextItems, nextSaved);
    },
    []
  );

  const refreshDeliveryConfig = useCallback(async () => {
    try {
      const res = await apiGet<{
        freeShippingThresholdInr?: number;
        standardDeliveryFeeInr?: number;
      }>('/api/v1/settings/public');
      const nextConfig: StoreDeliveryConfig = {
        freeDeliveryThreshold:
          typeof res.freeShippingThresholdInr === 'number'
            ? Math.max(0, res.freeShippingThresholdInr)
            : deliveryConfigRef.current.freeDeliveryThreshold,
        standardDeliveryFee:
          typeof res.standardDeliveryFeeInr === 'number'
            ? Math.max(0, res.standardDeliveryFeeInr)
            : deliveryConfigRef.current.standardDeliveryFee,
      };
      deliveryConfigRef.current = nextConfig;
      setDeliveryConfig(nextConfig);
      pendingOnlineOrderRef.current = null;
      setCartSummary((prev) => {
        const deliveryFee = calculateFrontendDeliveryFee(
          prev.subtotalDiscounted,
          prev.itemCount,
          nextConfig
        );
        return {
          ...prev,
          deliveryFee,
          standardDeliveryFee: nextConfig.standardDeliveryFee,
          freeDeliveryThreshold: nextConfig.freeDeliveryThreshold,
          grandTotal: prev.subtotalDiscounted + deliveryFee,
        };
      });
    } catch {
      // keep active delivery configuration on network glitch
    }
  }, []);

  const refreshCheckoutPricing = useCallback(async () => {
    await refreshDeliveryConfig();
    if (getAuthToken()) {
      try {
        const cartRes = await apiGet<BackendCartResponse>('/api/v1/cart');
        applyCartPayload(cartRes);
      } catch {
        // keep current cart summary if transient error occurs
      }
    }
  }, [applyCartPayload, refreshDeliveryConfig]);

  useEffect(() => {
    void refreshDeliveryConfig();
  }, [refreshDeliveryConfig]);

  const hydrateGuestCart = useCallback(async () => {
    const localFallback = loadLocalGuestCart();
    try {
      const cartRes = await apiGet<BackendCartResponse>('/api/v1/cart');
      if (cartRes.items.length === 0 && cartRes.savedForLater.length === 0 && localFallback.items.length > 0) {
        applyLocalGuestCart(localFallback.items, localFallback.savedForLater);
        return;
      }
      applyCartPayload(cartRes);
    } catch {
      if (localFallback.items.length > 0 || localFallback.savedForLater.length > 0) {
        applyLocalGuestCart(localFallback.items, localFallback.savedForLater);
      }
    }
  }, [applyCartPayload, applyLocalGuestCart]);

  const hydrateAuthenticatedSession = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setIsAuthenticated(false);
      await hydrateGuestCart();
      setAuthLoading(false);
      return;
    }
    setAuthLoading(true);
    try {
      const localFallback = loadLocalGuestCart();
      if (localFallback.items.length > 0) {
        for (const item of localFallback.items) {
          const matchingVariant = item.product.variantOptions?.find(
            (v) => v.sizeLabel === item.selectedSize && v.colorName === item.selectedColor
          );
          await apiPost('/api/v1/cart/items', {
            productId: item.productId,
            variantSku: matchingVariant?.sku,
            sizeLabel: item.selectedSize,
            colorName: item.selectedColor,
            quantity: item.quantity,
            customWeightGrams: item.customWeightGrams,
            customNote: item.customNote || undefined,
          }).catch(() => {});
        }
        clearLocalGuestCart();
      }

      await apiPost('/api/v1/cart/merge').catch(() => {});

      const [meRes, cartRes, ordRes, notifRes] = await Promise.all([
        apiGet<{
          user: {
            fullName: string;
            email: string | null;
            phone: string | null;
            tier: string;
            rewardPoints?: number;
            createdAt: string;
          };
          addresses: Address[];
        }>('/api/v1/auth/me'),
        apiGet<BackendCartResponse>('/api/v1/cart'),
        apiGet<{ items: BackendOrderPayload[] }>('/api/v1/orders'),
        apiGet<{ items: UserNotification[] }>('/api/v1/notifications'),
      ]);

      setUser({
        name: meRes.user.fullName,
        email: meRes.user.email ?? '',
        phone: meRes.user.phone ?? '',
        memberSince: new Date(meRes.user.createdAt).toLocaleDateString('en-IN', {
          month: 'short',
          year: 'numeric',
        }),
        tier: meRes.user.tier === 'Gold Atelier Member' ? 'Gold Atelier Member' : 'Standard',
        rewardPoints: meRes.user.rewardPoints ?? 0,
      });
      setAddresses(meRes.addresses);
      applyCartPayload(cartRes);
      setOrders(ordRes.items.map(mapBackendOrder));
      setNotifications(notifRes.items);
      setIsAuthenticated(true);
      void enablePushNotifications();
    } catch (err) {
      setAuthToken(null);
      setIsAuthenticated(false);
      setUser(EMPTY_USER);
      setCart([]);
      setOrders([]);
      if (err instanceof Error && /blocked|banned|6 months/i.test(err.message)) {
        pushToast({ title: 'Session Alert', description: err.message, variant: 'error' });
      }
      await hydrateGuestCart();
    } finally {
      setAuthLoading(false);
    }
  }, [applyCartPayload, enablePushNotifications, hydrateGuestCart, pushToast]);

  const googleCallbackHandledRef = useRef(false);

  useEffect(() => {
    void hydrateAuthenticatedSession();
  }, [hydrateAuthenticatedSession]);

  useEffect(() => {
    for (const n of notifications) {
      seenNotificationIdsRef.current.add(n.id);
    }
  }, [notifications]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void apiGet<{ items: UserNotification[] }>('/api/v1/notifications')
        .then((res) => {
          const newest = res.items.find(
            (item) => !item.isRead && !seenNotificationIdsRef.current.has(item.id)
          );
          if (newest) {
            pushToast({ title: newest.title, description: newest.body, variant: 'gold' });
          }
          setNotifications(res.items);
        })
        .catch(() => {});
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [isAuthenticated, pushToast]);

  const requestPhoneOtp: StoreContextValue['requestPhoneOtp'] = async (phone) => {
    return apiPost('/api/v1/auth/otp/request', { phone, purpose: 'LOGIN' });
  };

  const executeAddToCart = useCallback(
    async (
      product: Product,
      options?: AddToCartOptions,
      behavior?: { silentToast?: boolean }
    ): Promise<boolean> => {
      const customWeight =
        typeof options?.customWeightGrams === 'number' &&
        Number.isFinite(options.customWeightGrams) &&
        options.customWeightGrams >= 5 &&
        options.customWeightGrams <= 5000
          ? Math.round(options.customWeightGrams)
          : undefined;
      const size = customWeight ? `${customWeight}g (Custom)` : options?.size ?? product.sizes[0] ?? 'Standard';
      const color = options?.color ?? product.colors[0]?.name ?? 'Obsidian Black';
      const qty = Math.max(1, options?.quantity ?? 1);
      const note = options?.customNote?.trim() || undefined;
      const matchingVariant = product.variantOptions?.find(
        (v) => v.sizeLabel === (options?.size ?? product.sizes[0]) && v.colorName === color
      );

      try {
        const res = await apiPost<BackendCartResponse>('/api/v1/cart/items', {
          productId: product.id,
          variantSku: matchingVariant?.sku,
          sizeLabel: options?.size ?? product.sizes[0] ?? 'Standard',
          colorName: color,
          quantity: qty,
          customWeightGrams: customWeight,
          customNote: note,
        });
        clearLocalGuestCart();
        applyCartPayload(res);
        trackStoreEvent({
          eventType: behavior?.silentToast ? 'BUY_NOW' : 'ADD_TO_CART',
          productId: product.id,
          productName: product.name,
          categoryName: product.categoryName,
          quantity: qty,
        });
        if (!behavior?.silentToast) {
          pushToast({
            title: 'Added to Cart',
            description: `${product.name} (${size})`,
            variant: 'gold',
          });
        }
        return true;
      } catch (err) {
        pushToast({
          title: 'Unable to add item',
          description: err instanceof Error ? err.message : 'Please try again',
          variant: 'error',
        });
        return false;
      }
    },
    [applyCartPayload, pushToast]
  );

  const finalizeAuthenticatedSession = useCallback(
    async (authRes: {
      token: string;
      user: {
        fullName: string;
        email: string | null;
        phone: string | null;
        tier: string;
        createdAt: string;
      };
      addresses: Address[];
    }) => {
      setAuthToken(authRes.token);
      setUser({
        name: authRes.user.fullName,
        email: authRes.user.email ?? '',
        phone: authRes.user.phone ?? '',
        memberSince: new Date(authRes.user.createdAt).toLocaleDateString('en-IN', {
          month: 'short',
          year: 'numeric',
        }),
        tier: authRes.user.tier === 'Gold Atelier Member' ? 'Gold Atelier Member' : 'Standard',
      });
      setAddresses(authRes.addresses);

      const localFallback = loadLocalGuestCart();
      const pending = pendingCartAddRef.current;
      pendingCartAddRef.current = null;

      if (localFallback.items.length > 0) {
        await Promise.all(
          localFallback.items.map((item) => {
            const matchingVariant = item.product.variantOptions?.find(
              (v) => v.sizeLabel === item.selectedSize && v.colorName === item.selectedColor
            );
            return apiPost('/api/v1/cart/items', {
              productId: item.productId,
              variantSku: matchingVariant?.sku,
              sizeLabel: item.selectedSize,
              colorName: item.selectedColor,
              quantity: item.quantity,
              customWeightGrams: item.customWeightGrams,
              customNote: item.customNote || undefined,
            }).catch(() => {});
          })
        );
        clearLocalGuestCart();
      }

      if (pending) {
        const ok = await executeAddToCart(pending.product, pending.options, {
          silentToast: Boolean(pending.goToCheckout),
        });
        setIsAuthenticated(true);
        setAuthLoading(false);
        if (ok && pending.goToCheckout) {
          navigate('/checkout');
        }
      } else {
        const cartRes = await apiPost<BackendCartResponse>('/api/v1/cart/merge').catch(() =>
          apiGet<BackendCartResponse>('/api/v1/cart').catch(() => null)
        );
        if (cartRes) {
          applyCartPayload(cartRes);
        }
        setIsAuthenticated(true);
        setAuthLoading(false);
      }

      // Fetch order history & notifications in background without blocking checkout steps
      void Promise.all([
        apiGet<{ items: BackendOrderPayload[] }>('/api/v1/orders')
          .then((ordRes) => setOrders(ordRes.items.map(mapBackendOrder)))
          .catch(() => {}),
        apiGet<{ items: UserNotification[] }>('/api/v1/notifications')
          .then((notifRes) => setNotifications(notifRes.items))
          .catch(() => {}),
      ]);
      void enablePushNotifications();
    },
    [applyCartPayload, enablePushNotifications, executeAddToCart, navigate]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || googleCallbackHandledRef.current) return;
    if (window.location.pathname !== '/account') return;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthError = params.get('error');
    const returnedState = params.get('state');
    if (!code && !oauthError) return;

    googleCallbackHandledRef.current = true;
    window.history.replaceState({}, '', '/account');

    const savedState = window.sessionStorage.getItem('pz_google_oauth_state');
    const returnTo = window.sessionStorage.getItem('pz_google_oauth_return_to');
    window.sessionStorage.removeItem('pz_google_oauth_state');
    window.sessionStorage.removeItem('pz_google_oauth_return_to');

    if (oauthError) {
      pushToast({
        title: 'Google sign-in cancelled',
        description: oauthError === 'access_denied' ? 'Access was cancelled.' : oauthError,
        variant: 'default',
      });
      return;
    }

    if (savedState && returnedState !== savedState) {
      pushToast({
        title: 'Google sign-in verification failed',
        description: 'Security state mismatch. Please try Continue with Google again.',
        variant: 'error',
      });
      return;
    }

    if (code) {
      void (async () => {
        try {
          const res = await apiPost<{
            token: string;
            user: {
              fullName: string;
              email: string | null;
              phone: string | null;
              tier: string;
              rewardPoints?: number;
              createdAt: string;
            };
            addresses: Address[];
          }>('/api/v1/auth/google', {
            code,
            redirectUri: `${window.location.origin}/account`,
            deviceId: getOrCreateDeviceId(),
            deviceName: navigator.userAgent.slice(0, 120),
          });
          await finalizeAuthenticatedSession(res);
          pushToast({
            title: `Signed in as ${res.user.fullName}`,
            variant: 'gold',
          });
          if (returnTo && returnTo !== '/account' && returnTo.startsWith('/')) {
            navigate(returnTo);
          }
        } catch (err) {
          pushToast({
            title: 'Google sign-in failed',
            description: err instanceof Error ? err.message : 'Please try again.',
            variant: 'error',
          });
        }
      })();
    }
  }, [finalizeAuthenticatedSession, navigate, pushToast]);

  const verifyPhoneOtp: StoreContextValue['verifyPhoneOtp'] = async (params) => {
    const res = await apiPost<{
      token: string;
      user: {
        fullName: string;
        email: string | null;
        phone: string | null;
        tier: string;
        createdAt: string;
      };
      addresses: Address[];
    }>('/api/v1/auth/otp/verify', {
      ...params,
      deviceId: getOrCreateDeviceId(),
      deviceName: navigator.userAgent.slice(0, 120),
    });
    await finalizeAuthenticatedSession(res);
    pushToast({
      title: `Welcome, ${res.user.fullName}`,
      description: 'Logged in securely on this device for 6 months',
      variant: 'gold',
    });
  };

  const loginWithPassword: StoreContextValue['loginWithPassword'] = async (params) => {
    const res = await apiPost<{
      token: string;
      user: {
        fullName: string;
        email: string | null;
        phone: string | null;
        tier: string;
        createdAt: string;
      };
      addresses: Address[];
    }>('/api/v1/auth/login', {
      ...params,
      deviceId: getOrCreateDeviceId(),
      deviceName: navigator.userAgent.slice(0, 120),
    });
    await finalizeAuthenticatedSession(res);
    pushToast({
      title: `Welcome back, ${res.user.fullName}`,
      variant: 'gold',
    });
  };

  const loginWithGoogle: StoreContextValue['loginWithGoogle'] = async (payload) => {
    const body = typeof payload === 'string' ? { idToken: payload } : payload;
    const res = await apiPost<{
      token: string;
      user: {
        fullName: string;
        email: string | null;
        phone: string | null;
        tier: string;
        rewardPoints?: number;
        createdAt: string;
      };
      addresses: Address[];
    }>('/api/v1/auth/google', {
      ...body,
      deviceId: getOrCreateDeviceId(),
      deviceName: navigator.userAgent.slice(0, 120),
    });
    await finalizeAuthenticatedSession(res);
    pushToast({
      title: `Signed in as ${res.user.fullName}`,
      variant: 'gold',
    });
  };

  const registerWithPassword: StoreContextValue['registerWithPassword'] = async (params) => {
    const res = await apiPost<{
      token: string;
      user: {
        fullName: string;
        email: string | null;
        phone: string | null;
        tier: string;
        createdAt: string;
      };
      addresses: Address[];
    }>('/api/v1/auth/register', {
      ...params,
      deviceId: getOrCreateDeviceId(),
      deviceName: navigator.userAgent.slice(0, 120),
    });
    await finalizeAuthenticatedSession(res);
    pushToast({
      title: `Account created for ${res.user.fullName}`,
      description: 'Logged in securely on this device for 6 months',
      variant: 'gold',
    });
  };

  const logout = async () => {
    try {
      await apiPost('/api/v1/auth/logout');
    } catch {
      // ignore
    }
    setAuthToken(null);
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    setAddresses([]);
    setOrders([]);
    setNotifications([]);
    await hydrateGuestCart();
    pushToast({ title: 'Signed out successfully' });
  };

  const addToCart: StoreContextValue['addToCart'] = (product, options) => {
    if (!isAuthenticated) {
      pendingCartAddRef.current = { product, options, goToCheckout: false };
      openAuthModal('Please log in or sign up to add items to your cart.');
      return false;
    }
    void executeAddToCart(product, options);
    return true;
  };

  const buyNow: StoreContextValue['buyNow'] = async (product, options) => {
    if (!isAuthenticated) {
      pendingCartAddRef.current = { product, options, goToCheckout: true };
      openAuthModal('Step 1: Log in or create an account to continue buying this item.');
      return false;
    }
    const ok = await executeAddToCart(product, options, { silentToast: true });
    if (ok) {
      navigate('/checkout');
    }
    return ok;
  };

  const updateCartQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    if (itemId.startsWith('local-')) {
      const nextCart = cart.map((item) =>
        item.id === itemId ? { ...item, quantity: Math.min(20, quantity) } : item
      );
      applyLocalGuestCart(nextCart, savedForLater);
      return;
    }
    void apiPatch<BackendCartResponse>(`/api/v1/cart/items/${itemId}`, { quantity })
      .then(applyCartPayload)
      .catch(() => {});
  };

  const removeFromCart = (itemId: string) => {
    if (itemId.startsWith('local-')) {
      const nextCart = cart.filter((item) => item.id !== itemId);
      const nextSaved = savedForLater.filter((item) => item.id !== itemId);
      applyLocalGuestCart(nextCart, nextSaved);
      return;
    }
    void apiDelete<BackendCartResponse>(`/api/v1/cart/items/${itemId}`)
      .then(applyCartPayload)
      .catch(() => {});
  };

  const saveItemForLater = (itemId: string) => {
    if (itemId.startsWith('local-')) {
      const target = cart.find((item) => item.id === itemId);
      if (!target) return;
      const nextCart = cart.filter((item) => item.id !== itemId);
      const nextSaved: SavedForLaterItem[] = [
        ...savedForLater,
        {
          id: target.id,
          product: target.product,
          selectedSize: target.selectedSize,
          selectedColor: target.selectedColor,
          customNote: target.customNote,
        },
      ];
      applyLocalGuestCart(nextCart, nextSaved);
      pushToast({ title: 'Saved for later' });
      return;
    }
    void apiPatch<BackendCartResponse>(`/api/v1/cart/items/${itemId}`, { savedForLater: true })
      .then((res) => {
        applyCartPayload(res);
        pushToast({ title: 'Saved for later' });
      })
      .catch(() => {});
  };

  const moveSavedToCart = (savedId: string) => {
    if (savedId.startsWith('local-')) {
      const target = savedForLater.find((item) => item.id === savedId);
      if (!target) return;
      const nextSaved = savedForLater.filter((item) => item.id !== savedId);
      const nextCart: CartItem[] = [
        ...cart,
        {
          id: target.id,
          productId: target.product.id,
          product: target.product,
          selectedSize: target.selectedSize,
          selectedColor: target.selectedColor,
          customNote: target.customNote,
          quantity: 1,
        },
      ];
      applyLocalGuestCart(nextCart, nextSaved);
      return;
    }
    void apiPatch<BackendCartResponse>(`/api/v1/cart/items/${savedId}`, { savedForLater: false })
      .then(applyCartPayload)
      .catch(() => {});
  };

  const removeSavedItem = (savedId: string) => {
    removeFromCart(savedId);
  };

  const clearCart = () => {
    if (!isAuthenticated && loadLocalGuestCart().items.length > 0) {
      applyLocalGuestCart([], savedForLater);
      return;
    }
    void apiDelete<BackendCartResponse>('/api/v1/cart').then(applyCartPayload).catch(() => {});
  };

  const wishlistIds = useMemo(() => wishlistItems.map((p) => p.id), [wishlistItems]);
  const isWishlisted = (productId: string) => wishlistIds.includes(productId);

  const toggleWishlist = (product: Product) => {
    const exists = wishlistItems.some((item) => item.id === product.id);
    setWishlistItems((prev) =>
      exists ? prev.filter((item) => item.id !== product.id) : [product, ...prev]
    );
    if (!exists) {
      trackStoreEvent({
        eventType: 'WISHLIST_ADD',
        productId: product.id,
        productName: product.name,
        categoryName: product.categoryName,
      });
    }
    pushToast({
      title: exists ? 'Removed from Wishlist' : 'Saved to Wishlist',
      description: product.name,
      variant: exists ? 'default' : 'gold',
    });
  };

  const addRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => [clean, ...prev.filter((t) => t !== clean)].slice(0, 6));
  };

  const clearRecentSearches = () => setRecentSearches([]);

  const recordProductView = (product: Product) => {
    setRecentlyViewedItems((prev) =>
      [product, ...prev.filter((item) => item.id !== product.id)].slice(0, 10)
    );
  };

  const recentlyViewedIds = useMemo(
    () => recentlyViewedItems.map((p) => p.id),
    [recentlyViewedItems]
  );

  const updateProfile = async (updates: Partial<UserProfile>) => {
    await apiPatch('/api/v1/auth/me', {
      fullName: updates.name,
      phone: updates.phone,
      email: updates.email,
    });
    setUser((prev) => ({ ...prev, ...updates }));
    pushToast({ title: 'Profile updated', variant: 'gold' });
  };

  const addAddress = async (addr: Omit<Address, 'id'>): Promise<Address> => {
    const res = await apiPost<{ address: Address }>('/api/v1/addresses', addr);
    setAddresses((prev) =>
      addr.isDefault
        ? [res.address, ...prev.map((a) => ({ ...a, isDefault: false }))]
        : [res.address, ...prev]
    );
    pushToast({ title: 'Delivery address saved', variant: 'gold' });
    return res.address;
  };

  const removeAddress = async (id: string) => {
    await apiDelete(`/api/v1/addresses/${id}`);
    setAddresses((prev) => prev.filter((a) => a.id !== id));
    pushToast({ title: 'Address removed' });
  };

  const setDefaultAddress = async (id: string) => {
    await apiPost(`/api/v1/addresses/${id}/default`);
    setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
  };

  const applyCouponCode: StoreContextValue['applyCouponCode'] = async (code) => {
    const res = await apiPost<{
      valid: boolean;
      code: string;
      title: string;
      discountInr: number;
    }>('/api/v1/coupons/validate', {
      code: code.trim(),
      subtotalInr: cartSummary.subtotalDiscounted,
      items: cart.map((c) => {
        const matchedSku = c.product.variantOptions?.find(
          (v) => v.sizeLabel === c.selectedSize && v.colorName === c.selectedColor
        )?.sku;
        return {
          productId: c.product.id,
          ...(matchedSku ? { variantSku: matchedSku } : {}),
          ...(c.selectedSize ? { sizeLabel: c.selectedSize } : {}),
          quantity: c.quantity,
          ...(c.customWeightGrams ? { customWeightGrams: c.customWeightGrams } : {}),
        };
      }),
    });
    const next = { code: res.code, title: res.title, discountInr: res.discountInr };
    pendingOnlineOrderRef.current = null;
    setAppliedCoupon(next);
    pushToast({
      title: `Coupon ${res.code} applied`,
      description: `Extra ₹${res.discountInr} saved on this order.`,
      variant: 'gold',
    });
    return next;
  };

  const clearCouponCode = () => {
    pendingOnlineOrderRef.current = null;
    setAppliedCoupon(null);
  };

  const placeOrder: StoreContextValue['placeOrder'] = async ({
    address,
    paymentMethod,
    couponCode,
    isGift,
    giftMessage,
    gstin,
  }) => {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      address.id
    );
    let referralCode: string | undefined;
    try {
      referralCode =
        localStorage.getItem('printora_partner_ref_v1') ||
        localStorage.getItem('print_zilla_partner_ref_v1') ||
        undefined;
    } catch {
      referralCode = undefined;
    }

    const effectiveCouponCode = (couponCode ?? appliedCoupon?.code)?.trim() || undefined;
    const isOnlinePayment = paymentMethod !== 'COD';
    const orderSignature = [
      cartSummary.subtotalDiscounted,
      cartSummary.deliveryFee,
      cartSummary.standardDeliveryFee ?? '',
      cartSummary.freeDeliveryThreshold,
      effectiveCouponCode ?? '',
      appliedCoupon?.discountInr ?? 0,
      paymentMethod,
      isGift ? '1' : '0',
      giftMessage?.trim() ?? '',
      gstin?.trim().toUpperCase() ?? '',
      address.id,
      address.pinCode,
    ].join(':');
    const existingPending =
      isOnlinePayment &&
      pendingOnlineOrderRef.current &&
      pendingOnlineOrderRef.current.signature === orderSignature
        ? pendingOnlineOrderRef.current
        : null;

    let baseOrder: BackendOrderPayload | null = null;
    let targetOrderId: string;
    if (existingPending) {
      targetOrderId = existingPending.id;
    } else {
      const created = await apiPost<{ order: BackendOrderPayload }>('/api/v1/orders', {
        paymentMethod,
        deferCartClear: isOnlinePayment,
        ...(effectiveCouponCode ? { couponCode: effectiveCouponCode } : {}),
        ...(isGift ? { isGift: true, giftMessage: giftMessage?.trim() || undefined } : {}),
        ...(gstin?.trim() ? { gstin: gstin.trim() } : {}),
        ...(referralCode ? { referralCode } : {}),
        ...(isUuid
          ? { addressId: address.id }
          : {
              shippingAddress: {
                fullName: address.fullName,
                phone: address.phone,
                street: address.street,
                landmark: address.landmark,
                city: address.city,
                state: address.state,
                pinCode: address.pinCode,
                label: address.label,
              },
            }),
      });
      baseOrder = created.order;
      targetOrderId = created.order.id;
      if (isOnlinePayment) {
        pendingOnlineOrderRef.current = {
          id: targetOrderId,
          signature: orderSignature,
        };
      }
    }

    let finalized: BackendOrderPayload;
    if (isOnlinePayment) {
      const rzpInit = await apiPost<{
        mode: 'live' | 'test' | 'sandbox';
        keyId: string | null;
        razorpayOrderId: string;
        amountPaise: number;
        currency: string;
        orderId: string;
        orderNumber: string;
        prefill?: { name?: string; email?: string; contact?: string };
      }>(`/api/v1/orders/${encodeURIComponent(targetOrderId)}/payment/razorpay/order`, {});

      const checkoutKeyId = rzpInit.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '';
      if (rzpInit.mode !== 'sandbox' && checkoutKeyId) {
        const rzpSuccess = await openRazorpayCheckout({
          keyId: checkoutKeyId,
          razorpayOrderId: rzpInit.razorpayOrderId,
          amountPaise: rzpInit.amountPaise,
          orderNumber: rzpInit.orderNumber || targetOrderId,
          prefill: rzpInit.prefill,
        });

        const paid = await apiPost<{ order: BackendOrderPayload }>(
          `/api/v1/orders/${encodeURIComponent(targetOrderId)}/payment/confirm`,
          {
            provider: 'razorpay',
            providerOrderId: rzpSuccess.razorpay_order_id,
            providerPaymentId: rzpSuccess.razorpay_payment_id,
            signature: rzpSuccess.razorpay_signature,
          }
        );
        finalized = paid.order;
      } else {
        const paid = await apiPost<{ order: BackendOrderPayload }>(
          `/api/v1/orders/${encodeURIComponent(targetOrderId)}/payment/confirm`,
          {
            provider: 'razorpay',
            providerOrderId: rzpInit.razorpayOrderId,
          }
        );
        finalized = paid.order;
      }
    } else {
      finalized = baseOrder!;
    }

    pendingOnlineOrderRef.current = null;
    setAppliedCoupon(null);
    const mapped = mapBackendOrder(finalized);
    setOrders((prev) => [mapped, ...prev]);
    setCart([]);
    setCartSummary({
      subtotalOriginal: 0,
      subtotalDiscounted: 0,
      totalDiscount: 0,
      bulkDiscountPercent: 0,
      bulkDiscountInr: 0,
      deliveryFee: 0,
      standardDeliveryFee: deliveryConfigRef.current.standardDeliveryFee,
      freeDeliveryThreshold: deliveryConfigRef.current.freeDeliveryThreshold,
      grandTotal: 0,
      itemCount: 0,
    });

    void apiGet<{ items: UserNotification[] }>('/api/v1/notifications')
      .then((n) => setNotifications(n.items))
      .catch(() => {});

    return mapped;
  };

  const cancelOrder: StoreContextValue['cancelOrder'] = async (orderNumber, reason) => {
    const res = await apiPost<{ order: BackendOrderPayload }>(
      `/api/v1/orders/${encodeURIComponent(orderNumber)}/cancel`,
      { reason: reason || 'Cancelled by customer' }
    );
    const mapped = mapBackendOrder(res.order);
    setOrders((prev) => prev.map((o) => (o.id === mapped.id ? mapped : o)));
    pushToast({
      title: `Order ${mapped.id} cancelled`,
      description:
        mapped.paymentStatus === 'REFUNDED'
          ? 'Refund has been initiated.'
          : 'Your order was cancelled before printing began.',
      variant: 'gold',
    });
    return mapped;
  };

  const requestOrderReturn: StoreContextValue['requestOrderReturn'] = async (
    orderNumber,
    payload
  ) => {
    await apiPost(`/api/v1/orders/${encodeURIComponent(orderNumber)}/return-request`, payload);
    const ordRes = await apiGet<{ items: BackendOrderPayload[] }>('/api/v1/orders');
    setOrders(ordRes.items.map(mapBackendOrder));
    pushToast({
      title: `${payload.type === 'REPLACEMENT' ? 'Replacement' : 'Return'} request submitted`,
      description: 'Our studio team will review and respond within 24 hours.',
      variant: 'gold',
    });
  };

  const reorderItems: StoreContextValue['reorderItems'] = async (order) => {
    for (const item of order.items) {
      await executeAddToCart(item.product, {
        size: item.selectedSize,
        color: item.selectedColor,
        customWeightGrams: item.customWeightGrams,
        customNote: item.customNote,
        quantity: item.quantity,
      }, { silentToast: true });
    }
    pushToast({
      title: `Added ${order.items.length} item(s) back to your cart`,
      variant: 'gold',
    });
    navigate('/cart');
  };

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const markNotificationRead = async (id: string) => {
    await apiPost(`/api/v1/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    await apiPost('/api/v1/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <StoreContext.Provider
      value={{
        cart,
        savedForLater,
        cartSummary,
        addToCart,
        buyNow,
        updateCartQuantity,
        removeFromCart,
        saveItemForLater,
        moveSavedToCart,
        removeSavedItem,
        clearCart,
        wishlistIds,
        wishlistProducts: wishlistItems,
        isWishlisted,
        toggleWishlist,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
        recentlyViewedIds,
        recentlyViewedProducts: recentlyViewedItems,
        recordProductView,
        user,
        isAuthenticated,
        authLoading,
        authModalOpen,
        authModalReason,
        openAuthModal,
        closeAuthModal,
        requestPhoneOtp,
        verifyPhoneOtp,
        loginWithPassword,
        loginWithGoogle,
        registerWithPassword,
        logout,
        updateProfile,
        appliedCoupon,
        applyCouponCode,
        clearCouponCode,
        refreshCheckoutPricing,
        addresses,
        addAddress,
        removeAddress,
        setDefaultAddress,
        paymentMethods,
        orders,
        placeOrder,
        cancelOrder,
        requestOrderReturn,
        reorderItems,
        notifications,
        unreadNotificationsCount,
        markNotificationRead,
        markAllNotificationsRead,
        enablePushNotifications,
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
