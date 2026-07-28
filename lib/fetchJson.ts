/**
 * Parse a response body that *should* be JSON but might not be.
 *
 * Empty bodies and HTML error pages are common when something upstream fails,
 * and calling `.json()` on them throws a `JSON.parse` error that hides the real
 * status code. This surfaces the status instead.
 */
export async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();

  if (!text.trim()) {
    return {
      error: response.ok
        ? "The server returned an empty response."
        : `Server error (${response.status}). Check the terminal running \`npm run dev\` for details.`,
    };
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {
      error: `Unexpected response from the server (${response.status}).`,
    };
  }
}

/** Pull an error message out of a parsed body, with a sensible fallback. */
export function errorMessage(body: Record<string, unknown>, fallback: string) {
  return typeof body.error === "string" ? body.error : fallback;
}
