-- identity.registered_words(p_kind text, p_name text, p_remembered boolean) RETURNS text[]
-- Purpose: the change-log phrase of a device that just signed in with a code: "Phone registered, {name}" for a phone, "Device trusted" for a remembered web browser, none for a browser trusted for the session only.
-- Callers: api.auth_check_code, api.auth_complete_pin, api.auth_verify_device.
-- Reads: nothing. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_registered_phones.py.

CREATE OR REPLACE FUNCTION identity.registered_words(p_kind text, p_name text, p_remembered boolean)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT CASE
           WHEN p_kind = 'phone' THEN ARRAY[concat_ws(', ', 'Phone registered', p_name)]
           WHEN p_remembered THEN ARRAY['Device trusted']
           ELSE '{}'::text[]
         END;
$$;

REVOKE ALL ON FUNCTION identity.registered_words(text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.registered_words(text, text, boolean) TO xcode_api_executor;
