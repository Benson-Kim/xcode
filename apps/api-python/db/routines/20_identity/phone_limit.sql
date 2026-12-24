-- identity.phone_limit() RETURNS integer
-- Purpose: how many phones a person may have registered at once (3); web browsers do not count.
-- Callers: identity.phones_full.
-- Reads: nothing. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_identity_helpers.py.

CREATE OR REPLACE FUNCTION identity.phone_limit()
RETURNS integer
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT 3;
$$;

REVOKE ALL ON FUNCTION identity.phone_limit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.phone_limit() TO xcode_api_executor;
