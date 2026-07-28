import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

/**
 * GET /auth/callback — where GitHub sends the user back to.
 *
 * Trades the one-time `code` for a session cookie, then forwards on. Errors
 * come back as a query string on the home page rather than a raw stack trace,
 * because the most common cause is a misconfigured redirect URL in the Supabase
 * dashboard and the user needs to be told that, not shown a 500.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  const code = searchParams.get("code");
  const oauthError =
    searchParams.get("error_description") ?? searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(oauthError)}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(
        "GitHub did not return a sign-in code."
      )}`
    );
  }

  const supabase = getSupabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(error.message)}`
    );
  }

  return NextResponse.redirect(`${origin}${safeNext(searchParams.get("next"))}`);
}

/**
 * Only allow same-origin relative paths through.
 *
 * `next` arrives from the URL, so without this check `/auth/callback?next=//evil.com`
 * would turn our own sign-in into an open redirect — a ready-made phishing hop
 * that lands on a page the user just proved they trust.
 */
function safeNext(next: string | null): string {
  if (!next) return "/dashboard";
  if (!next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}
