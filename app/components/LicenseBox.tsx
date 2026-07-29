"use client";

import { useState } from "react";
import { readJson, errorMessage } from "@/lib/fetchJson";
import CancelMembership from "./CancelMembership";
import { useGumroadHandoff } from "./useGumroadHandoff";
import { FREE_MAX_DEMOS, GUMROAD_PRODUCT_URL } from "@/lib/plan";
import type { SubscriptionResponse } from "@/types/demo";

export default function LicenseBox({
  subscription,
  onActivated,
}: {
  subscription: SubscriptionResponse | null;
  onActivated: () => void;
}) {
  // A restart happens entirely on Gumroad, so returning to this tab is the
  // only cue that the plan may have changed.
  const { handedOff: restartHandedOff, arm: armRestart } =
    useGumroadHandoff(onActivated);
  const [licenseKey, setLicenseKey] = useState("");
  const [email, setEmail] = useState("");
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function activate(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setActivating(true);

    try {
      const response = await fetch("/api/verify-license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // No creator id: the server takes it from the session cookie.
        body: JSON.stringify({
          license_key: licenseKey,
          gumroad_email: email,
        }),
      });

      const data = await readJson(response);
      if (!response.ok || !data.success) {
        throw new Error(errorMessage(data, "Could not activate that license."));
      }

      setSuccess(true);
      setLicenseKey("");
      setEmail("");
      onActivated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not activate.");
    } finally {
      setActivating(false);
    }
  }

  // Skeleton while the plan is still loading, so the box does not pop in.
  if (!subscription) {
    return (
      <div className="mb-8 h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/40" />
    );
  }

  const isPro = subscription.plan === "pro";

  return (
    <div className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-400">
          Your plan:{" "}
          {isPro ? (
            <span className="font-semibold text-emerald-400">Pro</span>
          ) : (
            <span className="font-semibold text-slate-200">Free</span>
          )}
        </h2>

        {isPro && (
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
            Unlimited demos
          </span>
        )}
      </div>

      {isPro ? (
        <>
          {subscription.cancels_at ? (
            <>
              <p className="mt-2 text-sm text-amber-300/90">
                Cancelled — Pro ends {formatDate(subscription.cancels_at)}. You
                keep everything until then.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Changed your mind? You can restart from{" "}
                <a
                  href="/api/subscription/manage"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={armRestart}
                  className="text-slate-400 underline underline-offset-2 hover:text-slate-200"
                >
                  your Gumroad subscription
                </a>
                .
              </p>

              {restartHandedOff && (
                <p className="mt-2 text-sm text-slate-500">
                  Restarted on Gumroad? Come back to this tab and it updates
                  automatically.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-slate-400">
                {subscription.expires_at
                  ? `Pro active — renews ${formatDate(
                      subscription.expires_at
                    )}. Thank you!`
                  : "Pro active. Thank you!"}
              </p>

              <CancelMembership
                renewsAt={subscription.expires_at}
                onCancelled={onActivated}
              />
            </>
          )}
        </>
      ) : (
        <>
          {/* Lifetime, not live: deleting a demo does not free a slot. */}
          <UsageBar
            used={subscription.lifetime_demos_created}
            limit={subscription.demo_limit ?? FREE_MAX_DEMOS}
          />

          <a
            href={GUMROAD_PRODUCT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Upgrade to Pro — $6/month
          </a>

          <form
            onSubmit={activate}
            className="mt-6 border-t border-slate-800 pt-5"
          >
            <label
              htmlFor="license"
              className="mb-2 block text-sm text-slate-400"
            >
              Already purchased? Enter your license key:
            </label>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="license"
                type="text"
                required
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="License key from Gumroad email"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your Gumroad email"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={activating || !licenseKey.trim()}
                className="shrink-0 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {activating ? "Checking…" : "Activate Pro"}
              </button>
            </div>

            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
            {success && (
              <p className="mt-3 text-sm text-emerald-400">
                License activated — welcome to Pro.
              </p>
            )}
          </form>
        </>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function UsageBar({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const atLimit = used >= limit;

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-sm text-slate-400">
        <span className={atLimit ? "text-red-400" : "text-slate-300"}>
          {used}/{limit}
        </span>{" "}
        free demos used — lifetime, deleting does not free a slot
      </p>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
        role="progressbar"
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={limit}
      >
        <div
          className={`h-full rounded-full transition-all ${
            atLimit ? "bg-red-500" : "bg-emerald-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
