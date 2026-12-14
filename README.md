### Jewellery Shopping

Next.js storefront and admin dashboard with Neon PostgreSQL (Prisma), Kinde Auth, Stripe Checkout, UploadThing, and optional Upstash Redis cart storage.

## Neon + Vercel Reliability (Permanent Fix)

Neon Free Tier automatically scales compute to zero after 5 minutes of inactivity and provides 100 CU-hours/month. This project is configured to handle Neon scale-to-zero cleanly without burning your monthly CU-hour quota:

- **Automatic Neon wake-up retries + pooled timeouts (`app/lib/db.ts`):**
  - Automatically sets `connect_timeout=15`, `pool_timeout=15`, and `pgbouncer=true` (when using a Neon `-pooler` URL) so Prisma does not fail during a Neon cold start.
  - Caches `PrismaClient` on `globalThis` in all environments and retries transient wake-up/connection errors (`P1001`, `P1002`, `P1008`, `P1017`, `P2024`, socket resets) automatically with backoff.
- **Cached storefront catalog (`FeaturedProducts`, `Hero`, `products/[name]`, `product/[id]`):**
  - Public catalog queries are cached for 5 minutes with `unstable_cache` and immediately revalidated via `revalidateTag` when products or banners are edited in the dashboard. Visitors browsing the store do not wake Neon on every page hit, preserving your 100 CU-hours/month quota.
- **Fault-tolerant Cart & Redis fallback (`app/lib/cart.ts`, `app/lib/redis.ts`):**
  - If Upstash Redis is unconfigured, paused, or archived, the storefront does not crash—cart operations seamlessly fall back to HTTP-only cookies.
- **Daily Heartbeat (`GET /api/health` + `vercel.json`):**
  - Runs once per day (`0 6 * * *`) to verify Neon and keep Upstash Redis active without keeping Neon awake 24/7.
  - **Important:** Do **not** configure a 5-minute external pinger against `/api/health` on Neon Free Tier—keeping Neon awake 24/7 consumes ~180+ CU-hours/month, which exceeds the 100 CU-hours/month free limit and causes Neon to suspend your database until the next billing cycle.
  - **Vercel Env Tip:** Set `DATABASE_URL` in Vercel to Neon's **Pooled connection** string (`...-pooler...neon.tech`).

## Local Development

1. Copy `.env.example` to `.env` and fill in your credentials.
2. Install dependencies and push the Prisma schema:
   ```bash
   npm install
   npx prisma db push
   npm run dev
   ```
