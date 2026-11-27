# HELPMORE GLOBAL — Verification, Security & Scale Load Testing Guide

Do not consider a deployment production-ready until every security, functional, and scale test below passes against your target Supabase PostgreSQL instance.

---

## 1. Functional & Security Verification Checklist

1. **RLS Isolation Test (Critical)**:
   - Using `VITE_SUPABASE_ANON_KEY` in a browser console or curl request, verify:
     - `GET /rest/v1/applicants` returns `[]` or `401/403` (public `SELECT` is blocked).
     - `PATCH /rest/v1/applicants` is rejected (`401/403`).
     - `POST /rest/v1/applicants` with `status: 'selected'` is rejected by the `applicants_public_insert_only` `WITH CHECK` policy.
2. **Duplicate & Idempotency Test**:
   - Submit a registration with `idempotencyKey = X`. Retry the exact same request with `idempotencyKey = X` -> returns `200 OK` with `idempotentReplay: true` and the identical `application_ref`.
   - Submit a second registration with a new `idempotencyKey` and the same phone or WhatsApp number -> returns `409 Conflict`.
3. **Admin Authorization Test**:
   - Call `GET /api/admin/stats` with no token -> returns `401`.
   - Call `GET /api/admin/stats` with a standard Supabase user not in `public.admin_users` -> returns `403`.
4. **Random Selection Integrity Test**:
   - Attempt to run selection when `< 1,000` eligible pending applicants exist -> transaction aborts cleanly (`409 Conflict`).
   - Run selection on a cycle with `>= 1,000` eligible pending applicants -> updates exactly `1,000` rows, inserts `1` batch row, logs `RANDOM_SELECTION_EXECUTED`.
   - Attempt to run selection again on the same `cycle_code` -> blocked (`409 Conflict`).

---

## 2. Database Query Plan Check (500k–700k Scale)

Run in Supabase SQL Editor after seeding synthetic test rows in staging:

```sql
EXPLAIN ANALYZE
SELECT id, application_ref, full_name, school, state, choice, status, created_at
FROM public.applicants
WHERE status = 'pending'
ORDER BY created_at DESC, id DESC
LIMIT 25 OFFSET 0;
```

Confirm Postgres uses `idx_applicants_status_created_id` (Index Scan) rather than a full sequential scan.

---

## 3. Running the Load Test Script

A built-in load test script is included at `scripts/load-test.mjs` (runs on Node 22 with zero external dependencies).

```bash
# Test against local or staging server (checks /api/health, /api/challenge, and validation paths)
node scripts/load-test.mjs --url http://localhost:3000 --concurrency 25 --requests 200

# Optional: include --live-submit ONLY against a disposable staging database to insert synthetic test records
node scripts/load-test.mjs --url http://localhost:3000 --concurrency 20 --requests 100 --live-submit
```
