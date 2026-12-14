import type { User } from "@supabase/supabase-js";

/**
 * Keeps the signed-in user available while there is no signal.
 *
 * Supabase access tokens last about an hour. When one expires offline,
 * `getSession()` cannot refresh it and returns no session (the stored
 * refresh token is kept, so it recovers once online). Without this the app
 * would look logged out in the middle of a trip. We remember the last user
 * and use it only while the refresh is failing for network reasons.
 */
const LAST_USER_KEY = "nomad:last-user:v1";

/** Service-worker caches that hold one user's pages; cleared on logout. */
export const USER_PAGE_CACHES = ["pages-nav", "pages-rsc"];

type StoredUser = Pick<
  User,
  "id" | "email" | "user_metadata" | "app_metadata" | "aud" | "created_at" | "role"
>;

export function rememberUser(user: User): void {
  if (typeof window === "undefined") return;
  try {
    const stored: StoredUser = {
      id: user.id,
      email: user.email,
      user_metadata: user.user_metadata,
      app_metadata: user.app_metadata,
      aud: user.aud,
      created_at: user.created_at,
      role: user.role,
    };
    window.localStorage.setItem(LAST_USER_KEY, JSON.stringify(stored));
  } catch {
    /* storage unavailable */
  }
}

export function readRememberedUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function forgetUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* ignore */
  }
}

/** True when a failed session load was caused by the network, not by a real sign-out. */
export function isNetworkAuthFailure(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; status?: number; message?: string };
  if (e.name === "AuthRetryableFetchError") return true;
  if (e.status === 0) return true;
  return /fetch|network|timeout|load failed/i.test(e.message ?? "");
}

/** Drop this user's cached pages so the next person on the device can't see them. */
export async function clearUserPageCaches(): Promise<void> {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("nomad:offline-warmed-at")) window.localStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
  if (typeof caches === "undefined") return;
  await Promise.all(USER_PAGE_CACHES.map((name) => caches.delete(name).catch(() => false)));
}
