# DemoVault

Send clients a watermarked, expiring, optionally password-protected link to your
HTML demo instead of the source files.

Next.js 14 (App Router) · TypeScript · Tailwind CSS · Supabase.

---

## Setup

### 1. Install Node.js

This machine does not have Node on `PATH`. **Install Node 22 or newer** —
Next.js 14 itself only needs 18.17+, but `@supabase/supabase-js` v2.110 warns on
anything below 22. `nvm` avoids needing root:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
exec bash && nvm install 22 && nvm use 22
```

### 2. Install dependencies

```bash
cd ~/Websites/DemoVault
npm install
```

(`node_modules/` is already populated — re-run `npm install` after switching
Node versions to be safe.)

### 3. Create the database

In your Supabase project, open **SQL Editor → New query**, paste the contents of
[`supabase/schema.sql`](supabase/schema.sql), and run it. That creates the
`demos` table, its indexes, the `increment_view_count()` function, and enables
Row Level Security.

### 4. Configure environment

```bash
cp .env.local.example .env.local
```

Fill in the values from **Supabase → Project Settings → API**:

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL — **base URL only**, no `/rest/v1/` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key. Public by design — RLS-constrained, used only for sign-in. |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` secret key |
| `GUMROAD_PRODUCT_ID` | The product **id**, not its permalink — see below |
| `GUMROAD_API_TOKEN` | Optional — see "Pro plan" below |

`GUMROAD_PRODUCT_ID` must be the opaque id (`2um7qAC-9VyqQ5aEOeivhg==`), not
the permalink from the product URL (`bnpvso`, `demovault-pro`).
`/v2/licenses/verify` rejects a permalink with *"That license does not exist
for the provided product"*, which `lib/gumroad.ts` reports as **"Invalid
license"** — so a genuine, paid-up key looks fake and Pro can never activate.
Read it off the API rather than the dashboard:

```bash
gumroad products view <permalink> --json | jq -r .product.id
```

The service role key is server-only and is never imported into a client
component. `.env.local` is gitignored.

### 5. Enable GitHub sign-in

Creating a demo requires a GitHub account — see "Why sign-in" below.

1. **GitHub** → Settings → Developer settings → OAuth Apps → **New OAuth App**
   - Application name: `DemoVault`
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL:
     `https://<your-project-ref>.supabase.co/auth/v1/callback`
     — **Supabase's** callback, not this app's.
   - Then **Generate a new client secret** and copy both values.
2. **Supabase** → Authentication → Providers → GitHub → paste the client ID and
   secret → enable.
3. **Supabase** → Authentication → URL Configuration → set Site URL, and add
   every origin you sign in from under **Redirect URLs**:
   - `http://localhost:3000/**`
   - `https://your-app.vercel.app/**` (and any custom domain)

A GitHub OAuth App allows only one callback URL, but since that URL points at
Supabase rather than at you, one app covers both local and production —
Supabase redirects onward to whichever of your URLs is on the allowlist above.

**Two different redirects are involved, and mixing them up is the one mistake
worth calling out.** Signing in on the deployed app while GitHub has your app's
own URL saved produces *"The `redirect_uri` is not associated with this
application."*

| Value | Points at | Set in |
| --- | --- | --- |
| `redirect_uri` | Supabase's `/auth/v1/callback` | The GitHub OAuth App |
| `redirect_to` | This app's `/auth/callback` | Supabase → Redirect URLs |

GitHub only ever talks to Supabase, never to you — so the GitHub callback URL
stays pointed at Supabase no matter how many environments you deploy to. To see
exactly what Supabase sends GitHub:

```bash
curl -sSI "https://<your-project-ref>.supabase.co/auth/v1/authorize\
?provider=github&redirect_to=https://your-app.vercel.app/auth/callback" \
  | grep -i '^location:'
```

If a sign-in succeeds but lands you on `localhost` from a deployed site, the
GitHub side is fine and the origin is missing from Redirect URLs.

### Deploying

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, and `GUMROAD_PRODUCT_ID` in your host's
environment settings. A quick check that they took: `GET /api/subscription` on
the deployed URL should return `401`, not `500` — a config error surfaces as a
500 (see `lib/api.ts`).

Preview deployments get their own URLs, so sign-in fails there until those
origins are allowlisted too.

### 6. Run

```bash
npm run dev
```

