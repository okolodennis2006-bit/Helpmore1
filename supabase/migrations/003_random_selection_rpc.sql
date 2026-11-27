-- =============================================================================
-- HELPMORE GLOBAL — Migration 003: Transactional Random Selection RPC
-- Guarantees:
--   1. Advisory transaction lock prevents concurrent/double draw execution.
--   2. Cycle uniqueness prevents repeat selection in the same cycle.
--   3. Validates eligibility criteria on every candidate before selection.
--   4. Selects exactly 1,000 eligible pending applicants atomically.
--   5. Writes immutable batch + audit records inside the same transaction.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.select_random_applicants(
  p_cycle_code TEXT DEFAULT 'CYCLE-2026-01',
  p_batch_name TEXT DEFAULT 'Primary Cohort Selection (1,000 Recipients)',
  p_actor_id UUID DEFAULT NULL,
  p_actor_email TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_count CONSTANT INTEGER := 1000;
  v_actor_id UUID;
  v_actor_email TEXT;
  v_eligible_count BIGINT;
  v_batch_id UUID;
  v_selected_count INTEGER;
  v_laptop_count INTEGER;
  v_grant_count INTEGER;
BEGIN
  -- 1. Acquire exclusive transaction-level advisory lock
  PERFORM pg_advisory_xact_lock(94827103);

  -- 2. Resolve and verify admin actor (supports direct authenticated RPC or trusted server call)
  v_actor_id := COALESCE(p_actor_id, auth.uid());
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Missing admin actor identifier.';
  END IF;

  SELECT au.email INTO v_actor_email
  FROM public.admin_users au
  WHERE au.user_id = v_actor_id
    AND au.is_active = TRUE
    AND au.role IN ('admin', 'super_admin');

  IF v_actor_email IS NULL THEN
    RAISE EXCEPTION 'Forbidden: Actor is not an active authorized admin.';
  END IF;

  v_actor_email := COALESCE(NULLIF(btrim(p_actor_email), ''), v_actor_email);

  -- 3. Guard against repeat selection for the same cycle
  IF EXISTS (
    SELECT 1 FROM public.selection_batches sb WHERE sb.cycle_code = p_cycle_code
  ) THEN
    RAISE EXCEPTION 'Selection already completed for cycle %. Repeat selection is blocked.', p_cycle_code;
  END IF;

  -- 4. Count strictly eligible pending applicants
  SELECT COUNT(*) INTO v_eligible_count
  FROM public.applicants a
  WHERE a.status = 'pending'
    AND a.selection_batch_id IS NULL
    AND a.selected_at IS NULL
    AND char_length(btrim(a.full_name)) >= 2
    AND char_length(btrim(a.school)) >= 2
    AND char_length(btrim(a.course)) >= 2
    AND char_length(btrim(a.level)) >= 2
    AND a.phone_normalized ~ '^\+234[789][01]\d{8}$'
    AND a.whatsapp_normalized ~ '^\+234[789][01]\d{8}$'
    AND char_length(btrim(a.state)) >= 2
    AND a.choice IN ('Laptop', '₦175,000 Grant')
    AND char_length(btrim(a.reason)) >= 30;

  IF v_eligible_count < v_target_count THEN
    RAISE EXCEPTION 'Insufficient eligible pending applicants: % available, % required for selection.', v_eligible_count, v_target_count;
  END IF;

  -- 5. Create batch header record first (generates batch UUID)
  INSERT INTO public.selection_batches (
    cycle_code,
    batch_name,
    requested_count,
    selected_count,
    executed_by,
    executed_by_email,
    notes
  ) VALUES (
    p_cycle_code,
    COALESCE(NULLIF(btrim(p_batch_name), ''), 'Primary Cohort Selection (1,000 Recipients)'),
    v_target_count,
    v_target_count,
    v_actor_id,
    v_actor_email,
    NULLIF(btrim(p_notes), '')
  )
  RETURNING id INTO v_batch_id;

  -- 6. Atomically lock and select exactly 1,000 eligible pending applicants uniformly at random
  WITH candidate_pool AS (
    SELECT a.id
    FROM public.applicants a
    WHERE a.status = 'pending'
      AND a.selection_batch_id IS NULL
      AND a.selected_at IS NULL
      AND char_length(btrim(a.full_name)) >= 2
      AND char_length(btrim(a.school)) >= 2
      AND char_length(btrim(a.course)) >= 2
      AND char_length(btrim(a.level)) >= 2
      AND a.phone_normalized ~ '^\+234[789][01]\d{8}$'
      AND a.whatsapp_normalized ~ '^\+234[789][01]\d{8}$'
      AND char_length(btrim(a.state)) >= 2
      AND a.choice IN ('Laptop', '₦175,000 Grant')
      AND char_length(btrim(a.reason)) >= 30
    ORDER BY random()
    LIMIT v_target_count
    FOR UPDATE SKIP LOCKED
  ),
  updated_rows AS (
    UPDATE public.applicants a
    SET
      status = 'selected',
      selection_batch_id = v_batch_id,
      selected_at = NOW()
    FROM candidate_pool cp
    WHERE a.id = cp.id
      AND a.status = 'pending'
      AND a.selection_batch_id IS NULL
    RETURNING a.id, a.choice
  )
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE choice = 'Laptop'),
    COUNT(*) FILTER (WHERE choice = '₦175,000 Grant')
  INTO v_selected_count, v_laptop_count, v_grant_count
  FROM updated_rows;

  -- 7. Strict invariant check: abort entire transaction if count != 1000
  IF v_selected_count <> v_target_count THEN
    RAISE EXCEPTION 'Selection transaction aborted: expected % rows, updated % rows.', v_target_count, v_selected_count;
  END IF;

  -- 8. Record immutable audit entry
  INSERT INTO public.admin_audit_logs (
    actor_id,
    actor_email,
    action,
    metadata
  ) VALUES (
    v_actor_id,
    v_actor_email,
    'RANDOM_SELECTION_EXECUTED',
    jsonb_build_object(
      'batch_id', v_batch_id,
      'cycle_code', p_cycle_code,
      'eligible_pool_size', v_eligible_count,
      'selected_count', v_selected_count,
      'laptop_selected', v_laptop_count,
      'grant_selected', v_grant_count
    )
  );

  RETURN jsonb_build_object(
    'batch_id', v_batch_id,
    'cycle_code', p_cycle_code,
    'eligible_pool_size', v_eligible_count,
    'selected_count', v_selected_count,
    'laptop_selected', v_laptop_count,
    'grant_selected', v_grant_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.select_random_applicants(TEXT, TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.select_random_applicants(TEXT, TEXT, UUID, TEXT, TEXT) TO service_role;
