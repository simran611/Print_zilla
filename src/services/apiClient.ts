export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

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

export async function apiGet<T>(
  path: string,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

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
    throw new ApiError(message, res.status, code);
  }

  return (await res.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = 'API_ERROR';
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string; code?: string };
      };
      if (errBody.error?.message) message = errBody.error.message;
      if (errBody.error?.code) code = errBody.error.code;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(message, res.status, code);
  }

  return (await res.json()) as T;
}
