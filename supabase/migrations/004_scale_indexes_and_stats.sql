-- =============================================================================
-- HELPMORE GLOBAL — Migration 004: Scale Indexes (500k - 700k+) & Fast Stats
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Deduplication unique indexes (prevent duplicate registrations per phone/WhatsApp)
CREATE UNIQUE INDEX IF NOT EXISTS idx_applicants_phone_norm_unique
  ON public.applicants (phone_normalized);

CREATE UNIQUE INDEX IF NOT EXISTS idx_applicants_whatsapp_norm_unique
  ON public.applicants (whatsapp_normalized);

-- Keyset / cursor pagination & status filtering index
CREATE INDEX IF NOT EXISTS idx_applicants_status_created_id
  ON public.applicants (status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_applicants_created_id
  ON public.applicants (created_at DESC, id DESC);

-- Category & state breakdown indexes
CREATE INDEX IF NOT EXISTS idx_applicants_choice_status
  ON public.applicants (choice, status);

CREATE INDEX IF NOT EXISTS idx_applicants_state_status
  ON public.applicants (state, status);

-- Partial index specifically for eligible pending draw pool
CREATE INDEX IF NOT EXISTS idx_applicants_pending_pool
  ON public.applicants (id)
  WHERE status = 'pending' AND selection_batch_id IS NULL;

-- Trigram indexes for fast ILIKE / search across 500k - 700k rows
CREATE INDEX IF NOT EXISTS idx_applicants_full_name_trgm
  ON public.applicants USING gin (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_applicants_school_trgm
  ON public.applicants USING gin (school gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_applicants_ref_trgm
  ON public.applicants USING gin (application_ref gin_trgm_ops);

-- Fast aggregated stats RPC for Admin Dashboard
CREATE OR REPLACE FUNCTION public.get_applicant_stats()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total', COUNT(*),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'selected', COUNT(*) FILTER (WHERE status = 'selected'),
    'disqualified', COUNT(*) FILTER (WHERE status = 'disqualified'),
    'laptop_total', COUNT(*) FILTER (WHERE choice = 'Laptop'),
    'grant_total', COUNT(*) FILTER (WHERE choice = '₦175,000 Grant'),
    'laptop_selected', COUNT(*) FILTER (WHERE choice = 'Laptop' AND status = 'selected'),
    'grant_selected', COUNT(*) FILTER (WHERE choice = '₦175,000 Grant' AND status = 'selected')
  )
  FROM public.applicants;
$$;

REVOKE ALL ON FUNCTION public.get_applicant_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_applicant_stats() TO authenticated, service_role;
