import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { getSupabaseServer } from "./supabaseServer";

/**
 * The signed-in user for this request, or null.
 *
 * Deliberately `getUser()` and not `getSession()`. `getSession()` decodes the
 * cookie without checking it, so a forged cookie would sail through; `getUser()`
 * revalidates the token against the Supabase auth server. Identity is the whole
 * point of these routes, so the extra round trip is the price of it being real.
 */
export async function getUser(): Promise<User | null> {
  const supabase = getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user ?? null;
}

/**
 * The id everything is keyed to: demos, lifetime demo counts, subscriptions.
 *
 * This is the GitHub account's Supabase user id, replacing the old localStorage
 * `creator_id` that a site-data clear could reset. It comes from the session
 * cookie and never from the request body or query string — otherwise a caller
 * could simply claim to be someone else and the accounts would be decoration.
 */
export async function getCreatorId(): Promise<string | null> {
  const user = await getUser();
  return user?.id ?? null;
}

/**
 * The signed-in user's id plus the email a Gumroad purchase may be matched to.
 *
 * `email` is null unless the provider actually confirmed it. Automatic Pro
 * activation matches on this address, so an unverified one would let anyone
 * claim a stranger's purchase by signing up with their address. When it is
 * null, auto-activation is simply skipped and the buyer pastes their license
 * key by hand — the fallback that has always worked.
 */
export async function getIdentity(): Promise<{
  id: string;
  email: string | null;
} | null> {
  const user = await getUser();
  if (!user) return null;

  const verified =
    Boolean(user.email_confirmed_at) ||
    user.user_metadata?.email_verified === true;

  return { id: user.id, email: verified ? user.email ?? null : null };
}

/** Standard 401 for the protected routes. */
export function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: "Sign in with GitHub to continue.", auth_required: true },
    { status: 401 }
  );
}
