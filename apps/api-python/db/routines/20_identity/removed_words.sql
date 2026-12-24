-- identity.removed_words(p_user_id uuid, p_now timestamptz, p_row_id uuid DEFAULT NULL) RETURNS text[]
-- Purpose: the change-log phrases of removing the person's live devices (all, or the one row named), asked before the removal: "Phone removed, {name}" for each phone, oldest first, then "Trusted device removed" once when a remembered web browser goes; none when nothing listed goes.
-- Callers: api.auth_device_remove, api.auth_revoke_device, api.people_device_remove, api.people_sign_out.
-- Reads: identity.trusted_devices. Writes: nothing.
-- Raises: none.
-- Tests: tests/db/test_registered_phones.py.

CREATE OR REPLACE FUNCTION identity.removed_words(
  p_user_id uuid,
  p_now timestamptz,
  p_row_id uuid DEFAULT NULL
)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(
           array_agg(concat_ws(', ', 'Phone removed', d.name) ORDER BY d.trusted_at, d.id)
             FILTER (WHERE d.kind = 'phone'),
           '{}'
         )
         || CASE
              WHEN bool_or(d.kind = 'web' AND d.remembered) THEN ARRAY['Trusted device removed']
              ELSE '{}'::text[]
            END
  FROM identity.trusted_devices AS d
  WHERE d.user_id = p_user_id
    AND (p_row_id IS NULL OR d.id = p_row_id)
    AND identity.device_live(d, p_now);
$$;

REVOKE ALL ON FUNCTION identity.removed_words(uuid, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity.removed_words(uuid, timestamptz, uuid) TO xcode_api_executor;
