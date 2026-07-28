import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { withErrorHandling } from "@/lib/api";
import { getCreatorId, getIdentity, unauthorized } from "@/lib/session";
import { generateSlug } from "@/lib/slug";
import {
  resolvePlan,
  claimDemoSlot,
  releaseDemoSlot,
  claimPendingActivation,
  maxExpiryDays,
  FREE_MAX_DEMOS,
  FREE_MAX_EXPIRY_DAYS,
} from "@/lib/plan";
import { EXPIRY_OPTIONS, type DemoSummary } from "@/types/demo";

// These routes read request state and must never be statically cached.
export const dynamic = "force-dynamic";

const MAX_HTML_BYTES = 2_000_000; // ~2 MB of markup is already a huge demo.

/**
 * POST /api/demos — create a protected demo. Requires a signed-in user.
 * Body: { html_content, client_name, expiry_days, password? }
 */
export const POST = withErrorHandling(async (request: Request) => {
  // Identity comes from the session cookie, never from the request. A caller
  // supplying their own creator_id could spend someone else's free tier, or
  // mint a fresh one per demo and never hit the limit at all.
  const identity = await getIdentity();
  if (!identity) return unauthorized();
  const creator_id = identity.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { html_content, client_name, expiry_days, password } = (body ??
    {}) as Record<string, unknown>;

  if (typeof html_content !== "string" || html_content.trim() === "") {
    return NextResponse.json(
      { error: "html_content is required." },
      { status: 400 }
    );
  }

  if (html_content.length > MAX_HTML_BYTES) {
    return NextResponse.json(
      { error: "That HTML file is too large (2 MB max)." },
      { status: 413 }
    );
  }

  if (typeof client_name !== "string" || client_name.trim() === "") {
    return NextResponse.json(
      { error: "client_name is required." },
      { status: 400 }
    );
  }

  const days = Number(expiry_days);
  if (!EXPIRY_OPTIONS.includes(days as (typeof EXPIRY_OPTIONS)[number])) {
    return NextResponse.json(
      { error: `expiry_days must be one of ${EXPIRY_OPTIONS.join(", ")}.` },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  // ---- Plan limits ---------------------------------------------------------
  // Enforced here rather than in the form, because the form is the client's.
  //
  // Claim first: someone who has just bought Pro should not be told they are
  // out of demos because they went straight back to the form without loading
  // the dashboard.
  await claimPendingActivation(supabase, creator_id, identity.email);

  const { plan } = await resolvePlan(supabase, creator_id);

  // Expiry is checked first because it costs nothing — no point claiming a
  // lifetime slot only to refund it a line later.
  if (days > maxExpiryDays(plan)) {
    return NextResponse.json(
      {
        error: `Free plan max expiry is ${FREE_MAX_EXPIRY_DAYS} days. Upgrade to Pro for 30 days.`,
        upgrade_required: true,
      },
      { status: 403 }
    );
  }

  // Counted against demos ever created, not demos currently live, so deleting
  // one does not hand the slot back. Null limit = Pro = unlimited.
  const claimed = await claimDemoSlot(
    supabase,
    creator_id,
    plan === "pro" ? null : FREE_MAX_DEMOS
  );

  if (claimed === null) {
    return NextResponse.json(
      {
        error: `Free plan limit reached: ${FREE_MAX_DEMOS} demos total. Upgrade to Pro for unlimited.`,
        upgrade_required: true,
      },
      { status: 403 }
    );
  }

  const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  // `slug` is unique; on the (vanishingly rare) collision, try a fresh one.
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug();

    const { error } = await supabase.from("demos").insert({
      slug,
      html_content,
      client_name: client_name.trim(),
      expiry_date: expiryDate.toISOString(),
      password_hash:
        typeof password === "string" && password.trim() !== ""
          ? password
          : null,
      creator_id,
    });

    if (!error) {
      return NextResponse.json({ slug, url: `/view/${slug}` }, { status: 201 });
    }

    // 23505 = unique_violation. Anything else is a real failure.
    if (error.code !== "23505") {
      console.error("[POST /api/demos] insert failed:", error);
      await releaseDemoSlot(supabase, creator_id);
      return NextResponse.json(
        { error: "Could not save the demo." },
        { status: 500 }
      );
    }
  }

  await releaseDemoSlot(supabase, creator_id);
  return NextResponse.json(
    { error: "Could not generate a unique link. Please try again." },
    { status: 500 }
  );
});

/**
 * GET /api/demos — list the signed-in creator's demos, newest first.
 * Deliberately omits `html_content`; the dashboard never needs it.
 */
export const GET = withErrorHandling(async () => {
  const creatorId = await getCreatorId();
  if (!creatorId) return unauthorized();

  const { data, error } = await getSupabaseAdmin()
    .from("demos")
    .select("slug, client_name, expiry_date, view_count, created_at, password_hash")
    .eq("creator_id", creatorId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[GET /api/demos] query failed:", error);
    return NextResponse.json(
      { error: "Could not load demos." },
      { status: 500 }
    );
  }

  // Map `password_hash` down to a boolean so the secret never leaves the server.
  const demos: DemoSummary[] = (data ?? []).map((row) => ({
    slug: row.slug,
    client_name: row.client_name,
    expiry_date: row.expiry_date,
    view_count: row.view_count,
    created_at: row.created_at,
    requires_password: Boolean(row.password_hash),
  }));

  return NextResponse.json({ demos });
});
