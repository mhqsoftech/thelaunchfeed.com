<div align="center">

<a href="https://thelaunchfeed.com">
  <img src=".github/assets/banner.png" alt="The Launch Feed — the leaderboard for new software & AI" width="100%" />
</a>

<h3>Ship. Vote. Rise.</h3>

<p>
  The daily launchpad where makers ship software and AI products,<br />
  the community votes, and the best launches rise through the leaderboards.
</p>

<p>
  <a href="https://thelaunchfeed.com"><img alt="Live site" src="https://img.shields.io/badge/live-thelaunchfeed.com-FF4F00?style=flat-square" /></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-111111?style=flat-square&logo=nextdotjs" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Prisma 7" src="https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma" />
  <img alt="Postgres on Neon" src="https://img.shields.io/badge/Postgres-Neon-00E599?style=flat-square&logo=postgresql&logoColor=white" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" />
</p>

<p>
  <a href="https://thelaunchfeed.com">Website</a> ·
  <a href="https://thelaunchfeed.com/submit">Launch a product</a> ·
  <a href="https://thelaunchfeed.com/leaderboard/weekly">Leaderboards</a> ·
  <a href="https://thelaunchfeed.com/founders">Founders</a> ·
  <a href="https://x.com/thelaunchfeed">X / Twitter</a>
</p>

</div>

---

## Contents

