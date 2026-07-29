import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePlan } from "./plan";
import { verifyLicense } from "./gumroad";

vi.mock("./gumroad", () => ({ verifyLicense: vi.fn() }));
const mockVerify = vi.mocked(verifyLicense);

const DAY = 86_400_000;
const from = (ms: number) => new Date(Date.now() + ms).toISOString();

interface Row {
  license_key: string;
  status: string;
  expires_at: string | null;
}

/**
 * Minimal stand-in for the query builder, recording what would be written.
 * `writes` is the interesting part: several of these tests are really about
 * what must *not* be persisted.
 */
function fakeDb(row: Row | null) {
  const writes: Record<string, unknown>[] = [];
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => ({ data: row, error: null }),
    update: (patch: Record<string, unknown>) => {
      writes.push(patch);
      return { eq: async () => ({ error: null }) };
    },
  };
  return { writes, client: { from: () => chain } as unknown as SupabaseClient };
}

const entitled = (endsAt: Date | null = null) => ({
  ok: true as const,
  email: "a@b.c",
  expiresAt: endsAt ?? new Date(Date.now() + 30 * DAY),
  endsAt,
  subscriptionId: "SUB",
});

beforeEach(() => mockVerify.mockReset());

describe("resolvePlan — who is on Pro", () => {
  it("has no subscription row means free", async () => {
    const { client, writes } = fakeDb(null);
    expect(await resolvePlan(client, "c1")).toMatchObject({ plan: "free" });
    expect(writes).toHaveLength(0);
  });

  it("treats an expired row as free", async () => {
    const { client } = fakeDb({
      license_key: "K",
      status: "expired",
      expires_at: from(20 * DAY),
    });
    expect(await resolvePlan(client, "c1")).toMatchObject({ plan: "free" });
  });

  it("counts pending_cancellation as still Pro", async () => {
    // They paid for the period; scheduling a cancellation must not downgrade.
    const { client } = fakeDb({
      license_key: "K",
      status: "pending_cancellation",
      expires_at: from(20 * DAY),
    });

    const state = await resolvePlan(client, "c1");
    expect(state.plan).toBe("pro");
    expect(state.cancels_at).not.toBeNull();
  });

  it("reports an active subscription as renewing, not ending", async () => {
    const { client } = fakeDb({
      license_key: "K",
      status: "active",
      expires_at: from(20 * DAY),
    });

    const state = await resolvePlan(client, "c1");
    expect(state).toMatchObject({ plan: "pro", cancels_at: null });
  });

  it("does not call Gumroad while inside the horizon", async () => {
    const { client } = fakeDb({
      license_key: "K",
      status: "active",
      expires_at: from(20 * DAY),
    });

    await resolvePlan(client, "c1");
    expect(mockVerify).not.toHaveBeenCalled();
  });
});

describe("resolvePlan — rechecking once the horizon passes", () => {
  const overdue = (): Row => ({
    license_key: "K",
    status: "active",
    expires_at: from(-DAY),
  });

  it("extends a subscription that is still being paid for", async () => {
    mockVerify.mockResolvedValue(entitled());
    const { client, writes } = fakeDb(overdue());

    expect(await resolvePlan(client, "c1")).toMatchObject({ plan: "pro" });
    expect(writes[0]).toMatchObject({ status: "active" });
  });

  it("records a wind-down rather than a renewal", async () => {
    mockVerify.mockResolvedValue(entitled(new Date(Date.now() + 10 * DAY)));
    const { client, writes } = fakeDb(overdue());

    const state = await resolvePlan(client, "c1");
    expect(state.cancels_at).not.toBeNull();
    expect(writes[0]).toMatchObject({ status: "pending_cancellation" });
  });

  it("downgrades when Gumroad gives a definite no", async () => {
    mockVerify.mockResolvedValue({
      ok: false,
      retryable: false,
      error: "This subscription was cancelled.",
    });
    const { client, writes } = fakeDb(overdue());

    expect(await resolvePlan(client, "c1")).toMatchObject({ plan: "free" });
    expect(writes[0]).toMatchObject({ status: "expired" });
  });

  // The one that matters most: status='expired' is a one-way door, since the
  // early return treats any non-live row as free without ever asking again.
  // A blip must not spend it.
  it("keeps Pro, and writes NOTHING, when Gumroad is unreachable", async () => {
    mockVerify.mockResolvedValue({
      ok: false,
      retryable: true,
      error: "Could not reach Gumroad.",
    });
    const { client, writes } = fakeDb(overdue());

    expect(await resolvePlan(client, "c1")).toMatchObject({ plan: "pro" });
    // Leaving the row reading "recheck due" is what lets it self-heal.
    expect(writes).toHaveLength(0);
  });

  it("preserves a pending cancellation across an outage", async () => {
    mockVerify.mockResolvedValue({
      ok: false,
      retryable: true,
      error: "Could not reach Gumroad.",
    });
    const { client } = fakeDb({
      license_key: "K",
      status: "pending_cancellation",
      expires_at: from(-DAY),
    });

    const state = await resolvePlan(client, "c1");
    expect(state.plan).toBe("pro");
    expect(state.cancels_at).not.toBeNull();
  });
});

describe("resolvePlan — forced refresh", () => {
  it("rechecks before the horizon when asked", async () => {
    // What the dashboard sends after a cancel or restart handoff; without it
    // the plan would keep claiming it renews until the period lapsed.
    mockVerify.mockResolvedValue(entitled(new Date(Date.now() + 10 * DAY)));
    const { client, writes } = fakeDb({
      license_key: "K",
      status: "active",
      expires_at: from(20 * DAY),
    });

    const state = await resolvePlan(client, "c1", { force: true });
    expect(mockVerify).toHaveBeenCalledOnce();
    expect(state.cancels_at).not.toBeNull();
    expect(writes[0]).toMatchObject({ status: "pending_cancellation" });
  });

  it("clears a stale cancellation once the customer restarts", async () => {
    mockVerify.mockResolvedValue(entitled(null));
    const { client, writes } = fakeDb({
      license_key: "K",
      status: "pending_cancellation",
      expires_at: from(20 * DAY),
    });

    const state = await resolvePlan(client, "c1", { force: true });
    expect(state.cancels_at).toBeNull();
    expect(writes[0]).toMatchObject({ status: "active" });
  });
});
