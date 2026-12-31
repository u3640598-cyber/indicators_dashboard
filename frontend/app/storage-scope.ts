/**
 * Synchronous local storage scoping bridge.
 *
 * The app's widgets read/write localStorage synchronously on mount. AuthControl
 * writes the active Supabase user id here after sign-in, so every existing
 * `scopedStorageKey` call keeps working while cloud preferences are hydrated
 * from Supabase user_metadata.
 */

export const AUTH_SESSION_KEY = "panel.auth.session.v1";

export function readSessionUserId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: unknown };
    return typeof parsed.userId === "string" && parsed.userId ? parsed.userId : null;
  } catch {
    return null;
  }
}

export function scopedStorageKey(baseKey: string): string {
  const userId = readSessionUserId();
  return userId ? `${baseKey}:${userId}` : baseKey;
}

export function setScopedUserId(userId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ userId, signedInAt: new Date().toISOString() }));
    } else {
      window.localStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // storage can be unavailable in private mode; auth session itself still lives in Supabase storage.
  }
}
