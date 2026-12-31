import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Public client-side Supabase configuration (publishable key, safe for browser).
 * Never put a service_role / sb_secret key here.
 */
const DEFAULT_SUPABASE_URL = "https://hvvkmphbtnmvrueuknhl.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_PpWmhVxayTEtRiSkCr0M2A_5JaWckXe";

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

let browserClient: SupabaseClient | null = null;

/** Lazily created only in the browser; SSR/prerender receives null. */
export function getSupabase(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (!browserClient) {
    browserClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit",
      },
    });
  }
  return browserClient;
}
