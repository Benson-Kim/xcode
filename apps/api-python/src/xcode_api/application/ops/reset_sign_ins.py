"""The go-live reset: every person sets up sign-in again, once per database."""

from __future__ import annotations

from dataclasses import dataclass

from ...domain.identity import SignInsReset
from ..ports import Clock
from ..repositories import OpsRepository


@dataclass(frozen=True, slots=True)
class ResetSignInsCommand:
    operator: str
    request_id: str


class ResetSignIns:
    def __init__(self, ops: OpsRepository, clock: Clock) -> None:
        self._ops = ops
        self._clock = clock

    async def execute(self, command: ResetSignInsCommand) -> SignInsReset:
        return await self._ops.reset_sign_ins(
            command.operator, command.request_id, self._clock.now()
        )
