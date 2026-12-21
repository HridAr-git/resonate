'use client';

export async function api<T>(
  path: string,
  schema: { parse(input: unknown): T },
  init?: RequestInit,
) {
  const response = await fetch('/api/v1/' + path, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    const info: unknown = await response.json().catch(() => null);
    const message =
      info && typeof info === 'object' && 'message' in info && typeof info.message === 'string'
        ? info.message
        : 'Something went wrong. Try again.';
    throw new Error(message);
  }
  return schema.parse(response.status === 204 ? undefined : await response.json());
}

export function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } };
}
