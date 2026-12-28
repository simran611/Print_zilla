import type { Product } from './product';

export interface CartItem {
  id: string; // unique key: productId + size + color + customText
  productId: string;
  product: Product;
  selectedSize: string;
  selectedColor: string;
  customWeightGrams?: number;
  customNote?: string;
  quantity: number;
}

export interface SavedForLaterItem {
  id: string;
  product: Product;
  selectedSize: string;
  selectedColor: string;
  customNote?: string;
}

export interface CartSummary {
  subtotalOriginal: number;
  subtotalDiscounted: number;
  totalDiscount: number;
  bulkDiscountPercent?: number;
  bulkDiscountInr?: number;
  deliveryFee: number;
  standardDeliveryFee?: number;
  freeDeliveryThreshold: number;
  grandTotal: number;
  itemCount: number;
}