Open http://localhost:3000.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page + upload form |
| `/dashboard` | Your demos, view counts, expiry, delete |
| `/view/[slug]` | The protected viewer your client opens |

### API

Routes marked 🔒 require a signed-in user and return `401` without one.

| Method | Endpoint | Notes |
| --- | --- | --- |
| `POST` | 🔒 `/api/demos` | `{ html_content, client_name, expiry_days, password? }` → `{ slug, url }` |
| `GET` | 🔒 `/api/demos` | Your demos, newest first. Never includes `html_content`. |
| `GET` | `/api/demos/[slug]` | Viewer payload. `404` unknown, `410` expired. Bumps `view_count`. |
| `POST` | `/api/demos/[slug]/unlock` | `{ password }` → `{ html_content }`. `401` on a wrong password. |
| `DELETE` | 🔒 `/api/demos/[slug]` | Scoped to the signed-in creator. |
| `GET` | 🔒 `/api/subscription` | `{ plan, expires_at, demo_count, lifetime_demos_created, demo_limit }` |
| `POST` | 🔒 `/api/verify-license` | `{ license_key, gumroad_email }` → activates Pro |
| `GET` | `/auth/callback` | GitHub OAuth return. Validates `next` against open redirects. |
| `POST` | `/auth/signout` | POST-only so a link or prefetch cannot sign you out. |

**No route reads an identity from a request body or query string.** The creator
id comes from the session cookie via `getCreatorId()` in `lib/session.ts`,
which uses `supabase.auth.getUser()` — not `getSession()`, which decodes the
cookie without verifying it and would accept a forged one.

---

## Pro plan (Gumroad)

| | Free | Pro |
| --- | --- | --- |
| Demos | 3 **ever created** | Unlimited |
| Max expiry | 7 days | 30 days |
| Price | $0 | $6/mo or $72/yr |

Limits are enforced in `POST /api/demos`, which returns `403` with
`upgrade_required: true` when one is hit. The upload form mirrors them (Pro-only
expiry options are disabled) but that is convenience only — the server is the
authority, since the form runs on the client's machine.

**The demo limit is a lifetime count, not a live one.** `creator_stats.
lifetime_demos_created` only ever goes up; deleting a demo does not hand the
slot back. Counting live rows instead meant a free user could delete one and
create another forever, which is not a limit. The check and the increment happen
inside `claim_demo_slot()` so two simultaneous requests cannot both slip past
the third. If the insert afterwards fails, `release_demo_slot()` refunds it.

A Pro subscriber's demos still count up. If they later lapse to free and are
already past three, they cannot create more without resubscribing.

**Pro follows the account, not the browser.** `subscriptions.creator_id` is the
GitHub user id, so signing in anywhere restores Pro. `license_key` is still
unique, so a key activated on one account returns `409` on another.

**Activation.** The buyer pastes their Gumroad license key into the dashboard.
`POST /api/verify-license` checks it against
`https://api.gumroad.com/v2/licenses/verify` **server-side** and, on success,
upserts a row into `subscriptions`. A browser-side check would be one devtools
breakpoint away from free Pro. Refunded, disputed, cancelled, ended, and
payment-failed purchases are all rejected.

**Renewals.** `expires_at` is a *recheck horizon*, not a hard cutoff. Once it
passes, `resolvePlan()` (`lib/plan.ts`) re-verifies against Gumroad and either
extends it or downgrades to free. Without that, every Pro user would silently
drop to free one billing period after activating.

**One license, one browser.** `license_key` is unique, so activating the same
key in a second browser returns `409` rather than cloning the subscription.

### A note on the Gumroad API token

`/v2/licenses/verify` is a **public endpoint** — it needs only `product_id` and
`license_key`, and verification works with no token at all (confirmed against
the live API). `GUMROAD_API_TOKEN` is therefore optional here: it is sent as a
Bearer header when set and omitted when not.

---

## Why sign-in

The free limit was originally keyed to a UUID in `localStorage`. That number is
a value the browser holds, and any value the browser holds it can throw away —
clearing site data minted a fresh identity with a fresh allowance, forever. Two
rounds of fixes ran into the same wall:

1. Counting *live* demos let a user delete one and create another indefinitely.
   Fixed by counting demos ever created (`creator_stats`).
2. Counting lifetime demos against a `localStorage` id was still reset by
   clearing site data. **Not fixable client-side** — hence GitHub sign-in.