- [What it is](#what-it-is)
- [Features](#features)
- [How a launch works](#how-a-launch-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [SEO & GEO](#seo--geo)
- [Deployment](#deployment)

## What it is

**The Launch Feed** is a product-launch platform for indie makers. Every day at **6:00 AM IST (00:30 UTC)** a new batch of software, SaaS and AI products goes live. The community upvotes, comments and saves, and products climb the **weekly, monthly, yearly and all-time** leaderboards. Winners earn embeddable badges, and every listing links back to the maker's site.

## Features

| | |
|---|---|
| 🚀 **Launch queue** | Submit a product, pick a slot, and it publishes automatically at the next daily batch. Drafts, edits and resubmission after rejection are built in. |
| 🆓 **Free or paid launches** | Free launches need the Launch Feed badge on your site plus upvotes on 3 new launches. $5 / $10 launches skip that and add a 30-day Featured / Spotlight placement. |
| 🏆 **Leaderboards & awards** | Weekly, monthly, yearly and all-time boards, with award badges for top finishers. |
| 🏅 **Embeddable badges** | SVG "Featured on" and award badges with a smart link that resolves to the product page once it is live. |
| 👤 **Founder profiles** | Public maker pages with products, upvotes and social links, plus a private dashboard for drafts, placements and settings. |
| 💸 **Verified revenue** | Optional MRR verification through Stripe, Paddle, Lemon Squeezy, Polar, Gumroad or RevenueCat. Provider keys are encrypted at rest. |
| ✨ **AI autofill** | Paste a website or GitHub URL and the submit form drafts the listing (tagline, features, pricing, FAQ…). |
| 📣 **Social broadcast** | New launches are posted automatically to X, Telegram, WhatsApp and Bluesky. |
| 🔎 **Search indexing** | New and updated pages are pushed to the Google Indexing API and IndexNow. |
| 🧭 **Directory outreach** | Crawls other launch directories for founder leads and sends launch invitations. |
| 🛠️ **Admin dashboard** | Review queue with full submission preview, users, moderation, featured slots, categories, revenue, emails and job automation. |

## How a launch works

```mermaid
flowchart LR
    A[Maker submits<br/>or saves a draft] --> B{Launch tier}
    B -- Free --> C[Badge on site<br/>+ 3 new upvotes]
    B -- $5 / $10 --> D[Checkout via<br/>Dodo Payments]
    C --> E[Scheduled in the<br/>launch queue]
    D --> E
    E -->|6:00 AM IST batch| F[Live product page]
    F --> G[Votes, comments<br/>& leaderboards]
    F --> H[Social broadcast<br/>+ search indexing]
    G --> I[Awards &<br/>embeddable badges]
```

## Architecture

```mermaid
flowchart TB
    subgraph Edge["Cloudflare Workers"]
        APP["Next.js 16 App Router<br/>Server Components · Server Actions · Route Handlers"]
    end
    APP --> DB[("Postgres (Neon)<br/>via Prisma 7")]
    APP --> S3[("S3-compatible storage<br/>logos & screenshots")]
    APP --> AUTH["Better Auth<br/>Password · email code · Google · GitHub"]
    APP --> PAY["Dodo Payments"]
    APP --> MAIL["Resend email"]
    JOBS["lib/jobs — Postgres job queue<br/>publish · leaderboard · broadcast · indexing · audits"] --> DB
    CF["Cloudflare Worker heartbeat"] -->|"/api/cron"| JOBS
    GHA["GitHub Actions (backup)"] -->|"/api/cron"| JOBS
    APP -. "traffic heartbeat" .-> JOBS
```

Background work runs on a **self-hosted Postgres job queue** (`lib/jobs`) rather than a third-party service. A Cloudflare Worker (`workers/scheduler-heartbeat`) pings `/api/cron` every minute, with GitHub Actions and visitor traffic as fallbacks.

## Tech stack

| Layer | Tools |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack), React 19, TypeScript |
| Styling | Tailwind CSS 4, Geist Sans / Mono, Doto |
| Data | PostgreSQL on [Neon](https://neon.tech), [Prisma 7](https://www.prisma.io) |
| Auth | [Better Auth](https://www.better-auth.com) with Prisma and Neon Postgres (password, email code, Google and GitHub) |
| Payments | [Dodo Payments](https://dodopayments.com) |
| Email | [Resend](https://resend.com) |
| Images | S3-compatible object storage, AVIF uploads, `next/og` + sharp for social cards |
| AI | OpenAI (listing autofill) |
| Hosting | Cloudflare Workers ([vinext](https://github.com/cloudflare/vinext)) |

## Getting started

### Prerequisites

- Node.js 20.9+
- A PostgreSQL database (a free [Neon](https://neon.tech) project works)

### Setup

```bash
git clone https://github.com/mhqsoftech/thelaunchfeed.com.git
cd thelaunchfeed.com
npm install
cp .env.example .env.local
```

Fill in `.env.local`. Every variable is documented in [`.env.example`](.env.example); the essentials are:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `NEXT_PUBLIC_APP_URL` | Public site URL, e.g. `http://localhost:3000` |
| `APP_SECRET` | Session signing secret (`openssl rand -hex 32`) |
| `TOKEN_ENCRYPTION_KEY` | Encrypts stored revenue-provider keys (`openssl rand -base64 32`) |
| `ADMIN_EMAIL` | Grants admin access alongside users with the database role `ADMIN` |

Payments, email, storage, AI, social and indexing keys are optional for local development; their features stay off until configured.

Create the schema and (optionally) load demo data:

```bash
npm run db:push    # apply prisma/schema.prisma to the database
npm run db:seed    # optional demo products, makers and categories
npm run dev        # http://localhost:3000
```

> [!NOTE]
> The schema is applied with `db:push`, not `prisma migrate`. Run it again after changing `prisma/schema.prisma`.

> [!TIP]
> Scheduled jobs (publishing due launches, leaderboards, badge audits…) don't run during `npm run dev` unless you set `JOBS_INPROCESS=true`.

## Account access and moderation

The [sign-in page](app/handler/sign-in/page.tsx) uses the [Better Auth client](lib/auth-client.ts) for passwords, email codes, Google and GitHub. Sessions use the app's Prisma tables in Neon Postgres. Keep the same `APP_SECRET`, cookie prefix and database when deploying to preserve existing sessions. The server accepts current and earlier first-party cookie names. The former Neon Auth tables remain untouched and no migration is required for this change.

In **Admin → Users**, find a user by email or handle, choose **Ban**, optionally add a private reason and confirm. **Account access → Banned** lists affected users. Choose **Unban** to restore sign-in. Admin accounts and the configured admin email are protected.

Bans revoke sessions and prevent authenticated actions. Existing public content and profile visibility are preserved. Each access change uses the existing `AppSetting` table under `moderation.access.<userId>`. After an unban, the updated timestamp prevents previously issued sessions from being restored. The user must sign in again.

Comments and replies still appear on product pages. They no longer trigger founder emails. Workers running this version skip previously queued comment notifications.

## Manual directory orders

Customers can order from `/pricing#directories` without launching, or add a separate batch in `/submit` and review a copy of their launch details. Each checkout covers one batch of 50 submissions for $49 within five business days or 110 for $99 within ten. Weekdays count from the next UTC day after payment confirmation. The deadlines cover submissions.

The listing form uses the same server-side `OPENAI_API_KEY` and crawler as the launch form. Customers can paste a public website or GitHub repository and choose **Autofill details**. Review the suggested text and links before ordering. Upload images separately. Private instructions and authorization stay manual.

### Test checkout

- Set `NEXT_PUBLIC_APP_URL` to the running site. Directory payments follow `DODO_PAYMENTS_ENV`. To test them while launch payments are live, set `DODO_DIRECTORY_ENV=test_mode` and `DODO_DIRECTORY_API_KEY` to a test key for THE LAUNCH FEED. The MCP connection has separate credentials.
- The test products are `pdt_0NuUlKdLygRYFGVVGeReg` for 50 and `pdt_0NuUlKegLW294eSGqYAwe` for 110. Both are one-time USD products. See [payment.ts](lib/directory-orders/payment.ts).
- Register the public HTTPS endpoint `/api/webhooks/dodo` for `payment.succeeded` and `refund.succeeded`. Set `DODO_DIRECTORY_WEBHOOK_SECRET` only if directory payments use a different signing secret from launch payments. The browser return can also confirm a test payment on localhost with the test API key alone.
- If the payment modes match, missing directory credentials fall back to `DODO_PAYMENTS_API_KEY` and `DODO_PAYMENTS_WEBHOOK_SECRET`. Without a matching key customers can preview the form from pricing and checkout stays disabled.
- To go live alongside launch payments, set only `DODO_DIRECTORY_PRODUCT_ID_50` and `DODO_DIRECTORY_PRODUCT_ID_110` to the live products. Their final charge, including any tax, must be exactly $49 and $99 USD, or the order is not confirmed. Use separate test and production databases to keep simulated orders out of fulfillment.
- Run `node --env-file=.env.local --import tsx --test tests/directory-*.test.ts` with the local database running. Tests simulate external services and restrict database writes to localhost.

### Fulfillment

Admins can start either package at $0 from `admin.thelaunchfeed.com/#orders` or the normal order form. Use **Review directories** in an order or **Browse directories** from the queue to inspect the [directory catalog](lib/directory-orders/catalog.json). The [review log](docs/directory-review.md) covers 566 candidates, with [additional screening notes](docs/directory-followup.md). Only 155 have sufficient public evidence to consider for a suitable product. **Keep checkout in test mode until there are enough eligible destinations for each batch.**

Only ready sites can receive new assignments. The initial ready group has public evidence of free representative access and no mandatory link. Check the live form each time. “Check form” is a shortlist for further verification. “Needs review” includes hidden conditions and inaccessible forms. “Excluded” covers conflicts and poor audience fit. Admins can verify new sites, approve candidates and suspend ready entries. Use a public rules page, a representative submission route and real sample listings. Reviews are stored under `directory.review.*` in `AppSetting` and expire in 60 days. Verify capacity for each audience before switching on live sales. A single directory rarely fits every product.

**Work on** opens an unfinished slot. Compare the customer's exclusions and instructions with the proposed directory, then open its form. Copy individual public fields, submit manually, paste the redacted confirmation screenshot into the update form, review it and choose **Save and next**. The customer account email and private instructions stay out of the copy buttons.

Assign each slot to a distinct domain. Attach a redacted PNG, JPEG or WebP of up to 4 MB to record a submission. Proof is stored privately in PostgreSQL and served only to the order owner and admins. Customers see updates at `/directory-orders` every five seconds while the page is visible. Changes to published or declined status preserve the original submission and proof.

### Delivery reports and optional CMS invitations

Automatic and manual completion emails for 110 submissions include a CSV with a row per distinct domain, the first recorded submission proof, outcome at queue time and the public listing URL when available. The order page also offers a current report. Proof links need the order owner's or an admin's session. Configure `NEXT_PUBLIC_APP_URL` for the intended site. A missing proof blocks the report and email. The 50-submission email stays unchanged.

In **Admin → Directory orders → CMS invite email**, enter the mailbox for footer-only invitations. The saved address in AppSetting overrides the optional `DIRECTORY_CMS_INVITE_EMAIL` environment default. Disable overrides both sources. Use environment setting clears the override. No migration is needed. Customers invite the team through their CMS after opting in and paying. The site never sends invitations or edits sites automatically. Confirm the exact badge with the customer, require a footer-only role and revoke access after the change. A badge is always optional and never counts toward eligibility. The library target is 150 eligible destinations, separate from package sizes.

### Directory Assistant for admins

1. In **Admin → Directory orders**, choose **Download extension**. Load [the extension folder](extensions/directory-assistant) with **Developer mode → Load unpacked** in Chrome 116 or newer. If using the ZIP, extract it first. Pin the extension. Open the popup on `admin.thelaunchfeed.com/#orders` to restore detection after installation or in-site navigation. Supported origins are admin.thelaunchfeed.com, thelaunchfeed.com, www.thelaunchfeed.com over HTTPS and localhost on port 3000 over HTTP.
2. Open the order and pick a reviewed site. Check the customer's instructions and choose **Check existing listings** for a site-specific Google search. Search results may be incomplete. The dashboard also checks prior submissions and work in progress for this product URL across orders, keeping test purchases separate.
3. Optionally choose **Write 3 descriptions** to request drafts from OpenAI using public product details. Check factual accuracy and edit the selected draft. Choose **Connect extension** for this task, click **Open form** and choose **Fill empty fields** in the popup. The server rechecks the admin role and task. Verify the fields and submit manually. Images, account credentials, agreement checkboxes and CAPTCHA stay manual.
4. Optional automatic capture watches for a visible confirmation on the same site for five minutes. Use **Stop automatic capture** to cancel. Otherwise choose **Capture visible proof now** or paste a screenshot. Review the preview and replace it with a redacted image if necessary before saving. No screenshot is saved to the order until the admin confirms the update.
5. Use a tagged referral URL only where permitted. For a published task, enter cumulative sessions reported by the customer. Directory results show published listings divided by all published and declined decisions. Missing reports stay distinct from zero sessions. Dodo test orders are excluded.

The [Listed Startups API](https://listedstartups.com/docs/agents) integration requires directory approval in the catalog first. It starts disabled pending review. Check the proposed public payload and duplicates before confirming publication. Dodo test purchases can only preview. A complimentary admin order can post a real listing. An uncertain POST response leaves a reservation in `AppSetting` under `directory.publish.*` to prevent a second publication. Check the destination before resolving it. Save evidence manually after a successful post.

Run `node --import tsx --test tests/*.test.ts tests/*.test.mjs` for project tests including simulated browser actions. Database tests skip without the local database configuration.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Generate the Prisma client and build for production |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Sync `prisma/schema.prisma` to the database |
| `npm run db:seed` | Load demo data |
| `npm run db:studio` | Open Prisma Studio |

## Project structure

```text
app/                    Routes (App Router)
├── page.tsx            Home feed
├── product/[slug]/     Product pages + generated social card
├── founder/[slug]/     Founder profiles + generated social card
├── leaderboard/        Weekly / monthly / yearly / all-time boards
├── submit/             Launch form (AI autofill, free-launch gate, checkout)
├── profile/            Maker dashboard
├── admin/              Admin dashboard
├── api/                Route handlers (cron, checkout, webhooks, badges…)
├── actions/            Server actions
├── sitemap.ts, robots.ts, llms.txt/, llms-full.txt/, feed.xml/
components/             Shared UI (home, submit, profile, ui)
lib/
├── jobs/               Postgres job queue and scheduled handlers
├── publish.ts          Turns a scheduled submission into a live product
├── free-launch.ts      Badge + upvote requirements for free launches
├── revenue/            Revenue-provider integrations
├── indexing/           Google Indexing API & IndexNow
├── og/                 Shared social-card renderer
├── seo/                JSON-LD helpers
└── email/              Email templates
prisma/                 Schema and seed
workers/                Cloudflare Worker for the scheduler heartbeat
```

## SEO & GEO

Every public page is built to be understood by search engines **and** AI answer engines:

- **Metadata** — unique titles, descriptions and canonical URLs; private routes (`/admin`, `/profile`, `/login`) are `noindex`.
- **Social cards** — every public page gets a generated 1200×630 PNG (`opengraph-image`). Product and founder cards show the logo or avatar, tagline and upvotes; AVIF / WebP uploads are converted to PNG so every network renders them.
- **Structured data** — JSON-LD `@graph` per page: `Organization` and `WebSite` site-wide, plus `ItemPage` + `SoftwareApplication` (features, pricing offers, version, upvotes, FAQ) for products, `ProfilePage` + `Person` for founders, `CollectionPage` + `ItemList` for leaderboards, and `BreadcrumbList` everywhere. Entities share stable `@id`s so products, founders and pages link together.
- **For AI crawlers** — [`/llms.txt`](https://thelaunchfeed.com/llms.txt) and [`/llms-full.txt`](https://thelaunchfeed.com/llms-full.txt), an RSS feed at [`/feed.xml`](https://thelaunchfeed.com/feed.xml), and a dynamic [`/sitemap.xml`](https://thelaunchfeed.com/sitemap.xml).

## Deployment

The site runs on **Cloudflare Workers**, configured in [`cloudflare.config.ts`](cloudflare.config.ts).

1. Add the variables from `.env.example` to the Worker. Those listed under `secrets` in `cloudflare.config.ts` are required; the `NEXT_PUBLIC_*` ones are read when building.
2. Use Neon's **pooled** address (its host contains `-pooler`) for `DATABASE_URL`: every request opens its own connections.
3. Run `npm run db:push` against the production database after schema changes.
4. Deploy with `npm run deploy:vinext`. The Worker runs the scheduler itself every minute (`/api/cron` with `CRON_SECRET`).

The dashboards have their own addresses: `admin.thelaunchfeed.com/#overview` and `user.thelaunchfeed.com/@name`. The same Worker serves them (`lib/dashboard-urls.ts`, `proxy.ts`); each subdomain needs a proxied DNS record. `/admin` and `/profile` redirect there, and on localhost they stay as they are. To try the subdomains locally, set `NEXT_PUBLIC_APP_URL=http://tlf.localhost:3001` and run `npm run dev:vinext`.

Every push to `main` builds and publishes the site (Cloudflare Workers Builds). The `NEXT_PUBLIC_*` values those builds use are under Settings → Builds of the `thelaunchfeed` Worker.

---

<div align="center">
  <sub>Built for makers who ship. · <a href="https://thelaunchfeed.com">thelaunchfeed.com</a></sub>
</div>
