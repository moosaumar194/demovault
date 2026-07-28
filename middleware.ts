import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase auth session on each request.
 *
 * Without this, an expired access token is never rotated and the user is
 * silently signed out mid-session. It only refreshes — it authorises nothing.
 * Every route decides for itself whether it needs a user.
 */
export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Unconfigured: let the request through so the app still renders and the
  // route handlers can return their own actionable error.
  if (!url || !anonKey) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Touching getUser() is what triggers the refresh-and-set-cookie cycle above.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except:
     *  - static assets and the favicon
     *  - /view/*  and  /api/demos/<slug>  and  /api/demos/<slug>/unlock
     *  - /api/gumroad-webhook
     *
     * The viewer paths are client-facing: the people opening them have no
     * account and never will, so spending a Supabase auth round trip on every
     * demo view would be pure latency. Note `/api/demos` itself (the dashboard
     * list) still matches — the exclusion needs a slug segment.
     *
     * The webhook is called by Gumroad's servers, which carry no cookies at
     * all, so there is never a session to refresh.
     */
    "/((?!_next/static|_next/image|favicon\\.ico|view/|api/gumroad-webhook|api/demos/[^/]+/?$|api/demos/[^/]+/unlock).*)",
  ],
};
