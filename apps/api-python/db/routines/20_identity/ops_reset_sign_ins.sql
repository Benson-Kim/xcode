-- api.ops_reset_sign_ins(p_operator text, p_request_id text, p_now timestamptz) RETURNS jsonb
-- Purpose: the go-live reset of every sign-in, once per database: each person not removed loses the PIN, both lock counters, a forced reset, every phone, remembered computer, refresh token and unused code, and every access token (security version), so the next sign-in sends a code and asks for a new PIN; logged once per person as "Sign in reset for the new system". People, rights, vehicles, back limits, records and history stay. App review logins are left alone (nobody reads their codes) and counted in kept.
-- Callers: OpsRoutines.reset_sign_ins; CLI reset-sign-ins.
-- Reads: ops.operator_actions, identity.users, identity.review_accounts, and what tenancy.sign_in_snapshot reads. Writes: ops.operator_actions, identity.users, identity.trusted_devices, identity.refresh_tokens, identity.verification_codes, and the change log through identity.log_sign_in.
-- Raises: XC409 sign_ins_already_reset.
-- Tests: tests/db/test_ops_reset_sign_ins.py, tests/api/test_cli.py.

CREATE OR REPLACE FUNCTION api.ops_reset_sign_ins(
  p_operator text,
  p_request_id text,
  p_now timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_before json;
  v_reset integer := 0;
  v_kept integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('reset-sign-ins'));
  PERFORM set_config('xcode.request_id', coalesce(p_request_id, ''), true);
  -- A second run would wipe the PINs people chose since; a refused run leaves a detail.refused.
  IF EXISTS (
    SELECT 1 FROM ops.operator_actions AS a
    WHERE a.action = 'reset-sign-ins' AND NOT a.detail ? 'refused'
  ) THEN
    PERFORM tenancy.refuse('sign_ins_already_reset', 'XC409');
  END IF;

  FOR v_user_id IN
    SELECT u.id
    FROM identity.users AS u
    WHERE u.status <> 'removed'
      AND NOT EXISTS (SELECT 1 FROM identity.review_accounts AS r WHERE r.user_id = u.id)
    ORDER BY u.id
  LOOP
    PERFORM identity.lock_user(v_user_id);
    v_before := tenancy.sign_in_snapshot(v_user_id, p_now);
    PERFORM identity.remove_devices(v_user_id, p_now);
    UPDATE identity.users
    SET pin_hash = NULL,
        pin_reset_required = false,
        failed_attempts = 0,
        untrusted_failed_attempts = 0,
        security_version = security_version + 1,
        updated_at = p_now
    WHERE id = v_user_id;
    PERFORM identity.touch_version(v_user_id);
    PERFORM identity.log_sign_in(
      v_user_id, v_user_id, ARRAY['Sign in reset for the new system'], v_before, p_now
    );
    v_reset := v_reset + 1;
  END LOOP;
  SELECT count(*) INTO v_kept
  FROM identity.users AS u
  JOIN identity.review_accounts AS r ON r.user_id = u.id
  WHERE u.status <> 'removed';

  PERFORM ops.record_operator_action(
    p_operator, 'reset-sign-ins', NULL,
    jsonb_build_object('request_id', p_request_id, 'reset', v_reset, 'kept', v_kept), p_now
  );
  RETURN jsonb_build_object('reset', v_reset, 'kept', v_kept);
END;
$$;
