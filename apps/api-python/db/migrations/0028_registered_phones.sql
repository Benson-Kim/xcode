-- Registered phones (design notes Web v2.50): a trusted device is a phone or a web browser, so a person's phones can be listed, removed and held to three; the browsers trusted so far are told by the name the web gives them.

SET LOCAL lock_timeout = '10s';

-- Routines whose signature changes; `db routines` creates the new ones.
DROP FUNCTION IF EXISTS api.auth_check_code(
  text, text, text, text, text, text, text, boolean, text, text, integer, timestamptz
);
DROP FUNCTION IF EXISTS api.auth_complete_pin(
  text, text, text, text, text, boolean, text, text, text, boolean, text, text, integer, timestamptz
);
DROP FUNCTION IF EXISTS identity.trust_device(uuid, text, text, text, boolean, integer, timestamptz);

ALTER TABLE identity.trusted_devices
  ADD COLUMN kind text NOT NULL DEFAULT 'phone',
  ADD CONSTRAINT ck_trusted_devices_kind CHECK (kind IN ('phone', 'web'));

UPDATE identity.trusted_devices
SET kind = 'web'
WHERE name ~ '^(Edge|Opera|Firefox|Chrome|Safari|Browser)( on |$)';

ALTER TABLE identity.sign_in_attempts
  DROP CONSTRAINT ck_sign_in_attempts_refusal,
  ADD CONSTRAINT ck_sign_in_attempts_refusal CHECK (refusal IN (
    'unknown_number', 'inactive', 'no_pin', 'wrong_pin', 'paused_untrusted', 'untrusted_cap',
    'wrong_code', 'code_expired', 'token_unknown', 'token_replayed', 'token_expired',
    'device_untrusted', 'policy_pin_length', 'locked', 'reset_required', 'pin_rule',
    'verdict_void', 'invite_invalid', 'invite_expired', 'invite_used', 'invite_revoked',
    'refresh_superseded', 'phones_full'
  ));
