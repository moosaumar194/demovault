import { NextResponse } from "next/server";

type RouteHandler<Ctx> = (request: Request, context: Ctx) => Promise<Response>;

/**
 * Wrap a route handler so an uncaught throw becomes a readable JSON body
 * instead of Next's empty 500 — an empty body makes `response.json()` fail on
 * the client with "unexpected end of data", which tells you nothing about the
 * actual cause (usually a missing .env.local).
 */
export function withErrorHandling<Ctx>(
  handler: RouteHandler<Ctx>
): RouteHandler<Ctx> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unexpected server error.";

      // A missing/incomplete config is a 503: the server is fine, its
      // dependency just is not wired up yet. Same for an unapplied migration.
      // Covers both "Supabase is not configured" and "Supabase auth is not
      // configured" — the two env-var failures a fresh checkout hits.
      const isConfigError =
        message.includes("is not configured") ||
        message.startsWith("Database is out of date");

      console.error("[api]", err);

      // Config and migration failures are worth showing: they are actionable,
      // and say nothing an attacker could use. Everything else is an internal
      // failure, and `databaseError` folds Postgres' own message into those —
      // constraint and column names that belong in the log above, not in a
      // response body.
      return NextResponse.json(
        {
          error: isConfigError
            ? message
            : "Something went wrong on our end. Please try again.",
        },
        { status: isConfigError ? 503 : 500 }
      );
    }
  };
}
