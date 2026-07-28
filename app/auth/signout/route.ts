import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

/**
 * POST /auth/signout
 *
 * POST rather than GET on purpose: a GET would let any page sign a user out
 * with an <img> tag, and Next's link prefetching could do it by accident.
 */
export async function POST(request: Request) {
  const supabase = getSupabaseServer();
  await supabase.auth.signOut();

  return NextResponse.redirect(new URL("/", request.url), {
    // 303 so the browser follows with GET instead of re-POSTing to the homepage.
    status: 303,
  });
}
