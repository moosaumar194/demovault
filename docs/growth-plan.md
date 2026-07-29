# DemoVault — Launch & SEO Plan

A working document. Tick things off, cross things out, add what you learn.
Nothing here is sacred except the honest timeline below.

---

## Read this first

**SEO will not bring your first customer.** Or your tenth. Search traffic for a
brand-new site takes 3–6 months to become real, and you have no domain
authority, one page, and no backlinks. That is not pessimism, it is the
schedule.

What brings your first customers is **going where freelance web developers
already complain about the problem you solve** and being useful there.

So run two tracks at once:

- **Track A — Distribution.** Weeks 1–8. This is where sales come from.
- **Track B — SEO.** Starts now, pays out in month 3+. Compounds forever.

Do not skip B because it is slow, and do not expect B to save you in week 2.

**Where you are today** (measured, not guessed):

| | |
| --- | --- |
| Indexable pages | **1** |
| Words on that page | ~800, mostly UI labels |
| Headings | 3 (`Protect Your Website Demos From Theft`, `Simple pricing`, `How it works`) |
| Backlinks | 0 |
| Domain | `demovault-cyan.vercel.app` — a shared subdomain |
| Gumroad page title | `DemoVault Pro` — no keywords at all |

---

## Stage 0 — Before you post anywhere

Half a day. Do not advertise before these are done.

- [ ] **Buy a domain.** ~$10/year. `demovault.com`, `.app`, `.io`, whatever is
      free. **This is not optional for SEO** — you cannot build authority on a
      `vercel.app` subdomain you do not own, and every link you earn before
      you move is a link you lose. Point it at Vercel, then update `SITE_URL`
      in `app/layout.tsx` and the URLs in `app/robots.ts` / `app/sitemap.ts`.
- [ ] **One real purchase.** A friend, real card, $6, refund after. The
      payment path has never run outside test mode.
- [ ] **Google Search Console** — add the domain, submit `/sitemap.xml`. This
      is how you find out what people actually search to reach you.
- [ ] **Analytics.** Vercel Analytics is one line, or Plausible if you want
      referrers without cookie banners.
- [ ] **Fix the Gumroad title.** It is `DemoVault Pro`. Gumroad's domain has
      real authority — you are wasting it. Make it
      `DemoVault Pro — Send Clients Website Demos They Can't Steal`.

---

## Stage 1 — Technical SEO foundation

Mostly done already. Confirm, then move on — this is the part people
over-invest in.

- [x] Title and meta description
- [x] OpenGraph / Twitter card (link previews)
- [x] `robots.txt`, `sitemap.xml`
- [x] Client demo pages set to `noindex` (correct — those are private)
- [x] Fast, mobile-friendly, HTTPS
- [ ] One `<h1>` per page, `<h2>` for each section (already close)
- [ ] Add `FAQPage` structured data to the landing page — it can win you the
      expandable FAQ block in Google results, which is free real estate
- [ ] Alt text on every image

Do **not** spend more than a day here. Technical SEO is a floor, not a
strategy.

---

## Stage 2 — The pages that can actually rank

Your one page cannot rank for anything, because it targets a phrase nobody
searches: *"protect your website demos from theft"*. Nobody types that. They
type the **problem**.

Write one article a week. 800–1,500 words. Each answers a real question, and
ends with a natural mention of DemoVault — not a sales pitch.

**Start with these five.** They are long-tail, low-competition, and every
person who searches them is exactly your buyer:

1. **"How to show a client a website demo without them stealing it"**
   — your core keyword. Write this one first.
2. **"What to do when a client refuses to pay for a website"**
   — high emotion, high search, huge overlap with your buyer.
3. **"How to password protect an HTML page without a server"**
   — technical, easy to rank, brings developers.
4. **"Should you send clients the source files before final payment?"**
   — opinion piece. Very shareable on Reddit and X.
5. **"How to add an expiring link to anything you send a client"**

For each, before writing: search the phrase, read the top 3 results, and write
something more specific and more honest than they did. You have an advantage
they do not — you have actually lived this problem.

**Where to publish:** on your own domain, at `/blog/...`. Not Medium, not
dev.to as the original. Cross-post to dev.to and Hashnode *after* a week with
a canonical link back to yours.

---

## Stage 3 — Distribution: where your buyers are

This is Track A. This is what actually sells in months 1–2.

### Reddit — highest potential, easiest to get banned

Most subs ban self-promotion outright. The rule that works: **be useful 20
times, mention your product once.**

| Subreddit | How to use it |
| --- | --- |
| r/freelance | Answer "client won't pay" threads. Your natural habitat. |
| r/webdev | Very anti-promo. Comment only, never post a link. |
| r/web_design | Same. Contribute genuinely. |
| r/forhire | Watch for the problem being described, don't pitch. |
| r/SideProject | **Promotion allowed.** Post your build story here. |
| r/IndieBiz, r/alphaandbetausers | Promotion allowed. |
| r/Entrepreneur | Story format only — "I built X because Y happened to me". |

Read each sub's rules before posting. One ban is permanent and you only get
one account's worth of reputation.

**The post that works:** the story of a client who took your demo and
disappeared, what you built because of it, and a link at the bottom. Not
"check out my SaaS".

### YouTube

You already spend time here, so use it. Short, specific, screen-recorded:

- "How I stop clients stealing my website demos" (3–5 min, show the product)
- "Client ghosted me after I sent the files — here's what I do now"
- 60-second Shorts of the upload → send → expire flow

