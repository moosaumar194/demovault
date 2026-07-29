"use client";

import { useEffect, useState } from "react";
import { useUser } from "./useUser";
import type { SubscriptionResponse } from "@/types/demo";

/**
 * The signed-in user's plan, for UI purposes only.
 *
 * Same caveat as `useUser`: never gate anything that matters on this. It picks
 * which words to render; `resolvePlan` on the server decides what you can do.
 *
 * The fetch is deliberately skipped while signed out. Most traffic to the
 * marketing page is anonymous, and `/api/subscription` answers those with a
 * 401 — no reason to spend a round trip per visit to learn nothing.
 *
 * A useful side effect of calling it when we *are* signed in: the route runs
 * `claimPendingActivation`, so someone who lands on the homepage after
 * checkout gets their Pro activated there rather than only on the dashboard.
 */
export function useSubscription() {
  const { user, loading: userLoading } = useUser();
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  // Depend on the id, not the user object: Supabase hands back a fresh object
  // on every token refresh, which would re-fetch for no reason.
  const userId = user?.id ?? null;

  useEffect(() => {
    if (userLoading) return;

    if (!userId) {
      setSubscription(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    fetch("/api/subscription", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((data: SubscriptionResponse | null) => {
        if (!active) return;
        setSubscription(data);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, userLoading]);

  return { subscription, loading: userLoading || loading, signedIn: !!user };
}
