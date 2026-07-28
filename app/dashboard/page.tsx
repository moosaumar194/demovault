"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { readJson, errorMessage } from "@/lib/fetchJson";
import { useUser } from "@/lib/useUser";
import LicenseBox from "@/app/components/LicenseBox";
import SignInButton from "@/app/components/SignInButton";
import UserMenu from "@/app/components/UserMenu";
import type { DemoSummary, SubscriptionResponse } from "@/types/demo";

export default function DashboardPage() {
  const { user, loading: authLoading } = useUser();
  const [demos, setDemos] = useState<DemoSummary[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);

  // No creator id is sent anywhere any more — the session cookie rides along
  // with each request and the server derives the identity from it.
  const loadDemos = useCallback(async () => {
    try {
      const response = await fetch("/api/demos", { cache: "no-store" });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(errorMessage(data, "Could not load demos."));
      }
      setDemos((data.demos as DemoSummary[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load demos.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSubscription = useCallback(async () => {
    try {
      const response = await fetch("/api/subscription", { cache: "no-store" });
      const data = await readJson(response);
      if (response.ok) setSubscription(data as unknown as SubscriptionResponse);
    } catch {
      // A plan lookup failure should not blank out the demo list below it.
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    loadDemos();
    loadSubscription();
  }, [user, authLoading, loadDemos, loadSubscription]);

  async function copyLink(slug: string) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/view/${slug}`
      );
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setError("Copy failed — your browser blocked clipboard access.");
    }
  }

  async function deleteDemo(slug: string, clientName: string) {
    if (
      !window.confirm(
        `Delete the demo for ${clientName}? The link will stop working immediately.`
      )
    ) {
      return;
    }

    setDeletingSlug(slug);
    try {
      const response = await fetch(`/api/demos/${slug}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await readJson(response);
        throw new Error(errorMessage(data, "Could not delete this demo."));
      }
      setDemos((current) => current.filter((demo) => demo.slug !== slug));
      // Refresh the live count. The free-plan usage bar tracks lifetime demos
      // created and deliberately will not move.
      loadSubscription();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setDeletingSlug(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-900">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-lg font-bold tracking-tight text-white">
          Demo<span className="text-emerald-400">Vault</span>
        </Link>
        <div className="flex items-center gap-3">
          {user && (
            <Link
              href="/"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              New demo
            </Link>
          )}
          <UserMenu />
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-6 pb-20">
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Your demos
        </h1>
        <p className="mb-6 mt-2 text-sm text-slate-400">
          Everything you have created, on any device you sign in from.
        </p>

        {!authLoading && !user ? (
          <SignedOut />
        ) : (
          <>
        <LicenseBox
          subscription={subscription}
          onActivated={loadSubscription}
        />

        {error && (
          <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {loading ? (
          <div className="mt-16 flex flex-col items-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-emerald-400" />
            <p className="mt-4 text-sm text-slate-500">Loading…</p>
          </div>
        ) : demos.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-6 py-16 text-center">
            <h2 className="text-lg font-semibold text-white">No demos yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-400">
              Once you create a protected link it will show up here with its
              view count and expiry.
            </p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Create your first demo
            </Link>
          </div>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {demos.map((demo) => (
              <DemoCard
                key={demo.slug}
                demo={demo}
                copied={copiedSlug === demo.slug}
                deleting={deletingSlug === demo.slug}
                onCopy={() => copyLink(demo.slug)}
                onDelete={() => deleteDemo(demo.slug, demo.client_name)}
              />
            ))}
          </ul>
        )}
          </>
        )}
      </div>
    </main>
  );
}

/** Shown in place of the demo list when nobody is signed in. */
function SignedOut() {
  return (
    <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-14 text-center">
      <h2 className="text-lg font-semibold text-white">
        Sign in to see your demos
      </h2>
      <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-slate-400">
        Your demos are tied to your GitHub account, so they follow you to any
        browser or device you sign in from.
      </p>
      <div className="flex justify-center">
        <SignInButton next="/dashboard" />
      </div>
    </div>
  );
}

function DemoCard({
  demo,
  copied,
  deleting,
  onCopy,
  onDelete,
}: {
  demo: DemoSummary;
  copied: boolean;
  deleting: boolean;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const expired = new Date(demo.expiry_date).getTime() < Date.now();

  return (
    <li className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-white">
            {demo.client_name}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Created {formatDate(demo.created_at)}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
            expired
              ? "border-red-500/30 bg-red-500/10 text-red-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          }`}
        >
          {expired ? "Expired" : "Active"}
        </span>
      </div>

      <dl className="mb-5 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Expires</dt>
          <dd className="mt-0.5 text-slate-300">
            {formatDate(demo.expiry_date)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Views</dt>
          <dd className="mt-0.5 text-slate-300">{demo.view_count}</dd>
        </div>
      </dl>

      {demo.requires_password && (
        <p className="mb-4 text-xs text-slate-500">🔒 Password protected</p>
      )}

      <div className="mt-auto flex gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          {copied ? "Copied!" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          className="rounded-lg border border-red-500/30 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
        >
          {deleting ? "…" : "Delete"}
        </button>
      </div>
    </li>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
