"use client";

import Link from "next/link";
import { useUser } from "@/lib/useUser";
import SignInButton from "./SignInButton";

/**
 * Header slot: sign-in button when signed out, email + sign-out when signed in.
 */
export default function UserMenu({ next = "/dashboard" }: { next?: string }) {
  const { user, loading } = useUser();

  if (loading) {
    return <div className="h-9 w-32 animate-pulse rounded-lg bg-slate-800" />;
  }

  if (!user) {
    return (
      <SignInButton
        next={next}
        label="Sign in"
        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
      />
    );
  }

  // GitHub users can keep their email private, in which case Supabase returns a
  // …@users.noreply.github.com address or nothing at all. The username is both
  // more reliable and what a developer actually recognises as their identity.
  const label =
    (user.user_metadata?.user_name as string | undefined) ??
    (user.user_metadata?.preferred_username as string | undefined) ??
    user.email ??
    "Signed in";

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/dashboard"
        className="hidden max-w-[14rem] truncate text-sm text-slate-400 transition hover:text-white sm:block"
        title={label}
      >
        {label}
      </Link>
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-400 transition hover:border-slate-500 hover:text-white"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
