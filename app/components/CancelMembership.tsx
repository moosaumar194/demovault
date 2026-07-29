"use client";

import { useEffect, useRef, useState } from "react";
import { FREE_MAX_DEMOS, FREE_MAX_EXPIRY_DAYS } from "@/lib/plan";

/**
 * Cancel flow for a Pro membership.
 *
 * The decision happens here — the button, the consequences, the confirmation.
 * Only the final irreversible step is handed to Gumroad, because Gumroad owns
 * the billing relationship and its public API is read-only on subscribers
 * (`resources :subscribers, only: [:index]` / `[:show]`). There is no seller
 * endpoint to cancel a customer, so anything that claimed to cancel from here
 * would either be a lie or would stop *our* access while their card kept being
 * charged — much worse than an extra click.
 */
export default function CancelMembership({
  renewsAt,
  onCancelled,
}: {
  renewsAt: string | null;
  onCancelled?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [handedOff, setHandedOff] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLAnchorElement>(null);
  const recheckedRef = useRef(false);

  // Coming back to this tab after the handoff is the one moment we know the
  // billing state may have just changed. `?refresh=1` skips the cached recheck
  // horizon, so the plan reflects the cancellation now rather than a month
  // from now, when the period would have lapsed anyway.
  useEffect(() => {
    if (!handedOff) return;

    const recheck = async () => {
      if (recheckedRef.current || document.visibilityState !== "visible") return;
      recheckedRef.current = true;
      try {
        await fetch("/api/subscription?refresh=1", { cache: "no-store" });
      } catch {
        // Non-fatal. The plan still corrects itself when the period lapses.
      }
      onCancelled?.();
    };

    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, [handedOff, onCancelled]);

  useEffect(() => {
    if (!open) return;

    // Land focus on the dialog rather than leaving it behind the backdrop.
    confirmRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
      >
        Cancel membership
      </button>

      {handedOff && !open && (
        <p className="mt-3 text-sm text-slate-500">
          Finish up in the Gumroad tab. Your plan here stays Pro until the
          period you have paid for runs out, then updates on its own.
        </p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={close}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-title"
            aria-describedby="cancel-body"
            // The backdrop closes on click; the card must not inherit that.
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
          >
            <h2 id="cancel-title" className="text-lg font-semibold text-white">
              Cancel your Pro membership?
            </h2>

            <div id="cancel-body" className="mt-3 space-y-3 text-sm text-slate-400">
              <p>
                You keep Pro until the end of the period you have already paid
                for
                {renewsAt ? <> — around {formatDate(renewsAt)}</> : null}. Your
                existing demos are not touched, and their expiry dates stay as
                they are.
              </p>
              <p>
                After that you go back to Free: {FREE_MAX_DEMOS} demos lifetime
                and a {FREE_MAX_EXPIRY_DAYS}-day maximum expiry on anything new.
              </p>
              <p className="text-slate-500">
                The last step happens on Gumroad — they take the payment, so
                they are the only ones who can stop it. You can change your card
                on that same screen instead, if that is what you are after.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={close}
                className="rounded-lg px-4 py-2.5 text-sm font-medium text-slate-400 transition hover:text-white"
              >
                Keep my membership
              </button>
              <a
                ref={confirmRef}
                href="/api/subscription/manage"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setHandedOff(true);
                  setOpen(false);
                }}
                className="rounded-lg bg-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-950 transition hover:bg-white"
              >
                Continue to Gumroad
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
