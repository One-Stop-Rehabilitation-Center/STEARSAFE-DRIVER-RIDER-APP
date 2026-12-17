import { auth } from './firebase';
import { apiUrl } from '../lib/api';

/** Calls the STEARSafe server as the signed-in user. Throws an Error with a friendly message. */
export async function call<T = Record<string, unknown>>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const user = auth().currentUser;
  const token = user ? await user.getIdToken() : '';
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error('No connection. Please check your internet and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
  if (!res.ok) throw Object.assign(new Error(data.error || data.message || 'Something went wrong.'), { data, status: res.status });
  return data;
}

/** A fetch() that adds the user's sign-in token (for components that call fetch directly). */
export const authFetch: typeof fetch = async (input, init) => {
  const user = auth().currentUser;
  const token = user ? await user.getIdToken() : '';
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
};
