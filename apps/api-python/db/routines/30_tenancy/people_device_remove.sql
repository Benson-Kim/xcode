-- api.people_device_remove(p_actor_id uuid, p_organization_id uuid, p_request_id text, p_user_id uuid, p_device_row_id uuid, p_now timestamptz) RETURNS api.write_result
-- Purpose: "Remove" on one of a visible person's registered phones (rights people.edit or people.sign_in) or trusted browsers (people.sign_in): at once, that device row, its refresh tokens and its unused codes go (its access tokens fail session resolution), the others stay; logged in the signIn section as "Phone removed, {name}, {First Last}" or "Trusted device removed, {First Last}".
-- Callers: TenancyRoutines.remove_person_device; RemovePersonDevice (POST /setup/people/{id}/trusted-devices/{deviceId}/remove).
-- Reads: tenancy.memberships, identity.trusted_devices, and what tenancy.person_in_view, tenancy.role_of and tenancy.sign_in_snapshot read. Writes: identity.trusted_devices, identity.refresh_tokens, identity.verification_codes, and through tenancy.record_change tenancy.change_log, tenancy.audit_events and tenancy.organizations.settings_version.
-- Raises: XC403 not_member via tenancy.enter_organization, XC403 permission_missing via tenancy.require_any_permission, XC422 people_self_sign_in, XC404 not_found, XC403 people_owner_edit.
-- Tests: tests/db/test_access_routines.py, tests/api/test_people.py.

CREATE OR REPLACE FUNCTION api.people_device_remove(
  p_actor_id uuid,
  p_organization_id uuid,
  p_request_id text,
  p_user_id uuid,
  p_device_row_id uuid,
  p_now timestamptz
)
RETURNS api.write_result
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_member tenancy.memberships;
  v_device identity.trusted_devices;
  v_words text;
  v_before json;
  v_after json;
BEGIN
  PERFORM tenancy.enter_organization(p_actor_id, p_organization_id, p_request_id);
  PERFORM tenancy.require_any_permission(ARRAY['people.sign_in', 'people.edit']);
  IF p_user_id = p_actor_id THEN
    PERFORM tenancy.refuse('people_self_sign_in', 'XC422');
  END IF;
  IF p_user_id IS NULL OR NOT tenancy.person_in_view(p_user_id) THEN
    PERFORM tenancy.refuse('not_found', 'XC404');
  END IF;
  IF lower(coalesce(tenancy.role_of(p_actor_id), '')) <> 'owner'
     AND lower(coalesce(tenancy.role_of(p_user_id), '')) = 'owner' THEN
    PERFORM tenancy.refuse('people_owner_edit', 'XC403');
  END IF;
  -- NO KEY, then the user row: the order of every people routine (sign-in events hold the user
  -- row and take KEY SHARE on a membership for their change-log row).
  SELECT m.* INTO v_member
  FROM tenancy.memberships AS m
  WHERE m.organization_id = p_organization_id AND m.user_id = p_user_id
  FOR NO KEY UPDATE;
  -- Gone when a delete or erase held it meanwhile.
  IF NOT FOUND THEN
    PERFORM tenancy.refuse('not_found', 'XC404');
  END IF;
  PERFORM identity.lock_user(p_user_id);
  SELECT d.* INTO v_device
  FROM identity.trusted_devices AS d
  WHERE d.id = p_device_row_id AND d.user_id = p_user_id
    AND (d.remembered OR d.kind = 'phone') AND identity.device_live(d, p_now);
  IF NOT FOUND THEN
    PERFORM tenancy.refuse('not_found', 'XC404');
  END IF;
  IF v_device.kind <> 'phone' THEN
    PERFORM tenancy.require_permission('people.sign_in');
  END IF;

  v_before := tenancy.sign_in_snapshot(p_user_id, p_now);
  v_words := array_to_string(identity.removed_words(p_user_id, p_now, p_device_row_id), '; ');
  PERFORM identity.remove_devices(p_user_id, p_now, p_device_row_id);
  v_after := tenancy.sign_in_snapshot(p_user_id, p_now);
  PERFORM tenancy.record_change(
    'signIn', p_user_id, NULL, v_before, v_after,
    v_words || ', ' || v_member.first_name || ' ' || v_member.last_name,
    'person.device_removed', p_user_id::text, v_before::jsonb, v_after::jsonb, p_now
  );
  RETURN ROW(p_user_id, v_member.version, 'updated')::api.write_result;
END;
$$;
