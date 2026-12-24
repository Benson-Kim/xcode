"""Registered phones: the web does not count, a removal is logged with the phone's name, and
whoever may edit a person may remove their phones but not their browsers."""

from __future__ import annotations

from datetime import timedelta
from uuid import UUID

import pytest

from ..support.scenario import (
    PIN_HASH,
    T0,
    Auth,
    Conn,
    device_row,
    digest,
    live_tokens,
    set_user,
    store_code,
    store_token,
    trust,
)
from ..support.tenancy import (
    CLERK_KEYS,
    REQUEST,
    Member,
    change_log,
    create_person,
    provision_member,
    refused,
    set_override,
    write,
)

TOKEN_HASH = digest("jane-token")


@pytest.fixture
def owner(operator_conn: Conn) -> Member:
    return provision_member(operator_conn, 1, "Owner", "Olive", "Owner")


@pytest.fixture
def jane(app_conn: Conn, owner_conn: Conn, owner: Member) -> UUID:
    person = create_person(app_conn, owner, permissions=CLERK_KEYS)
    set_user(owner_conn, person["id"], pin_hash=PIN_HASH)
    user_id: UUID = person["id"]
    return user_id


def _row(owner_conn: Conn, user_id: UUID, device: str) -> UUID:
    row = device_row(owner_conn, user_id, device)
    assert row is not None
    row_id: UUID = row["id"]
    return row_id


def _reasons(owner_conn: Conn, owner: Member) -> list[str]:
    return [r["reason"] for r in change_log(owner_conn, owner.org) if r["section"] == "signIn"]


def test_a_browser_signs_in_beside_three_phones_and_is_stored_as_web(
    app_conn: Conn, owner_conn: Conn, owner: Member
) -> None:
    set_user(owner_conn, owner.id, pin_hash=PIN_HASH)
    for number in range(3):
        trust(owner_conn, owner.id, f"phone-{number}", name=f"Phone {number}")
    store_code(owner_conn, owner.id, "new_device", "browser")
    store_code(owner_conn, owner.id, "new_device", "phone-3")
    auth = Auth(app_conn)
    refused_phone = auth.check_code("new_device", phone=owner.phone, device="phone-3")
    assert (refused_phone["outcome"], refused_phone["refusal"]) == ("refused", "phones_full")
    browser = auth.check_code(
        "new_device",
        phone=owner.phone,
        device="browser",
        name="Chrome on Windows",
        kind="web",
        token_hash=TOKEN_HASH,
    )
    assert browser["outcome"] == "authenticated"
    row = device_row(owner_conn, owner.id, "browser")
    assert row is not None and row["kind"] == "web"
    assert _reasons(owner_conn, owner)[-1] == "Device trusted"
    # The same code works once a phone is removed.
    auth.device_remove(owner.id, _row(owner_conn, owner.id, "phone-0"))
    assert _reasons(owner_conn, owner)[-1] == "Phone removed, Phone 0"
    again = auth.check_code("new_device", phone=owner.phone, device="phone-3", name="Samsung A15")
    assert again["outcome"] == "authenticated"
    assert _reasons(owner_conn, owner)[-1] == "Phone registered, Samsung A15"


def test_an_editor_removes_a_phone_but_not_a_browser(
    app_conn: Conn, owner_conn: Conn, operator_conn: Conn, owner: Member, jane: UUID
) -> None:
    office = provision_member(operator_conn, 2, "Office admin", "Otto", "Office")
    trust(owner_conn, jane, "a15", name="Samsung A15")
    trust(owner_conn, jane, "browser", name="Chrome on Windows", kind="web")
    store_token(owner_conn, jane, "a15")
    phone, browser = _row(owner_conn, jane, "a15"), _row(owner_conn, jane, "browser")
    set_override(owner_conn, office, "people.sign_in", granted=False)
    set_override(owner_conn, office, "people.edit", granted=False)
    args = [office.id, office.org, REQUEST, jane, phone, T0]
    refused(app_conn, "people_device_remove", args, "XC403", "permission_missing")
    set_override(owner_conn, office, "people.edit", granted=True)
    args = [office.id, office.org, REQUEST, jane, browser, T0]
    refused(app_conn, "people_device_remove", args, "XC403", "permission_missing")
    row = write(app_conn, "people_device_remove", office.id, office.org, REQUEST, jane, phone, T0)
    assert row["outcome"] == "updated"
    assert live_tokens(owner_conn, jane, "a15") == 0
    entry = change_log(owner_conn, owner.org)[-1]
    assert (entry["reason"], entry["actor_id"]) == (
        "Phone removed, Samsung A15, Jane Njeri",
        office.id,
    )


def test_removing_everything_names_every_phone(
    app_conn: Conn, owner_conn: Conn, owner: Member, jane: UUID
) -> None:
    trust(owner_conn, jane, "tablet", name="Tablet", last_used_at=T0 - timedelta(hours=2))
    trust(owner_conn, jane, "a15", name="Samsung A15")
    trust(owner_conn, jane, "browser", name="Chrome on Windows", kind="web")
    write(app_conn, "people_sign_out", owner.id, owner.org, REQUEST, jane, T0)
    assert _reasons(owner_conn, owner)[-1] == (
        "Phone removed, Tablet; Phone removed, Samsung A15; Trusted device removed, Jane Njeri"
    )