OAuth was chosen over emailed magic links for one specific reason: it returns a
stable user id per account, so the `foo+1@…` and `f.o.o@…` aliasing tricks that
defeat email-keyed limits don't apply. One account is one identity however the
address is typed.

**Why GitHub specifically.** The people creating demos here are freelance web
developers — they all have a GitHub account and are usually already signed in,
so this is *less* friction than a Google prompt, not more. Setup is also far
simpler: a GitHub OAuth App is two form fields, with no consent-screen review
and no "unverified app" warning. And a developer's GitHub account carries real
accumulated value, so nobody burns a fresh one for three demo slots.

Note this gates *creators* only. Clients opening a demo link never sign in.

The side effect is that demos now follow the account rather than the browser,
which is why the old "copy your Creator ID somewhere safe" box is gone — signing
in on a new machine restores everything, properly.

## How the protection works

**Watermark.** Rendered in the parent document and layered *over* the iframe
(`z-index: 99999`, `pointer-events-none`), never inside it. Injecting it into
the demo would let the demo's own CSS or JS remove it, and an iframe-only
screenshot would come out clean. Clicks and scrolls pass straight through, so
the demo stays interactive.

**No file URL.** The markup is stored in Postgres and handed to an `iframe` via
`srcdoc`. There is no `.html` sitting at a guessable path.

**Not in view-source.** The viewer fetches the demo with client-side JavaScript,
so `Ctrl+U` on `/view/[slug]` shows the DemoVault shell, not your markup.

**Injected deterrents.** `lib/protection.ts` adds a `<style>` + `<script>` to
the demo before it reaches the browser: blocked context menu, blocked
`selectstart` / `dragstart` / `copy`, blocked F12 / `Ctrl+Shift+I,J,C` /
`Ctrl+U` / `Ctrl+S` / `Ctrl+P`, a `user-select: none` rule that still leaves
form fields typeable, and a `debugger` tripwire on an interval. The same key and
context-menu handlers run on the wrapper page.

**Expiry.** Enforced server-side. Past `expiry_date`, both the viewer route and
the unlock route return `410` — the markup never leaves the database.

### Known limitations

Be honest with yourself about the threat model: **this stops a non-technical
client, not a developer.**

- Anyone who opens the network tab can read the demo HTML from the API response.
  Client-side key blocking cannot prevent that; nothing served to a browser can.
- Passwords are stored as plain text, per the MVP spec. `password_hash` is the
  column name but not yet the contents. Before this handles anything sensitive,
  hash with bcrypt/argon2 in `POST /api/demos` and compare in the unlock route.
- The free limit is not airtight. It is keyed to a GitHub account, so clearing
  site data no longer resets it — but registering more GitHub accounts still
  works. That is minutes of effort per 3 demos rather than seconds, which is the
  point. If you ever need it genuinely closed, the lever is requiring a payment
  method, not a better identity provider — every OAuth provider has this same
  ceiling.
- Demos created before sign-in existed are orphaned: their `creator_id`
  is a dead `localStorage` UUID that no account matches, so they appear in no
  dashboard. Their links keep working until `expiry_date`, then they age out.
- Expiry hides a demo but does not delete the row. Add a scheduled job if you
  want the markup actually purged.

---

## Notes on the spec

Four deliberate departures from the original brief, all in the same direction —
not handing the client something the product exists to withhold:

1. **Password is verified on the server, not client-side.** Verifying in the
   browser means shipping either the password or the HTML (or both) to someone
   who has not authenticated yet. `GET /api/demos/[slug]` now returns
   `html_content: null` when a demo is locked, and `POST /api/demos/[slug]/unlock`
   trades a correct password for the markup.
2. **`DELETE` is scoped by `creator_id`.** As specified, knowing a slug — which
   every client you have ever sent a link to does — was enough to delete
   someone's demo.
3. **No `creator_id` on the wire at all.** The brief had the browser mint and
   send its own id. Every route now derives it from the session cookie instead;
   a caller-supplied id would let anyone read, delete, or bill against another
   account.
4. **`view_count` increments via a Postgres function** rather than a
   read-then-write in JavaScript, which would drop increments when two people
   open the same demo at once.

Row Level Security is enabled with no public policies, so a leaked `creator_id`
cannot be used directly against the Supabase REST API — all access goes through
these route handlers.
# demovault
# demovault
# demovault
