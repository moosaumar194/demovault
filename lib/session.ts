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

/** Standard 401 for the protected routes. */
export function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: "Sign in with GitHub to continue.", auth_required: true },
    { status: 401 }
  );
}
