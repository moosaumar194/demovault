import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { injectProtection } from "@/lib/protection";

export const dynamic = "force-dynamic";

/**
 * POST /api/demos/[slug]/unlock — exchange a password for the demo HTML.
 * Body: { password }
 *
 * The password is checked here rather than in the browser so the markup only
 * crosses the wire after a correct answer.
 */
export const POST = withErrorHandling(async (
  request,
  { params }: { params: { slug: string } }
) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { password } = (body ?? {}) as Record<string, unknown>;

  if (typeof password !== "string") {
    return NextResponse.json(
      { error: "password is required." },
      { status: 400 }
    );
  }

  const { data: demo, error } = await getSupabaseAdmin()
    .from("demos")
    .select("html_content, client_name, expiry_date, password_hash")
    .eq("slug", params.slug)
    .maybeSingle();

  if (error) {
    console.error("[POST unlock] query failed:", error);
    return NextResponse.json(
      { error: "Could not load this demo." },
      { status: 500 }
    );
  }

  if (!demo) {
    return NextResponse.json({ error: "Demo not found." }, { status: 404 });
  }

  // Re-check expiry here too — this endpoint is reachable independently.
  if (new Date(demo.expiry_date).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "This demo has expired.", expired: true },
      { status: 410 }
    );
  }

  if (demo.password_hash && password !== demo.password_hash) {
    return NextResponse.json(
      { error: "Incorrect password." },
      { status: 401 }
    );
  }

  return NextResponse.json({
    html_content: injectProtection(demo.html_content),
    client_name: demo.client_name,
    expiry_date: demo.expiry_date,
  });
});
