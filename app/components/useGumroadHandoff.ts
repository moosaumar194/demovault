"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps the plan in step with billing changes made on Gumroad.
 *
 * Cancelling and restarting both happen in a Gumroad tab, so the only signal
 * we get is the customer coming back to this one. That is the moment to ask
 * again: `?refresh=1` skips the cached recheck horizon, which would otherwise
 * be weeks away — and a horizon weeks away is exactly why a restart appeared
 * to do nothing.
 *
 * `arm()` is called when handing off. The recheck then runs once, on return.
 */
export function useGumroadHandoff(onReturn?: () => void) {
  const [handedOff, setHandedOff] = useState(false);
  const rechecked = useRef(false);

  const arm = useCallback(() => {
    rechecked.current = false;
    setHandedOff(true);
  }, []);

  useEffect(() => {
    if (!handedOff) return;

    const recheck = async () => {
      if (rechecked.current || document.visibilityState !== "visible") return;
      rechecked.current = true;
      try {
        await fetch("/api/subscription?refresh=1", { cache: "no-store" });
      } catch {
        // Non-fatal: the plan still corrects itself at the next recheck.
      }
      onReturn?.();
    };

    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, [handedOff, onReturn]);

  return { handedOff, arm };
}
