-- identity.mask_email(p_email text) RETURNS text
-- Purpose: the masked address of verification_required: the first and last characters of the name with ••• between, then everything from the first @; the first only when the name has one or two; ••• alone when there is no @ or it comes first.
-- Callers: api.auth_invite_redeem, api.auth_pin, api.auth_request_code, api.auth_sign_in, api.auth_start, api.sign_in_notice_claim.
-- Reads: nothing. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_identity_helpers.py.

CREATE OR REPLACE FUNCTION identity.mask_email(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT CASE
           WHEN p_email IS NULL OR strpos(p_email, '@') <= 1 THEN '•••'
           ELSE left(p_email, 1) || '•••'
             || CASE WHEN strpos(p_email, '@') > 3 THEN substr(p_email, strpos(p_email, '@') - 1, 1) ELSE '' END
             || substr(p_email, strpos(p_email, '@'))
         END;
$$;

REVOKE ALL ON FUNCTION identity.mask_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.mask_email(text) TO xcode_api_executor;
