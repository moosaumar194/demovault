const SLUG_LENGTH = 12;

/**
 * Generate a 12-character URL slug.
 *
 * `Math.random().toString(36).substring(2)` can return fewer than 12 usable
 * characters (trailing zeros get dropped), so we concatenate until we have
 * enough and then trim to a fixed length.
 */
export function generateSlug(): string {
  let out = "";
  while (out.length < SLUG_LENGTH) {
    out += Math.random().toString(36).substring(2);
  }
  return out.substring(0, SLUG_LENGTH);
}
