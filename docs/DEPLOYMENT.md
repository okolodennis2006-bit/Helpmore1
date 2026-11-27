# HELPMORE GLOBAL — Deployment, Database & Security Setup Guide

This guide covers configuring Supabase PostgreSQL, provisioning an authorized Admin account, pushing to GitHub, and deploying the frontend to Netlify alongside the trusted Node/Express backend.

---

## 1. Supabase Project & SQL Migrations

1. Create a new Supabase project at [supabase.com](https://supabase.com).
2. In **Project Settings → API**, note:
   - Project URL (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - `anon` public key (`VITE_SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`) — **never prefix with `VITE_` or put in browser code**.
3. Open the **SQL Editor** in Supabase and run the four migration files in exact numerical order:
   1. `supabase/migrations/001_initial_schema.sql`
   2. `supabase/migrations/002_rls_and_admin.sql`
   3. `supabase/migrations/003_random_selection_rpc.sql`
   4. `supabase/migrations/004_scale_indexes_and_stats.sql`

---

## 2. Provision Your First Authorized Admin

1. In Supabase Dashboard → **Authentication → Users**, click **Add User → Create New User** and create your admin email + strong password.
2. Copy the created user's **UUID** (`id` column in `auth.users`).
3. Run the following SQL in the Supabase SQL Editor (replacing the UUID and email):

```sql
INSERT INTO public.admin_users (user_id, email, role, is_active)
VALUES (
  '00000000-0000-0000-0000-000000000000',
  'admin@yourdomain.org',
  'super_admin',
  TRUE
);
```

4. Only users present in `public.admin_users` with `is_active = TRUE` can pass RLS checks or authenticate against `/api/admin/*`.

---

## 3. Environment Variables

### Frontend (Safe for Browser / Netlify Build Env)
```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
# Optional: Cloudflare Turnstile public site key
VITE_TURNSTILE_SITE_KEY=
```

### Server-Only (Netlify Functions / Node Runtime — NEVER prefix with `VITE_`)
```bash
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret
# Optional: Explicit HMAC secret for stateless verification challenge tokens (recommended for multi-region scale)
CHALLENGE_HMAC_SECRET=
# Optional: Cloudflare Turnstile server secret
TURNSTILE_SECRET_KEY=
# Optional: Comma-separated origins allowed for admin API requests (e.g. your Netlify URL)
ALLOWED_ORIGIN=https://your-site.netlify.app
```

---

## 4. Scaling to 500,000 – 700,000 Registrations

- **Connection Pooling**: Use Supabase's Supavisor/PgBouncer transaction pooler (port `6543`) for high-concurrency `POST /api/register` bursts, and keep `service_role` calls behind the backend.
- **Turnstile CAPTCHA**: Set `VITE_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` for edge bot mitigation before traffic spikes. When Turnstile keys are omitted, `/api/challenge` issues HMAC-signed verification challenges deterministically verified across serverless invocations.
- **Distributed Rate Limiting**: If running standalone `server.ts` replicas behind a load balancer, replace the single-instance in-memory rate limiter with Redis (e.g., Upstash Redis).

---

## 5. GitHub & Netlify Deployment

1. **Push to GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Initial HELPMORE GLOBAL platform"
   git branch -M main
   git remote add origin https://github.com/<your-org>/<your-repo>.git
   git push -u origin main
   ```
2. **Deploy Full-Stack (Frontend + Netlify Functions) on Netlify**:
   - `netlify.toml` automatically routes `/api/health`, `/api/challenge`, `/api/register`, and `/api/admin/*` to the serverless functions in `netlify/functions/`.
   - Connect your GitHub repository in Netlify (Build command `npm run build`, Publish directory `dist`).
   - In **Netlify Site Settings → Environment Variables**, configure:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
     - `SUPABASE_URL`
     - `SUPABASE_SERVICE_ROLE_KEY`
     - Optional: `CHALLENGE_HMAC_SECRET`, `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `VITE_SITE_URL`
   - Trigger **Clear cache and deploy site** so the Netlify Functions pick up all server environment variables.
