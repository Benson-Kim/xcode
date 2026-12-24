-- identity.cap_wait(p_user_id uuid, p_now timestamptz) RETURNS integer
-- Purpose: the whole seconds, rounded up, until the hourly and daily caps let the person have another code (five in a rolling hour, ten in a rolling day, across purposes and devices); NULL when they already do. Superseded and voided codes count, withdrawn ones do not; the one-a-minute rule is identity.code_caps alone.
-- Callers: identity.code_caps, api.auth_start, api.auth_pin, api.auth_request_code, api.auth_resend_code, api.auth_check_code.
-- Reads: identity.verification_codes. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_identity_helpers.py.

CREATE OR REPLACE FUNCTION identity.cap_wait(p_user_id uuid, p_now timestamptz)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  WITH counted AS (
    -- A withdrawn code (consumed with expires_at = created_at) counts for nothing.
    SELECT c.created_at
    FROM identity.verification_codes AS c
    WHERE c.user_id = p_user_id
      AND NOT (c.consumed AND c.expires_at <= c.created_at)
      AND c.created_at > p_now - interval '1 day'
  )
  SELECT ceil(extract(epoch FROM greatest(
    (
      SELECT counted.created_at + interval '1 hour'
      FROM counted
      WHERE counted.created_at > p_now - interval '1 hour'
      ORDER BY counted.created_at DESC
      OFFSET 4 LIMIT 1
    ),
    (
      SELECT counted.created_at + interval '1 day'
      FROM counted
      ORDER BY counted.created_at DESC
      OFFSET 9 LIMIT 1
    )
  ) - p_now))::integer;
$$;

REVOKE ALL ON FUNCTION identity.cap_wait(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.cap_wait(uuid, timestamptz) TO xcode_api_executor;
