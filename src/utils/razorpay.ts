export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string; reason?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      if (window.Razorpay) {
        resolve();
        return;
      }
      const timeoutId = window.setTimeout(() => {
        if (window.Razorpay) {
          resolve();
        } else {
          scriptPromise = null;
          reject(new Error('Razorpay payment script timed out while loading.'));
        }
      }, 10_000);
      existing.addEventListener(
        'load',
        () => {
          window.clearTimeout(timeoutId);
          resolve();
        },
        { once: true }
      );
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          scriptPromise = null;
          reject(new Error('Failed to load Razorpay payment script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Check your internet connection.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

const PRINTORA_LOGO_PATH = '/images/printora-logo.jpg';
const PUBLIC_STORE_ORIGIN = 'https://printoraofficial.vercel.app';

function resolveRazorpayLogo(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    return `${window.location.origin}${PRINTORA_LOGO_PATH}`;
  }
  return `${PUBLIC_STORE_ORIGIN}${PRINTORA_LOGO_PATH}`;
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  razorpayOrderId: string;
  amountPaise: number;
  orderNumber: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
}): Promise<RazorpaySuccessResponse> {
  await loadRazorpayCheckoutScript();
  const logoImage = resolveRazorpayLogo();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay SDK is unavailable in this browser.');
  }

  return new Promise<RazorpaySuccessResponse>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: params.keyId,
      amount: params.amountPaise,
      currency: 'INR',
      name: 'Printora Atelier',
      description: `Order ${params.orderNumber} • 3D Printing`,
      image: logoImage,
      order_id: params.razorpayOrderId,
      prefill: params.prefill ?? {},
      theme: {
        color: '#C69A3B',
      },
      handler: (response: RazorpaySuccessResponse) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new Error('Payment cancelled. Your cart items remain saved so you can try again.'));
        },
      },
    });

    rzp.on('payment.failed', (failure) => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          failure?.error?.description ||
            'Razorpay payment failed. Please retry or use another payment method.'
        )
      );
    });

    rzp.open();
  });
}
