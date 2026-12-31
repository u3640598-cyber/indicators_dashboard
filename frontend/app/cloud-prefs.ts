import { getSupabase } from "./supabase-client.ts";
import { scopedStorageKey } from "./storage-scope.ts";

/**
 * Cross-device preference sync using the authenticated user's Supabase
 * user_metadata. No database table or service key is required; RLS-equivalent
 * ownership is enforced by Supabase Auth: only that account can update its
 * own metadata via updateUser().
 */

const PREFERENCES_METADATA_KEY = "panel_cloud_preferences_v1";
let cloudEnabled = false;
let cloudMap: Record<string, string> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

export function sanitizeCloudPreferences(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" && key.startsWith("panel.") && key.length <= 120 && value.length <= 250_000) {
      clean[key] = value;
    }
  }
  return clean;
}

export function hydrateCloudPreferences(metadata: unknown): void {
  const source = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>)[PREFERENCES_METADATA_KEY] : null;
  cloudMap = sanitizeCloudPreferences(source);
  cloudEnabled = true;
  if (typeof window === "undefined") return;
  for (const [baseKey, raw] of Object.entries(cloudMap)) {
    try {
      window.localStorage.setItem(scopedStorageKey(baseKey), raw);
    } catch {
      // local cache failure should not block cloud-backed state.
    }
  }
}

export function clearCloudPreferences(): void {
  cloudEnabled = false;
  cloudMap = {};
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

function scheduleCloudFlush(): void {
  if (!cloudEnabled || typeof window === "undefined") return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushCloudPreferences();
  }, 450);
}

export async function flushCloudPreferences(): Promise<void> {
  if (!cloudEnabled) return;
  const client = getSupabase();
  if (!client) return;
  const snapshot = { ...cloudMap };
  try {
    const { data: { session } } = await client.auth.getSession();
    if (!session) return;
    const { error } = await client.auth.updateUser({
      data: { [PREFERENCES_METADATA_KEY]: snapshot },
    });
    if (error) console.warn("Supabase preference sync failed:", error.message);
  } catch (error) {
    console.warn("Supabase preference sync failed:", error instanceof Error ? error.message : String(error));
  }
}

/** Write a scoped preference locally and schedule cloud sync when signed in. */
export function persistScopedPreference(baseKey: string, rawJson: string): void {
  try {
    window.localStorage.setItem(scopedStorageKey(baseKey), rawJson);
  } catch {
    // local cache unavailable; in-memory UI state still applies.
  }
  if (!cloudEnabled) return;
  cloudMap[baseKey] = rawJson;
  scheduleCloudFlush();
}

export function removeScopedPreference(baseKey: string): void {
  try {
    window.localStorage.removeItem(scopedStorageKey(baseKey));
  } catch {
    // ignore unavailable local storage.
  }
  if (!cloudEnabled) return;
  delete cloudMap[baseKey];
  scheduleCloudFlush();
}

export function cloudPreferencesSnapshot(): Record<string, string> {
  return { ...cloudMap };
}
