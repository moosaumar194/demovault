import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Request-scoped Supabase client for reading the signed-in user.
 *
 * This is NOT the data client. It uses the anon/publishable key and exists only
 * to read and refresh the auth cookie — every database read and write still
 * goes through `getSupabaseAdmin()` in `lib/supabase.ts`, which holds the
 * service_role key and bypasses RLS.
 *
 * Cannot be cached across requests the way the admin client is: it closes over
 * this request's cookies.
 */
export function getSupabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local — the anon key is under " +
        "Supabase -> Project Settings -> API."
    );
  }

  const cookieStore = cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components get a read-only cookie store. Harmless here:
          // middleware.ts already refreshed the session for this request.
        }
      },
    },
  });
}
