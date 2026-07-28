import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client.
 *
 * IMPORTANT: this uses the `service_role` key, which bypasses Row Level
 * Security. It must only ever be imported from route handlers (`app/api/**`)
 * or other server-only code — never from a `"use client"` component.
 * The `demos` table has RLS enabled with no policies, so this client is the
 * only way into the data.
 */
let cached: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Fail loudly at request time (not build time) with an actionable message.
  if (!url || !serviceKey) {
    throw new Error(
      "Supabase is not configured. Copy .env.local.example to .env.local and " +
        "set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  cached = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      // Next.js patches global fetch and caches requests made inside GET route
      // handlers. Without this, the first response for a given URL is replayed
      // forever — a dashboard would keep reporting the demo count it saw on the
      // very first request. Database reads must never be served from that cache.
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });

  return cached;
}
