-- Reverse 0028: a trusted device no longer says whether it is a phone or a web browser, and a sign-in refused for a fourth phone reads as an untrusted device; the routines with the kind go, and `db routines` of the release before restores the ones without it.

SET LOCAL lock_timeout = '10s';

DROP FUNCTION IF EXISTS api.auth_check_code(
  text, text, text, text, text, text, text, text, boolean, text, text, integer, timestamptz
);
DROP FUNCTION IF EXISTS api.auth_complete_pin(
  text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, integer,
  timestamptz
);
DROP FUNCTION IF EXISTS api.ops_reset_sign_ins(text, text, timestamptz);
DROP FUNCTION IF EXISTS identity.trust_device(
  uuid, text, text, text, text, boolean, integer, timestamptz
);
DROP FUNCTION IF EXISTS identity.phones_full(uuid, text, timestamptz);
DROP FUNCTION IF EXISTS identity.phone_limit();
DROP FUNCTION IF EXISTS identity.registered_words(text, text, boolean);
DROP FUNCTION IF EXISTS identity.removed_words(uuid, timestamptz, uuid);

UPDATE identity.sign_in_attempts SET refusal = 'device_untrusted' WHERE refusal = 'phones_full';
ALTER TABLE identity.sign_in_attempts
  DROP CONSTRAINT ck_sign_in_attempts_refusal,
  ADD CONSTRAINT ck_sign_in_attempts_refusal CHECK (refusal IN (
    'unknown_number', 'inactive', 'no_pin', 'wrong_pin', 'paused_untrusted', 'untrusted_cap',
    'wrong_code', 'code_expired', 'token_unknown', 'token_replayed', 'token_expired',
    'device_untrusted', 'policy_pin_length', 'locked', 'reset_required', 'pin_rule',
    'verdict_void', 'invite_invalid', 'invite_expired', 'invite_used', 'invite_revoked',
    'refresh_superseded'
  ));

ALTER TABLE identity.trusted_devices DROP COLUMN kind;
