import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getCreatorId, unauthorized } from "@/lib/session";
import { injectProtection } from "@/lib/protection";
import type { DemoViewResponse } from "@/types/demo";

type SlugContext = { params: { slug: string } };

export const dynamic = "force-dynamic";

/**
 * GET /api/demos/[slug] — load a demo for the viewer.
 *
 * Returns 404 if unknown, 410 once past `expiry_date`. When the demo is
 * password protected, `html_content` is withheld (null) and the client must
 * call POST /api/demos/[slug]/unlock. Shipping the markup alongside a
 * "requires_password" flag would hand over the very thing we are protecting.
 */
export const GET = withErrorHandling(async (_request, { params }: SlugContext) => {
  const supabase = getSupabaseAdmin();

  const { data: demo, error } = await supabase
    .from("demos")
    .select("html_content, client_name, expiry_date, password_hash, view_count")
    .eq("slug", params.slug)
    .maybeSingle();

  if (error) {
    console.error("[GET /api/demos/[slug]] query failed:", error);
    return NextResponse.json(
      { error: "Could not load this demo." },
      { status: 500 }
    );
  }

  if (!demo) {
    return NextResponse.json({ error: "Demo not found." }, { status: 404 });
  }

  if (new Date(demo.expiry_date).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "This demo has expired.", expired: true },
      { status: 410 }
    );
  }

  // Atomic bump in Postgres — see increment_view_count() in supabase/schema.sql.
  const { data: newCount, error: rpcError } = await supabase.rpc(
    "increment_view_count",
    { demo_slug: params.slug }
  );

  if (rpcError) {
    // A failed counter should never block the client from seeing their demo.
    console.error("[GET /api/demos/[slug]] view count bump failed:", rpcError);
  }

  const requiresPassword = Boolean(demo.password_hash);

  const payload: DemoViewResponse = {
    html_content: requiresPassword
      ? null
      : injectProtection(demo.html_content),
    client_name: demo.client_name,
    expiry_date: demo.expiry_date,
    requires_password: requiresPassword,
    view_count: typeof newCount === "number" ? newCount : demo.view_count + 1,
  };

  return NextResponse.json(payload);
});

/**
 * DELETE /api/demos/[slug] — requires a signed-in user.
 *
 * Scoped to the creator so that knowing a slug (which every client you sent a
 * link to does) is not enough to delete someone's demo. The creator id comes
 * from the session, so it cannot be swapped for someone else's.
 */
export const DELETE = withErrorHandling(async (_request, { params }: SlugContext) => {
  const creatorId = await getCreatorId();
  if (!creatorId) return unauthorized();

  const { data, error } = await getSupabaseAdmin()
    .from("demos")
    .delete()
    .eq("slug", params.slug)
    .eq("creator_id", creatorId)
    .select("slug");

  if (error) {
    console.error("[DELETE /api/demos/[slug]] delete failed:", error);
    return NextResponse.json(
      { error: "Could not delete this demo." },
      { status: 500 }
    );
  }

  if (!data || data.length === 0) {
    return NextResponse.json(
      { error: "Demo not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deleted: true });
});
