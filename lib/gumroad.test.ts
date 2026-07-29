import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { verifyLicense } from "./gumroad";

const DAY = 86_400_000;
const from = (ms: number) => new Date(Date.now() + ms).toISOString();

/** A Gumroad 200 carrying a `purchase` object. */
function purchase(fields: Record<string, unknown>) {
  return respond(200, { success: true, purchase: { email: "a@b.c", ...fields } });
}

function respond(status: number, body: unknown) {
  return vi.fn(async () => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  })) as unknown as typeof fetch;
}

beforeEach(() => {
  process.env.GUMROAD_PRODUCT_ID = "test-product";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubFetch = (impl: typeof fetch) => vi.stubGlobal("fetch", impl);

describe("verifyLicense — refusing to confuse 'no' with 'could not ask'", () => {
  // Collapsing these two is how a Gumroad outage turns into a cancellation:
  // `resolvePlan` writes status='expired', which it never re-checks.
  it.each([
    ["a 500", respond(500, {})],
    ["a 503", respond(503, {})],
    ["a 429 rate limit", respond(429, {})],
    // Refusing *us* is not a verdict on the customer. If Gumroad ever starts
    // requiring auth here, or a token is revoked, downgrading every
    // subscriber at once would be the worst possible response.
    ["a 401", respond(401, {})],
    ["a 403", respond(403, {})],
    ["a 400 from our own bad request", respond(400, {})],
  ])("treats %s as retryable", async (_label, impl) => {
    stubFetch(impl);
    const result = await verifyLicense("KEY");
    expect(result).toMatchObject({ ok: false, retryable: true });
  });

  it("treats a thrown fetch as retryable", async () => {
    stubFetch(vi.fn(async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch);
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: true,
    });
  });

  it("treats an unparseable body as retryable, not a bad licence", async () => {
    // A proxy's HTML error page means something in front of Gumroad broke.
    stubFetch(vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    })) as unknown as typeof fetch);
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: true,
    });
  });

  it.each([
    ["a 404", respond(404, { success: false })],
    ["success:false", respond(200, { success: false })],
  ])("treats %s as a definite no", async (_label, impl) => {
    stubFetch(impl);
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: false,
      error: "Invalid license",
    });
  });

  it("times out rather than holding the request open", async () => {
    stubFetch(vi.fn(
      (_url: unknown, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError"))
          );
        })
    ) as unknown as typeof fetch);

    const result = await verifyLicense("KEY");
    expect(result).toMatchObject({ ok: false, retryable: true });
  }, 15_000);
});

describe("verifyLicense — entitlement", () => {
  it.each([
    ["refunded", { refunded: true }],
    ["charged back", { chargebacked: true }],
    ["disputed", { disputed: true }],
    ["a failed rebill", { subscription_failed_at: from(-DAY) }],
  ])("denies %s", async (_label, fields) => {
    stubFetch(purchase(fields));
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: false,
    });
  });

  it("accepts a plain renewing subscription", async () => {
    stubFetch(purchase({ recurrence: "monthly", subscription_id: "SUB" }));
    const result = await verifyLicense("KEY");

    expect(result).toMatchObject({ ok: true, endsAt: null, subscriptionId: "SUB" });
    if (!result.ok) throw new Error("unreachable");
    // Roughly a month out — the next time it is worth asking again.
    expect(result.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 25 * DAY);
  });
});

describe("verifyLicense — a scheduled cancellation is not a cancellation", () => {
  // Gumroad sets `subscription_cancelled_at` to the date the subscription will
  // STOP — the end of the period already paid for — not when cancel was
  // clicked. Reading its presence as "cancelled" locks out a paid-up customer,
  // including out of activating the licence they are still entitled to.
  it("keeps a cancelled-but-still-paid subscription valid", async () => {
    stubFetch(purchase({
      recurrence: "monthly",
      subscription_cancelled_at: from(30 * DAY),
    }));

    const result = await verifyLicense("KEY");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.endsAt).toBeInstanceOf(Date);
  });

  it("caps the recheck horizon at the end date", async () => {
    // No point asking again after entitlement has already lapsed.
    stubFetch(purchase({
      recurrence: "yearly",
      subscription_cancelled_at: from(5 * DAY),
    }));

    const result = await verifyLicense("KEY");
    if (!result.ok) throw new Error("expected entitlement");
    expect(result.expiresAt).toEqual(result.endsAt);
  });

  it("denies once the cancellation date has arrived", async () => {
    stubFetch(purchase({ subscription_cancelled_at: from(-DAY) }));
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: false,
    });
  });

  it("denies a subscription that has already ended", async () => {
    stubFetch(purchase({ subscription_ended_at: from(-DAY) }));
    expect(await verifyLicense("KEY")).toMatchObject({
      ok: false,
      retryable: false,
    });
  });

  it("still honours an end date in the future", async () => {
    stubFetch(purchase({ subscription_ended_at: from(10 * DAY) }));
    expect(await verifyLicense("KEY")).toMatchObject({ ok: true });
  });
});
