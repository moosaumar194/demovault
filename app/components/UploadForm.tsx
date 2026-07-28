"use client";

import { useEffect, useRef, useState } from "react";
import { readJson, errorMessage } from "@/lib/fetchJson";
import {
  FREE_MAX_DEMOS,
  FREE_MAX_EXPIRY_DAYS,
  GUMROAD_PRODUCT_URL,
} from "@/lib/plan";
import { useUser } from "@/lib/useUser";
import SignInButton from "./SignInButton";
import {
  EXPIRY_OPTIONS,
  type ExpiryDays,
  type SubscriptionResponse,
} from "@/types/demo";

/**
 * Where a half-filled form is parked while the user is away at GitHub.
 *
 * Signing in navigates the whole page away, so without this everything typed
 * before hitting the button is gone on return — which for this form means
 * re-pasting an entire HTML file.
 */
const DRAFT_KEY = "demovault_draft";

interface Draft {
  html: string;
  clientName: string;
  expiryDays: number;
  password: string;
}

export default function UploadForm() {
  const { user, loading: authLoading } = useUser();
  const [html, setHtml] = useState("");
  const [clientName, setClientName] = useState("");
  const [expiryDays, setExpiryDays] = useState<ExpiryDays>(7);
  const [password, setPassword] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Restore anything parked before a sign-in redirect, once.
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(DRAFT_KEY);
      if (!saved) return;
      window.sessionStorage.removeItem(DRAFT_KEY);

      const draft = JSON.parse(saved) as Draft;
      if (draft.html) setHtml(draft.html);
      if (draft.clientName) setClientName(draft.clientName);
      if (draft.password) setPassword(draft.password);
      if (EXPIRY_OPTIONS.includes(draft.expiryDays as ExpiryDays)) {
        setExpiryDays(draft.expiryDays as ExpiryDays);
      }
    } catch {
      // Corrupt or unavailable storage is not worth surfacing.
    }
  }, []);

  // Look up the plan so the expiry options can reflect it. Signed-out users get
  // the free defaults. The server enforces the real limits either way.
  useEffect(() => {
    if (authLoading || !user) return;

    (async () => {
      try {
        const response = await fetch("/api/subscription", {
          cache: "no-store",
        });
        const data = await readJson(response);
        if (response.ok) {
          setSubscription(data as unknown as SubscriptionResponse);
        }
      } catch {
        // Offline or misconfigured: fall through to the free-plan defaults.
      }
    })();
  }, [user, authLoading]);

  const isPro = subscription?.plan === "pro";

  /** Park the form so signing in does not cost the user their work. */
  function saveDraft() {
    try {
      const draft: Draft = { html, clientName, expiryDays, password };
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Quota exceeded on a very large paste — sign-in still proceeds.
    }
  }

  /** Read a dropped/selected .html file straight into the textarea. */
  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setHtml(String(reader.result ?? ""));
      setFileName(file.name);
      setError(null);
    };
    reader.onerror = () => setError("Could not read that file.");
    reader.readAsText(file);
  }

  function clearFile() {
    setFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setShowUpgrade(false);

    if (!html.trim()) {
      setError("Paste your HTML or upload an .html file first.");
      return;
    }
    if (!clientName.trim()) {
      setError("Who is this demo for? Add a client name.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/demos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // No creator id: the server reads it from the session cookie.
        body: JSON.stringify({
          html_content: html,
          client_name: clientName,
          expiry_days: expiryDays,
          password: password.trim() || undefined,
        }),
      });

      const data = await readJson(response);
      if (!response.ok) {
        // 403 means a plan ceiling was hit — offer the upgrade inline.
        if (data.upgrade_required) setShowUpgrade(true);
        throw new Error(errorMessage(data, "Something went wrong."));
      }

      setShareUrl(`${window.location.origin}${String(data.url)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed — select the link and copy it manually.");
    }
  }

  function reset() {
    setHtml("");
    setClientName("");
    setPassword("");
    setExpiryDays(7);
    setShareUrl(null);
    setCopied(false);
    clearFile();
  }

  // ---- Success state -------------------------------------------------------
  if (shareUrl) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6 sm:p-8">
        <div className="mb-4 flex items-center gap-2 text-emerald-400">
          <svg
            className="h-5 w-5 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z"
              clipRule="evenodd"
            />
          </svg>
          <h3 className="text-lg font-semibold">Your protected link is ready</h3>
        </div>

        <p className="mb-4 text-sm text-slate-400">
          Send this to {clientName || "your client"}. It expires in {expiryDays}{" "}
          days.
        </p>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 font-mono text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={copyLink}
            className="shrink-0 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            {copied ? "Copied!" : "Copy link"}
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-700 px-5 py-2.5 text-center text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            Preview it
          </a>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            Create another
          </button>
        </div>
      </div>
    );
  }

  // ---- Form state ----------------------------------------------------------
  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-2xl sm:p-8"
    >
      <div className="mb-5">
        <label
          htmlFor="html"
          className="mb-2 block text-sm font-medium text-slate-300"
        >
          Your HTML
        </label>
        <textarea
          id="html"
          rows={8}
          value={html}
          onChange={(e) => {
            setHtml(e.target.value);
            if (fileName) clearFile();
          }}
          placeholder="<!DOCTYPE html>&#10;<html>&#10;  ..."
          className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
      </div>

      <div className="mb-6">
        <label
          htmlFor="file"
          className="mb-2 block text-sm font-medium text-slate-300"
        >
          …or upload an .html file
        </label>
        <input
          id="file"
          ref={fileInputRef}
          type="file"
          accept=".html,.htm,text/html"
          onChange={handleFile}
          className="block w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 text-sm text-slate-400 file:mr-4 file:cursor-pointer file:border-0 file:bg-slate-800 file:px-4 file:py-3 file:text-sm file:font-medium file:text-slate-200 hover:file:bg-slate-700"
        />
        {fileName && (
          <p className="mt-2 text-xs text-emerald-400">Loaded {fileName}</p>
        )}
      </div>

      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="client"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Client name
          </label>
          <input
            id="client"
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Acme Corp"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Shown in the watermark across the demo.
          </p>
        </div>

        <div>
          <label
            htmlFor="expiry"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Link expires in
          </label>
          <select
            id="expiry"
            value={expiryDays}
            onChange={(e) => setExpiryDays(Number(e.target.value) as ExpiryDays)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            {EXPIRY_OPTIONS.map((days) => {
              const locked = !isPro && days > FREE_MAX_EXPIRY_DAYS;
              return (
                <option key={days} value={days} disabled={locked}>
                  {days} days{locked ? " — Pro only" : ""}
                </option>
              );
            })}
          </select>
          {!isPro && (
            <p className="mt-1.5 text-xs text-slate-500">
              Free plan caps expiry at {FREE_MAX_EXPIRY_DAYS} days.
            </p>
          )}
        </div>
      </div>

      <div className="mb-6">
        <label
          htmlFor="password"
          className="mb-2 block text-sm font-medium text-slate-300"
        >
          Password{" "}
          <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <input
          id="password"
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Leave blank for no password"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          <p>{error}</p>
          {showUpgrade && (
            <a
              href={GUMROAD_PRODUCT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Upgrade to Pro — $6/month
            </a>
          )}
        </div>
      )}

      {authLoading ? (
        <div className="h-[52px] w-full animate-pulse rounded-lg bg-slate-800" />
      ) : user ? (
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-emerald-500 px-6 py-3.5 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Creating link…" : "Create protected link"}
        </button>
      ) : (
        <>
          <SignInButton
            next="/"
            label="Continue with GitHub to create"
            onBeforeRedirect={saveDraft}
            className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-white px-6 py-3.5 font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <p className="mt-3 text-center text-xs text-slate-500">
            Free accounts get {FREE_MAX_DEMOS} demos. What you have typed here is
            kept while you sign in.
          </p>
        </>
      )}
    </form>
  );
}
