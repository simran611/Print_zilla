import crypto from 'node:crypto';
import { AppError } from '../middleware/errorHandler.js';

export interface RazorpayConfig {
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
  fallbackWebhookSecret?: string;
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export function isRazorpayConfigured(config?: RazorpayConfig): boolean {
  return Boolean(config?.keyId?.trim() && config?.keySecret?.trim());
}

export function getRazorpayMode(config?: RazorpayConfig): 'live' | 'test' | 'sandbox' {
  const keyId = config?.keyId?.trim() ?? '';
  if (!keyId || !config?.keySecret?.trim()) return 'sandbox';
  return keyId.startsWith('rzp_live_') ? 'live' : 'test';
}

export function getEffectiveRazorpayWebhookSecret(config?: RazorpayConfig): string {
  return (
    config?.webhookSecret?.trim() ||
    config?.fallbackWebhookSecret?.trim() ||
    config?.keySecret?.trim() ||
    ''
  );
}

/**
 * Create an order on Razorpay Orders API (`POST /v1/orders`).
 */
export async function createRazorpayOrder(
  config: RazorpayConfig,
  params: {
    amountPaise: number;
    currency?: string;
    receipt: string;
    notes?: Record<string, string>;
  }
): Promise<RazorpayOrderResult> {
  const keyId = config.keyId?.trim();
  const keySecret = config.keySecret?.trim();
  if (!keyId || !keySecret) {
    throw new AppError(
      'Razorpay API credentials are not configured on this server.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency ?? 'INR',
      receipt: params.receipt.slice(0, 40),
      payment_capture: 1,
      ...(params.notes ? { notes: params.notes } : {}),
    }),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    throw new AppError(
      `Razorpay order creation failed (${res.status}): ${bodyText.slice(0, 180)}`,
      502,
      'RAZORPAY_ORDER_FAILED'
    );
  }

  const data = (await res.json()) as Partial<RazorpayOrderResult>;
  if (!data.id) {
    throw new AppError('Razorpay did not return an order ID.', 502, 'RAZORPAY_INVALID_RESPONSE');
  }

  return {
    id: data.id,
    amount: Number(data.amount ?? params.amountPaise),
    currency: data.currency ?? 'INR',
    receipt: data.receipt ?? params.receipt,
    status: data.status ?? 'created',
  };
}

export interface RazorpayPaymentRecord {
  id: string;
  amount: number;
  currency: string;
  status: string;
  order_id?: string | null;
  captured?: boolean;
}

/**
 * Fetch authoritative payment details from Razorpay (`GET /v1/payments/:paymentId`).
 */
export async function fetchRazorpayPayment(
  config: RazorpayConfig,
  paymentId: string
): Promise<RazorpayPaymentRecord> {
  const keyId = config.keyId?.trim();
  const keySecret = config.keySecret?.trim();
  if (!keyId || !keySecret) {
    throw new AppError(
      'Razorpay API credentials are not configured on this server.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId.trim())}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${authHeader}`,
      },
    }
  );

  if (!res.ok) {
    throw new AppError(
      'Unable to verify payment with Razorpay gateway.',
      400,
      'RAZORPAY_PAYMENT_VERIFICATION_FAILED'
    );
  }

  const data = (await res.json()) as Partial<RazorpayPaymentRecord>;
  if (!data.id || typeof data.amount !== 'number') {
    throw new AppError(
      'Invalid payment verification response from Razorpay.',
      400,
      'RAZORPAY_PAYMENT_VERIFICATION_FAILED'
    );
  }

  return {
    id: data.id,
    amount: Number(data.amount),
    currency: String(data.currency ?? 'INR').toUpperCase(),
    status: String(data.status ?? '').toLowerCase(),
    order_id: data.order_id ?? null,
    captured: Boolean(data.captured),
  };
}

/**
 * Timing-safe verification of Razorpay Checkout callback signature:
 * HMAC_SHA256(`${razorpayOrderId}|${razorpayPaymentId}`, keySecret)
 */
export function verifyRazorpayPaymentSignature(params: {
  keySecret: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const expected = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');

  const actual = params.razorpaySignature.trim();
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

/**
 * Timing-safe verification of Razorpay Webhook `x-razorpay-signature` header.
 */
export function verifyRazorpayWebhookSignature(params: {
  webhookSecret: string;
  rawBody: string;
  signature: string;
}): boolean {
  if (!params.webhookSecret || !params.signature) return false;
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  const actual = params.signature.trim();
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}
