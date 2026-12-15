import type { CartItem } from './cart';

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
  label: 'Home' | 'Work' | 'Studio';
  isDefault?: boolean;
}

export type PaymentMethodType = 'UPI' | 'CARD' | 'COD' | 'NETBANKING';

export type OrderStatus =
  | 'Order Placed'
  | '3D Printing in Progress'
  | 'Quality Inspection'
  | 'Shipped'
  | 'Delivered';

export interface OrderTimelineStep {
  label: OrderStatus;
  date: string;
  completed: boolean;
  current?: boolean;
}

export interface OrderReturnRequestItem {
  id: string;
  type: 'CANCEL' | 'RETURN' | 'REPLACEMENT';
  reason: string;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  adminNote?: string | null;
  createdAt: string;
}

export interface Order {
  id: string; // e.g., #PZ102938
  createdAt: string;
  estimatedDelivery: string;
  status: OrderStatus | 'Cancelled';
  paymentStatus?: string;
  items: CartItem[];
  address: Address;
  paymentMethod: PaymentMethodType;
  subtotalOriginal: number;
  discount: number;
  couponCode?: string | null;
  couponDiscountInr?: number;
  deliveryFee: number;
  totalAmount: number;
  isGift?: boolean;
  giftMessage?: string | null;
  gstin?: string | null;
  timeline: OrderTimelineStep[];
  returnRequests?: OrderReturnRequestItem[];
}

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  memberSince: string;
  tier: 'Gold Atelier Member' | 'Standard';
  rewardPoints?: number;
}

export interface SavedPaymentMethod {
  id: string;
  type: PaymentMethodType;
  label: string;
  detail: string;
  isDefault?: boolean;
}
