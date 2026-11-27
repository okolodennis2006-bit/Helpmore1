-- =============================================================================
-- HELPMORE GLOBAL — Migration 002: Row Level Security (RLS) & Admin Access
-- Principle: Public INSERT only on applicants; SELECT/UPDATE strictly for
-- authenticated, verified admins. Service role stays strictly server-side.
-- =============================================================================

ALTER TABLE public.applicants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.selection_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Force RLS even for table owners where applicable (service_role bypasses RLS by design)
ALTER TABLE public.applicants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users FORCE ROW LEVEL SECURITY;
ALTER TABLE public.selection_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs FORCE ROW LEVEL SECURITY;

-- Helper: Verify that the current authenticated JWT belongs to an active admin
CREATE OR REPLACE FUNCTION public.is_authorized_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.user_id = auth.uid()
      AND au.is_active = TRUE
      AND au.role IN ('admin', 'super_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.is_authorized_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_admin() TO authenticated;

-- -----------------------------------------------------------------------------
-- APPLICANTS POLICIES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "applicants_public_insert_only" ON public.applicants;
DROP POLICY IF EXISTS "applicants_admin_select_only" ON public.applicants;
DROP POLICY IF EXISTS "applicants_admin_update_only" ON public.applicants;

-- Public INSERT only: applicants may submit a new pending record, never pre-selected
CREATE POLICY "applicants_public_insert_only"
  ON public.applicants
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND selection_batch_id IS NULL
    AND selected_at IS NULL
    AND disqualification_reason IS NULL
  );

-- Admin SELECT only: public users cannot read other applicants' PII
CREATE POLICY "applicants_admin_select_only"
  ON public.applicants
  FOR SELECT
  TO authenticated
  USING (public.is_authorized_admin());

-- Admin UPDATE only: admins can update applicant status (e.g., disqualify/review)
CREATE POLICY "applicants_admin_update_only"
  ON public.applicants
  FOR UPDATE
  TO authenticated
  USING (public.is_authorized_admin())
  WITH CHECK (public.is_authorized_admin());

-- -----------------------------------------------------------------------------
-- ADMIN USERS POLICIES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "admin_users_self_or_admin_read" ON public.admin_users;

CREATE POLICY "admin_users_self_or_admin_read"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_authorized_admin());

-- -----------------------------------------------------------------------------
-- SELECTION BATCHES POLICIES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "selection_batches_admin_read" ON public.selection_batches;

CREATE POLICY "selection_batches_admin_read"
  ON public.selection_batches
  FOR SELECT
  TO authenticated
  USING (public.is_authorized_admin());

-- -----------------------------------------------------------------------------
-- ADMIN AUDIT LOGS POLICIES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "admin_audit_logs_admin_read" ON public.admin_audit_logs;
DROP POLICY IF EXISTS "admin_audit_logs_admin_insert" ON public.admin_audit_logs;

CREATE POLICY "admin_audit_logs_admin_read"
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_authorized_admin());

CREATE POLICY "admin_audit_logs_admin_insert"
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_authorized_admin() AND actor_id = auth.uid());