Video ranks in Google too. A demo video embedded on your landing page also
raises time-on-page, which helps the page itself.

### X / Twitter

Build in public. Post the unglamorous parts — the Gumroad product-id bug that
made every licence look invalid, the cancellation date that locked out paying
customers. Developers reward honesty about bugs far more than feature
announcements.

Reply to people complaining about clients. Do not lead with your link.

### One-time launches — save these

Each of these is a single shot. Do not spend them before the domain is live
and one real payment has gone through.

- [ ] **Product Hunt** — launch Tuesday–Thursday, 12:01am PT
- [ ] **Hacker News** — `Show HN: DemoVault – send clients demos they can't keep`
- [ ] **Indie Hackers** — your build story, with real numbers
- [ ] **r/SideProject**

---

## When — the eight-week sequence

Order matters more than speed. The one-shot launches (Hacker News, Product
Hunt) can only be spent once, so they go **after** the product has survived
contact with real users — not before.

| Week | Do this | Why now |
| --- | --- | --- |
| **0** | Stage 0 only. Domain, one real payment, Search Console. **Post nothing.** | A launch that sends traffic to a `vercel.app` link wastes every backlink it earns |
| **1** | Post to r/SideProject. Start the daily comment habit. Publish article 1. | Low stakes, promotion allowed, real feedback |
| **2** | YouTube video 1. Publish article 2. Fix whatever week 1 exposed. | First contact usually finds something broken |
| **3** | Indie Hackers build story. Article 3. | Friendly audience, and it forces you to write your story properly |
| **4** | **Show HN.** Article 4. | Brutal but high-signal. Be there all day to reply |
| **5** | Breathe. Article 5. Fix what HN found. | Never stack two big launches |
| **6** | **Product Hunt.** | Your best shot — spend it once everything else is tuned |
| **7–8** | Weekly loop only. Reply to everyone. | Momentum comes from follow-through, not more launches |

**Do not launch at all** if: the payment path still hasn't been tested by a
real person, or you can't be at a keyboard that day. A launch you can't
respond to is a launch wasted — the comments are the whole value.

### Best times to post

Rules of thumb, not laws. A good post at a bad time beats the reverse.

| Platform | When | Notes |
| --- | --- | --- |
| Reddit | Tue–Thu, 6–9am ET | US morning. Avoid weekends |
| Hacker News | Tue–Thu, 8–10am ET | Front page is decided in the first hour |
| Product Hunt | Tue–Thu, **12:01am PT** | You get a full 24h day; launching later wastes hours |
| X / Twitter | Weekdays, 9am–12pm ET | Reply to others more than you post |
| YouTube | Thu–Sat | Lands before weekend viewing |

Your audience is largely US/EU freelancers, so these are their working hours,
not yours. Schedule if you need to.

### After you post — the first 3 hours

This is the part people skip, and it decides everything.

- Reply to **every** comment, especially the critical ones
- Never argue. "Fair — that's on the list" beats defending it
- When someone reports a bug, fix it that day and reply again to say so
- Write down the exact words people use for the problem. That is your next
  headline and your next article title.

---

## Stage 4 — Links & authority

Do not buy links. Earn a few, slowly.

- [ ] Answer relevant questions on Stack Overflow / Quora where the problem
      genuinely fits
- [ ] Get listed in free SaaS directories (SaaSHub, AlternativeTo, Uneed)
- [ ] Write one guest post for a freelancing blog
- [ ] Every article you publish → share to the communities above

Ten good links beat a thousand bad ones, and bad ones actively hurt.

---

## The daily loop — 15 minutes

- [ ] Answer **one** question on Reddit or X in your niche. No link.
- [ ] Check Search Console for new impressions — what are people searching?
- [ ] Note one thing a real freelancer said about this problem, in their words.
      That is your next article title and your next headline.

## The weekly loop — 1 hour

- [ ] Publish one article
- [ ] Post once where promotion is allowed
- [ ] Check: visitors, sign-ups, paid conversions
- [ ] Reread your landing page headline. Does it use *their* words yet?

---

## Numbers to watch

Ignore vanity metrics. These four only:

| Metric | Where | Month 3 target |
| --- | --- | --- |
| Search impressions | Search Console | 500+/mo |
| Visitors | Analytics | 300+/mo |
| Sign-ups | your dashboard | 20 |
| Paying | Gumroad | **5** ← this is the one that matters |

**5 paying subscribers** is the real milestone: it covers the Vercel Pro
upgrade you need anyway, and it proves people will pay rather than just
nod along.

---

## Things that will waste your time

- Buying backlinks or "SEO packages"
- Posting the same link across 20 subreddits — bans, not sales
- Rewriting the landing page for the fifth time before anyone has seen it
- Chasing high-volume keywords like "website builder" — you cannot win those
- Adding features nobody asked for instead of talking to people
- Checking rankings daily. Nothing happens for weeks, then it does.

---

## Honest expectations

| Month | What realistically happens |
| --- | --- |
| 1 | Near-zero search traffic. Everything comes from communities. Maybe 1–3 customers. |
| 2 | Articles start getting impressions. Still community-driven. |
| 3 | First real search traffic. Compounding begins. |
| 6 | SEO becomes a genuine channel — if you kept publishing weekly. |

The single biggest predictor is whether you are still publishing in month 3.
Most people stop in week 3, right before it starts working.
