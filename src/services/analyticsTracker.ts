import { API_BASE_URL, getAuthToken } from './apiClient';

const VISITOR_KEY_STORAGE = 'printora_visitor_id_v1';
const LEGACY_VISITOR_KEY_STORAGE = 'print_zilla_visitor_id_v1';
const SESSION_VISIT_FLAG = 'printora_visit_session_v1';

export type TrackEventType =
  | 'PAGE_VISIT'
  | 'PRODUCT_VIEW'
  | 'CATEGORY_CLICK'
  | 'SEARCH_QUERY'
  | 'ADD_TO_CART'
  | 'BUY_NOW'
  | 'WISHLIST_ADD'
  | 'CHECKOUT_START';

export function getOrCreateVisitorKey(): string {
  try {
    let existing =
      window.localStorage.getItem(VISITOR_KEY_STORAGE) ??
      window.localStorage.getItem(LEGACY_VISITOR_KEY_STORAGE);
    if (!existing || existing.length < 6) {
      existing =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    window.localStorage.setItem(VISITOR_KEY_STORAGE, existing);
    return existing;
  } catch {
    return `vis-${Date.now()}`;
  }
}

export function trackStoreEvent(payload: {
  eventType: TrackEventType;
  isNewSession?: boolean;
  productId?: string;
  productName?: string;
  categorySlug?: string;
  categoryName?: string;
  searchQuery?: string;
  quantity?: number;
  pagePath?: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const token = getAuthToken();
    const visitorKey = getOrCreateVisitorKey();
    void fetch(`${API_BASE_URL}/api/v1/analytics/track`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        visitorKey,
        pagePath: payload.pagePath ?? `${window.location.pathname}${window.location.search}`.slice(0, 200),
        ...payload,
      }),
    }).catch(() => {});
  } catch {
    // Telemetry must never interrupt user navigation or interactions
  }
}

export function trackSiteVisitIfNeeded(pathname: string): void {
  if (typeof window === 'undefined' || pathname.startsWith('/adminlim067')) return;
  try {
    const alreadyStarted = window.sessionStorage.getItem(SESSION_VISIT_FLAG) === '1';
    if (!alreadyStarted) {
      window.sessionStorage.setItem(SESSION_VISIT_FLAG, '1');
      trackStoreEvent({
        eventType: 'PAGE_VISIT',
        isNewSession: true,
        pagePath: `${window.location.pathname}${window.location.search}`.slice(0, 200),
      });
    }
  } catch {
    // ignore
  }
}
