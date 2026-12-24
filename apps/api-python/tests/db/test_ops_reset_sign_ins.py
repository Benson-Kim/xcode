"""The go-live reset (``api.ops_reset_sign_ins``): every sign-in cleared once, everything else
kept, and the first sign-in after it."""

from __future__ import annotations

from typing import Any

import psycopg
import pytest

from ..support.scenario import (
    EMAIL,
    PIN_HASH,
    T0,
    TRUSTED,
    Account,
    Auth,
    Conn,
    call,
    codes,
    digest,
    live_tokens,
    make_account,
    set_user,
    store_code,
    store_token,
    trust,
    user_row,
)

TOKEN_HASH = digest("jane-token")
PHONE_DEVICE = "jane-phone"
KEPT = (
    "SELECT (SELECT jsonb_agg(m ORDER BY m.user_id) FROM tenancy.memberships AS m) AS people, "
    "(SELECT jsonb_agg(g ORDER BY g::text) FROM tenancy.role_grants AS g) AS grants, "
    "(SELECT jsonb_agg(o ORDER BY o::text) FROM tenancy.permission_overrides AS o) AS overrides"
)


@pytest.fixture
def account(operator_conn: Conn, owner_conn: Conn) -> Account:
    return make_account(operator_conn, owner_conn)


def _reset(operator: Conn) -> dict[str, Any]:
    result: dict[str, Any] = call(operator, "ops_reset_sign_ins", "benson", "req-reset", T0)
    return result


def _log(owner: Conn) -> list[tuple[str, str]]:
    rows = owner.execute(
        "SELECT entity_id::text AS who, reason FROM tenancy.change_log "
        "WHERE reason LIKE 'Sign in reset%' ORDER BY entity_id"
    ).fetchall()
    return [(r["who"], r["reason"]) for r in rows]


def test_the_reset_clears_every_sign_in_once_and_keeps_the_rest(
    app_conn: Conn, operator_conn: Conn, owner_conn: Conn, account: Account
) -> None:
    clerk = make_account(operator_conn, owner_conn, email="clerk@example.com", phone="0722000001")
    gone = make_account(operator_conn, owner_conn, email="gone@example.com", phone="0722000002")
    set_user(owner_conn, gone.user_id, status="removed")
    trust(owner_conn, account.user_id, PHONE_DEVICE, token_hash=TOKEN_HASH, name="Jane phone")
    store_token(owner_conn, account.user_id, TRUSTED)
    store_code(owner_conn, account.user_id, "pin_reset", TRUSTED)
    set_user(owner_conn, clerk.user_id, failed_attempts=5, pin_reset_required=True)
    kept = owner_conn.execute(KEPT).fetchone()

    assert _reset(operator_conn) == {"reset": 2, "kept": 0}

    assert owner_conn.execute(KEPT).fetchone() == kept
    for user_id in (account.user_id, clerk.user_id):
        row = user_row(owner_conn, user_id)
        assert (row["pin_hash"], row["pin_reset_required"], row["failed_attempts"]) == (
            None,
            False,
            0,
        )
        assert row["security_version"] == 1
        assert live_tokens(owner_conn, user_id) == 0
    assert user_row(owner_conn, gone.user_id)["pin_hash"] == PIN_HASH
    assert all(c["consumed"] for c in codes(owner_conn, account.user_id))
    live = owner_conn.execute("SELECT 1 FROM identity.trusted_devices WHERE NOT revoked").fetchall()
    assert len(live) <= 1  # the removed person's own row, which cannot sign in
    assert _log(owner_conn) == sorted(
        (str(u), "Sign in reset for the new system") for u in (account.user_id, clerk.user_id)
    )
    auth = Auth(app_conn)
    first = auth.start(device=PHONE_DEVICE, token_hash=TOKEN_HASH)
    assert (first["outcome"], first["purpose"]) == ("verification_required", "first_setup")


def test_a_second_reset_is_refused_and_leaves_the_new_pins(
    operator_conn: Conn, owner_conn: Conn, account: Account
) -> None:
    _reset(operator_conn)
    set_user(owner_conn, account.user_id, pin_hash=PIN_HASH)
    with pytest.raises(psycopg.Error) as caught:
        _reset(operator_conn)
    assert (caught.value.sqlstate, caught.value.diag.message_primary) == (
        "XC409",
        "sign_ins_already_reset",
    )
    assert user_row(owner_conn, account.user_id)["pin_hash"] == PIN_HASH
    assert len(_log(owner_conn)) == 1


def test_a_refused_run_does_not_use_up_the_reset(
    operator_conn: Conn, owner_conn: Conn, account: Account
) -> None:
    owner_conn.execute(
        "INSERT INTO ops.operator_actions (operator, action, detail, recorded_at) "
        "VALUES ('benson', 'reset-sign-ins', '{\"refused\": \"x\"}', %s)",
        (T0,),
    )
    assert _reset(operator_conn)["reset"] == 1


def test_an_app_review_login_keeps_its_pin(
    operator_conn: Conn, owner_conn: Conn, account: Account
) -> None:
    owner_conn.execute(
        "INSERT INTO identity.review_accounts (user_id, code_hash, created_at, updated_at) "
        "SELECT id, repeat('A', 64), now(), now() FROM identity.users WHERE email = %s",
        (EMAIL,),
    )
    assert _reset(operator_conn) == {"reset": 0, "kept": 1}
    assert user_row(owner_conn, account.user_id)["pin_hash"] == PIN_HASH
