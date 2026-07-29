/** Shape of a row in the `demos` table. */
export interface Demo {
  id: string;
  slug: string;
  html_content: string;
  client_name: string;
  expiry_date: string;
  password_hash: string | null;
  view_count: number;
  creator_id: string;
  created_at: string;
}

/** Body accepted by `POST /api/demos`. */
export interface CreateDemoBody {
  html_content: string;
  client_name: string;
  expiry_days: number;
  password?: string;
}

/** Response from `POST /api/demos`. */
export interface CreateDemoResponse {
  slug: string;
  url: string;
}

/**
 * Response from `GET /api/demos/[slug]`.
 *
 * `html_content` is null when the demo is password protected and the caller
 * has not unlocked it yet — see `POST /api/demos/[slug]/unlock`.
 */
export interface DemoViewResponse {
  html_content: string | null;
  client_name: string;
  expiry_date: string;
  requires_password: boolean;
  view_count: number;
}

/** A row in the dashboard list. Never includes `html_content`. */
export interface DemoSummary {
  slug: string;
  client_name: string;
  expiry_date: string;
  view_count: number;
  created_at: string;
  requires_password: boolean;
}

/** Number of days a demo link stays alive. */
export const EXPIRY_OPTIONS = [3, 7, 14, 30] as const;
export type ExpiryDays = (typeof EXPIRY_OPTIONS)[number];

/** Response from `GET /api/subscription`. */
export interface SubscriptionResponse {
  plan: "free" | "pro";
  expires_at: string | null;
  /**
   * Set when Pro is cancelled but still running out the period already paid
   * for. Null means it is expected to renew.
   */
  cancels_at: string | null;
  /** Demos live right now. */
  demo_count: number;
  /** Demos ever created — what the free ceiling is measured against. */
  lifetime_demos_created: number;
  /** Null on Pro, which is unlimited. */
  demo_limit: number | null;
}
