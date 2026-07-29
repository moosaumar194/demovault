"use client";

import {
  FREE_MAX_DEMOS,
  FREE_MAX_EXPIRY_DAYS,
  PRO_MAX_EXPIRY_DAYS,
  GUMROAD_PRODUCT_URL,
} from "@/lib/plan";
import { useSubscription } from "@/lib/useSubscription";

const FREE_FEATURES = [
  `${FREE_MAX_DEMOS} demos, lifetime`,
  `${FREE_MAX_EXPIRY_DAYS}-day expiry`,
  "Watermark + link protection",
  "View tracking",
];

const PRO_FEATURES = [
  "Unlimited demos",
  `${PRO_MAX_EXPIRY_DAYS}-day expiry`,
  "Watermark + link protection",
  "Priority support",
];

const ON_THIS_PLAN = "You are on this plan";

export default function Pricing() {
  const { subscription, loading, signedIn } = useSubscription();

  // `loading` only ever applies to someone signed in — anonymous visitors
  // settle immediately, so the server-rendered HTML is what search engines and
  // first-time readers already saw.
  const status: "anonymous" | "loading" | "free" | "pro" = loading
    ? signedIn
      ? "loading"
      : "anonymous"
    : subscription?.plan === "pro"
      ? "pro"
      : "free";

  const isPro = status === "pro";

  return (
    <section className="mx-auto w-full max-w-4xl px-6 py-16">
      <h2 className="mb-3 text-center text-3xl font-bold tracking-tight sm:text-4xl">
        Simple pricing
      </h2>
      <p className="mx-auto mb-12 max-w-xl text-center text-slate-400">
        Start free with your GitHub account. Upgrade when {FREE_MAX_DEMOS} demos
        stops being enough.
      </p>

      {/* One column on phones, two from `sm` up. */}
      <div className="grid gap-6 sm:grid-cols-2">
        {/* Free */}
        <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-6 sm:p-8">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-400">
            Free
          </h3>
          <p className="mt-4 text-4xl font-bold text-white">$0</p>
          <p className="mt-1 text-sm text-slate-500">forever</p>

          <ul className="mt-6 space-y-3 text-sm">
            {FREE_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-slate-400">
                <Check className="text-slate-600" />
                {feature}
              </li>
            ))}
          </ul>

          {/* Claiming "you are on this plan" before the plan is known is the
              whole bug this component had, so while it is in flight the marker
              is only reserving its own height. */}
          {!isPro && (
            <p
              className={`mt-auto pt-8 text-center text-sm text-slate-500 ${
                status === "loading" ? "invisible" : ""
              }`}
              aria-hidden={status === "loading"}
            >
              {ON_THIS_PLAN}
            </p>
          )}
        </div>

        {/* Pro */}
        <div className="relative flex flex-col rounded-2xl border border-emerald-500/50 bg-emerald-500/[0.03] p-6 sm:p-8">
          <span className="absolute -top-3 left-6 rounded-full bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950">
            {isPro ? "Your plan" : "Recommended"}
          </span>

          <h3 className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
            Pro
          </h3>
          <p className="mt-4 text-4xl font-bold text-white">
            $6
            <span className="text-base font-normal text-slate-400">/month</span>
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {isPro && subscription?.cancels_at
              ? `ends ${formatDate(subscription.cancels_at)}`
              : isPro && subscription?.expires_at
                ? `renews ${formatDate(subscription.expires_at)}`
                : "or $72/year"}
          </p>

          <ul className="mt-6 space-y-3 text-sm">
            {PRO_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-slate-300">
                <Check className="text-emerald-400" />
                {feature}
              </li>
            ))}
          </ul>

          {/* Removed outright rather than disabled: someone already paying
              should have no route from here to a second subscription. */}
          {isPro ? (
            <p className="mt-auto pt-8 text-center text-sm font-medium text-emerald-400">
              {ON_THIS_PLAN}
            </p>
          ) : (
            <>
              <a
                href={GUMROAD_PRODUCT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 block rounded-lg bg-emerald-500 px-6 py-3.5 text-center font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Upgrade to Pro
              </a>
              <p className="mt-3 text-center text-xs text-slate-500">
                Activate your license key from the{" "}
                <a
                  href="/dashboard"
                  className="text-slate-400 underline hover:text-slate-200"
                >
                  dashboard
                </a>
                .
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Matches the renewal wording already used by `LicenseBox`. */
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function Check({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`mt-0.5 h-4 w-4 shrink-0 ${className}`}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1 1 0 111.42-1.42l2.79 2.79 6.79-6.79a1 1 0 011.42 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}
