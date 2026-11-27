-- =============================================================================
-- HELPMORE GLOBAL — Migration 001: Initial Schema
-- Target: Supabase PostgreSQL 15+
-- Scale Target: 500,000 - 700,000+ student registrations
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Applicants Table
CREATE TABLE IF NOT EXISTS public.applicants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_ref TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  school TEXT NOT NULL,
  matric_no TEXT NULL,
  course TEXT NOT NULL,
  level TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  state TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('Laptop', '₦175,000 Grant')),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'selected', 'disqualified')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Scale, deduplication & audit columns
  idempotency_key UUID NULL UNIQUE,
  phone_normalized TEXT NOT NULL,
  whatsapp_normalized TEXT NOT NULL,
  selection_batch_id UUID NULL,
  selected_at TIMESTAMPTZ NULL,
  disqualification_reason TEXT NULL,

  -- Data integrity constraints
  CONSTRAINT applicants_full_name_len CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  CONSTRAINT applicants_school_len CHECK (char_length(btrim(school)) BETWEEN 2 AND 200),
  CONSTRAINT applicants_course_len CHECK (char_length(btrim(course)) BETWEEN 2 AND 160),
  CONSTRAINT applicants_level_len CHECK (char_length(btrim(level)) BETWEEN 2 AND 40),
  CONSTRAINT applicants_reason_len CHECK (char_length(btrim(reason)) BETWEEN 30 AND 1500),
  CONSTRAINT applicants_phone_norm_fmt CHECK (phone_normalized ~ '^\+234[789][01]\d{8}$'),
  CONSTRAINT applicants_whatsapp_norm_fmt CHECK (whatsapp_normalized ~ '^\+234[789][01]\d{8}$')
);

-- 2. Admin Users Registry (links Supabase Auth users to privileged admin roles)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Selection Batches (tracks every 1,000-recipient selection draw)
CREATE TABLE IF NOT EXISTS public.selection_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_code TEXT NOT NULL DEFAULT 'CYCLE-2026-01',
  batch_name TEXT NOT NULL,
  requested_count INTEGER NOT NULL CHECK (requested_count = 1000),
  selected_count INTEGER NOT NULL CHECK (selected_count = 1000),
  executed_by UUID NOT NULL REFERENCES auth.users(id),
  executed_by_email TEXT NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Protects against repeat selection within the same cycle
  CONSTRAINT selection_batches_cycle_unique UNIQUE (cycle_code)
);

-- Link applicants.selection_batch_id to selection_batches.id
ALTER TABLE public.applicants
  DROP CONSTRAINT IF EXISTS applicants_selection_batch_fk;

ALTER TABLE public.applicants
  ADD CONSTRAINT applicants_selection_batch_fk
  FOREIGN KEY (selection_batch_id) REFERENCES public.selection_batches(id)
  ON DELETE RESTRICT;

-- 4. Admin Audit Logs (immutable audit trail of privileged actions)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
