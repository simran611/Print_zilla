const rawConfiguredApiBase = (import.meta.env.VITE_API_BASE_URL || '').trim();
const resolvedApiBase =
  rawConfiguredApiBase && !rawConfiguredApiBase.includes('print-zilla.onrender.com')
    ? rawConfiguredApiBase
    : import.meta.env.DEV
    ? 'http://localhost:4000'
    : '';

export const API_BASE_URL = resolvedApiBase.replace(/\/+$/, '');

const AUTH_TOKEN_KEY = 'printora_auth_token_v1';
const LEGACY_AUTH_TOKEN_KEY = 'print_zilla_auth_token_v1';
const DEVICE_ID_KEY = 'printora_device_id_v1';
const LEGACY_DEVICE_ID_KEY = 'print_zilla_device_id_v1';
const GUEST_TOKEN_KEY = 'printora_guest_token_v1';
const LEGACY_GUEST_TOKEN_KEY = 'print_zilla_guest_token_v1';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) ?? localStorage.getItem(LEGACY_AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
  } catch {
    // ignore storage failures
  }
}

export function getOrCreateDeviceId(): string {
  try {
    let existing = localStorage.getItem(DEVICE_ID_KEY) ?? localStorage.getItem(LEGACY_DEVICE_ID_KEY);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    localStorage.setItem(DEVICE_ID_KEY, existing);
    return existing;
  } catch {
    return `dev-${Date.now()}`;
  }
}

export function getOrCreateGuestToken(): string {
  try {
    let existing = localStorage.getItem(GUEST_TOKEN_KEY) ?? localStorage.getItem(LEGACY_GUEST_TOKEN_KEY);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    localStorage.setItem(GUEST_TOKEN_KEY, existing);
    return existing;
  } catch {
    return `guest-${Date.now()}`;
  }
}

export function resolveMediaUrl(url: string): string {
  if (!url) return '/images/hero-showcase.jpg';
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL}${url}`;
  }
  return url;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = 'API_ERROR';
    try {
      const body = (await res.json()) as {
        error?: { message?: string; code?: string };
      };
      if (body.error?.message) message = body.error.message;
      if (body.error?.code) code = body.error.code;
    } catch {
      // ignore non-JSON error bodies
    }

    if (
      res.status === 401 ||
      code === 'ACCOUNT_TEMPORARILY_BLOCKED' ||
      code === 'ACCOUNT_PERMANENTLY_BANNED'
    ) {
      if (
        code === 'SESSION_REVOKED' ||
        code === 'SESSION_INACTIVE_EXPIRED' ||
        code === 'TOKEN_EXPIRED' ||
        code === 'ACCOUNT_TEMPORARILY_BLOCKED' ||
        code === 'ACCOUNT_PERMANENTLY_BANNED'
      ) {
        setAuthToken(null);
      }
    }

    throw new ApiError(message, res.status, code);
  }

  return (await res.json()) as T;
}

function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getAuthToken();
  const guestToken = getOrCreateGuestToken();
  return {
    Accept: 'application/json',
    'X-Guest-Token': guestToken,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function requestJson<T>(
  path: string,
  init: RequestInit
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      credentials: 'include',
      ...init,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      `Backend server unreachable at ${API_BASE_URL} (the service may be suspended, restarting, or offline).`,
      0,
      'NETWORK_UNREACHABLE'
    );
  }
  return handleResponse<T>(res);
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return requestJson<T>(path, {
    method: 'GET',
    headers: buildAuthHeaders(),
    signal,
  });
}

export async function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  return requestJson<T>(path, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
}

export async function apiPatch<T>(path: string, body: unknown = {}): Promise<T> {
  return requestJson<T>(path, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T>(path: string): Promise<T> {
  return requestJson<T>(path, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
}
