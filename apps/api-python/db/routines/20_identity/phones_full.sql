-- identity.phones_full(p_user_id uuid, p_device_id text, p_now timestamptz) RETURNS boolean
-- Purpose: whether the person already has as many other live phones registered as identity.phone_limit() allows, so this phone cannot be added; the caller holds the user row, so two phones cannot both take the last place.
-- Callers: api.auth_check_code, api.auth_verify_device.
-- Reads: identity.trusted_devices. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_identity_helpers.py, tests/db/test_registered_phones.py.

CREATE OR REPLACE FUNCTION identity.phones_full(p_user_id uuid, p_device_id text, p_now timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT count(*) >= identity.phone_limit()
  FROM identity.trusted_devices AS d
  WHERE d.user_id = p_user_id
    AND d.device_id <> p_device_id
    AND d.kind = 'phone'
    AND identity.device_live(d, p_now);
$$;

REVOKE ALL ON FUNCTION identity.phones_full(uuid, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.phones_full(uuid, text, timestamptz) TO xcode_api_executor;
