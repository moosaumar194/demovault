"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Watermark from "@/app/components/Watermark";
// Aliased: this file already has an `errorMessage` piece of state.
import { readJson, errorMessage as getErrorMessage } from "@/lib/fetchJson";
import type { DemoViewResponse } from "@/types/demo";

type Status = "loading" | "locked" | "ready" | "expired" | "missing" | "error";

export default function DemoViewer({ slug }: { slug: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [meta, setMeta] = useState<DemoViewResponse | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const [password, setPassword] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // React 18 StrictMode mounts effects twice in dev; without this guard the
  // view counter would tick up by two on every local page load.
  const fetched = useRef(false);

  useEffect(() => {
    if (fetched.current) return;
    fetched.current = true;

    (async () => {
      try {
        const response = await fetch(`/api/demos/${slug}`, {
          cache: "no-store",
        });
        const data = await readJson(response);

        if (response.status === 410) return setStatus("expired");
        if (response.status === 404) return setStatus("missing");
        if (!response.ok) {
          setErrorMessage(getErrorMessage(data, "Could not load this demo."));
          return setStatus("error");
        }

        setMeta(data as unknown as DemoViewResponse);

        if (data.requires_password) {
          setStatus("locked");
        } else {
          setHtml(data.html_content as string);
          setStatus("ready");
        }
      } catch {
        setErrorMessage("Could not reach the server.");
        setStatus("error");
      }
    })();
  }, [slug]);

  /**
   * Mirror the iframe's protections on the wrapper page, so right-clicking the
   * top bar or the watermark gutter behaves the same as right-clicking the demo.
   */
  useEffect(() => {
    if (status !== "ready") return;

    const block = (e: Event) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      const blocked =
        k === "f12" ||
        (ctrl && e.shiftKey && (k === "i" || k === "j" || k === "c")) ||
        (ctrl && (k === "u" || k === "s" || k === "p"));
      if (blocked) e.preventDefault();
    };

    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [status]);

  const submitPassword = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setPasswordError(null);
      setUnlocking(true);

      try {
        const response = await fetch(`/api/demos/${slug}/unlock`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = await readJson(response);

        if (response.status === 410) return setStatus("expired");
        if (!response.ok) {
          setPasswordError(getErrorMessage(data, "Could not unlock this demo."));
          return;
        }

        setHtml(data.html_content as string);
        setStatus("ready");
      } catch {
        setPasswordError("Could not reach the server.");
      } finally {
        setUnlocking(false);
      }
    },
    [slug, password]
  );

  // ---- Non-viewing states --------------------------------------------------
  if (status === "loading") {
    return (
      <Centered>
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-emerald-400" />
        <p className="mt-4 text-sm text-slate-500">Loading demo…</p>
      </Centered>
    );
  }

  if (status === "expired") {
    return (
      <Centered>
        <Badge tone="red">Link expired</Badge>
        <h1 className="mt-5 text-2xl font-bold text-white sm:text-3xl">
          This demo has expired
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
          The developer set this link to stop working after a fixed window. Get
          in touch with them if you still need access.
        </p>
      </Centered>
    );
  }

  if (status === "missing") {
    return (
      <Centered>
        <Badge tone="slate">Not found</Badge>
        <h1 className="mt-5 text-2xl font-bold text-white sm:text-3xl">
          No demo at this link
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
          Double-check the URL — it may have been deleted or mistyped.
        </p>
      </Centered>
    );
  }

  if (status === "error") {
    return (
      <Centered>
        <Badge tone="red">Error</Badge>
        <h1 className="mt-5 text-2xl font-bold text-white sm:text-3xl">
          Something went wrong
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
          {errorMessage}
        </p>
      </Centered>
    );
  }

  if (status === "locked") {
    return (
      <Centered>
        <form
          onSubmit={submitPassword}
          className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-left sm:p-8"
        >
          <Badge tone="emerald">Password required</Badge>
          <h1 className="mb-1 mt-5 text-xl font-bold text-white">
            This demo is locked
          </h1>
          <p className="mb-6 text-sm text-slate-400">
            {meta?.client_name
              ? `Prepared for ${meta.client_name}.`
              : "Enter the password you were given."}
          </p>

          <label htmlFor="pw" className="mb-2 block text-sm text-slate-300">
            Password
          </label>
          <input
            id="pw"
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />

          {passwordError && (
            <p className="mt-3 text-sm text-red-400">{passwordError}</p>
          )}

          <button
            type="submit"
            disabled={unlocking || !password}
            className="mt-5 w-full rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {unlocking ? "Unlocking…" : "View demo"}
          </button>
        </form>
      </Centered>
    );
  }

  // ---- Viewing state -------------------------------------------------------
  const expires = meta ? new Date(meta.expiry_date) : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950">
      {/* Top bar */}
      <header className="z-10 flex shrink-0 flex-col gap-1 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:text-sm">
        <span className="font-medium text-slate-200">
          Protected Demo for{" "}
          <span className="text-emerald-400">{meta?.client_name}</span>
        </span>
        <span className="text-slate-500">
          {expires &&
            `Expires ${expires.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}`}
        </span>
      </header>

      {/* Demo + watermark */}
      <div className="relative flex-1">
        {/*
          srcdoc (never a file URL) keeps the markup out of any directory the
          client could browse, and because we fetch it with JavaScript it does
          not appear in "view source" of this page either.
        */}
        <iframe
          title={`Demo for ${meta?.client_name ?? "client"}`}
          srcDoc={html ?? ""}
          className="h-full w-full border-0 bg-white"
        />
        <Watermark clientName={meta?.client_name ?? "Confidential"} />
      </div>
    </div>
  );
}

/* ---- Small presentational helpers ---------------------------------------- */

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-900 px-6 text-center">
      {children}
    </main>
  );
}

function Badge({
  tone,
  children,
}: {
  tone: "red" | "emerald" | "slate";
  children: React.ReactNode;
}) {
  const tones = {
    red: "border-red-500/30 bg-red-500/10 text-red-400",
    emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    slate: "border-slate-700 bg-slate-800/60 text-slate-400",
  } as const;

  return (
    <span
      className={`inline-block rounded-full border px-4 py-1.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
