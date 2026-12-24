"use client";

import type { ReactNode } from "react";

import type { PettyCashEntry } from "@xcode/shared/pettyCash";

import { useFormats } from "../../lib/formats";
import { PenIcon, ReturnIcon, StatusBadge, TickIcon } from "../ui";
import { entryLabel } from "./labels";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import { canApproveEntry, isUndecided, isWaiting } from "./status";

export type EntryActions = {
  busyId: string | null;
  onApprove: (entry: PettyCashEntry) => void;
  onSendBack: (entry: PettyCashEntry) => void;
  onReject: (entry: PettyCashEntry) => void;
  onReopen: (entry: PettyCashEntry) => void;
  onEdit: (entry: PettyCashEntry) => void;
  onRemove: (entry: PettyCashEntry) => void;
};

// The less used actions of an expense row, in the design's order: reopen, reject, delete.
function lessUsed(entry: PettyCashEntry, actions: EntryActions) {
  const items: RowMenuItem[] = [];
  if (entry.canReopen)
    items.push({
      label: "Reopen",
      tone: "warn",
      onSelect: () => actions.onReopen(entry),
    });
  if (entry.canReject && isUndecided(entry))
    items.push({
      label: "Reject",
      tone: "bad",
      onSelect: () => actions.onReject(entry),
    });
  if (entry.canRemove)
    items.push({
      label: "Delete",
      tone: "bad",
      onSelect: () => actions.onRemove(entry),
    });
  return items;
}

// What the server says this person may do with one entry; the rules themselves are the server's. Edit, Send back and
// Approve are buttons with an icon and a word; reopen, reject and delete are under More, which goes when there are none.
export function RowActions({
  entry,
  actions,
}: {
  entry: PettyCashEntry;
  actions: EntryActions;
}) {
  const formats = useFormats();
  const label = entryLabel(formats, entry);
  const busy = actions.busyId === entry.id;
  const more = lessUsed(entry, actions);
  const button = (
    tone: "ed" | "sb" | "ok",
    word: string,
    icon: ReactNode,
    onClick: (entry: PettyCashEntry) => void,
  ) => (
    <button
      type="button"
      className={`ib2 ${tone}`}
      disabled={busy}
      aria-label={`${word} ${label}`}
      onClick={() => onClick(entry)}
    >
      {icon}
      <span>{word}</span>
    </button>
  );
  return (
    <div className="tacts">
      {entry.aboveLimit && (
        <StatusBadge tone="warn">Above your limit</StatusBadge>
      )}
      {more.length > 0 && (
        <RowMenu label={label} items={more} disabled={busy} />
      )}
      {entry.canEdit && button("ed", "Edit", <PenIcon />, actions.onEdit)}
      {entry.canSendBack &&
        isWaiting(entry) &&
        button("sb", "Send back", <ReturnIcon />, actions.onSendBack)}
      {canApproveEntry(entry) &&
        button("ok", "Approve", <TickIcon />, actions.onApprove)}
    </div>
  );
}
