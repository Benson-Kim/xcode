"use client";

import { useMemo, type ReactNode } from "react";

import { plural } from "@xcode/shared/format";
import type { PettyCashEntry } from "@xcode/shared/pettyCash";

import { useAppearance } from "../../lib/appearance";
import { useFormats } from "../../lib/formats";
import { RegPlate } from "../revenue/RegPlate";
import {
  CellNote,
  CloseIcon,
  DataTable,
  ReturnIcon,
  Td,
  TickIcon,
  Tr,
  type Column,
} from "../ui";
import { Days } from "./dayGroups";
import { entryLabel, unitsFormat } from "./labels";
import { RowActions, type EntryActions } from "./RowActions";
import { isRejected, isSentBack, isWaiting, statusOf } from "./status";

const SELECT: Column = { label: "Select", hidden: true, width: 38 };

const columns: Column[] = [
  { label: "Vehicle" },
  { label: "Item" },
  { label: "Qty", numeric: true },
  { label: "Unit cost", numeric: true },
  { label: "Total amount", numeric: true },
  { label: "Actions", numeric: true },
];

export type Selection = {
  ids: readonly string[];
  onToggle: (entry: PettyCashEntry) => void;
};

// An expense can be ticked for approval when this person may approve it, it waits (and was not sent back) and it is
// within their limit.
export const selectable = (entry: PettyCashEntry) =>
  entry.canReview && isWaiting(entry) && !entry.aboveLimit;

const counted = (entries: PettyCashEntry[]) =>
  entries
    .filter((entry) => !isRejected(entry))
    .reduce((sum, entry) => sum + entry.total, 0);

const withReason = (label: string, reason?: string | null) =>
  reason ? `${label}, ${reason}` : label;

type Note = { text: string; tone?: "ok" | "bad" | "warn"; icon?: ReactNode };

// The status as a line under the item; a waiting entry has none, its Approve button says it.
function statusLine(entry: PettyCashEntry): Note | null {
  switch (statusOf(entry)) {
    case "approved":
      return { text: "Approved", tone: "ok", icon: <TickIcon /> };
    case "rejected":
      return {
        text: withReason("Rejected", entry.rejectReason),
        tone: "bad",
        icon: <CloseIcon />,
      };
    case "sentBack":
      return {
        text: withReason("Sent back", entry.sentBackNote),
        tone: "bad",
        icon: <ReturnIcon />,
      };
    default:
      return null;
  }
}

// The notes under an item: its own note, its status, why it was reopened.
function notesOf(entry: PettyCashEntry) {
  const notes: Note[] = [];
  if (entry.note) notes.push({ text: entry.note });
  const status = statusLine(entry);
  if (status) notes.push(status);
  if ((isWaiting(entry) || isSentBack(entry)) && entry.reopenReason)
    notes.push({ text: `Reopened, ${entry.reopenReason}`, tone: "warn" });
  return notes;
}

// Expenses of the days shown, under a row for each day when there are several. With a selection, the ones waiting for
// this person to approve have a checkbox. The footer counts and adds up every matching entry, on
// every page, less the rejected ones, which the manager carries.
export function EntriesTable({
  entries,
  total,
  amount,
  days,
  filtered,
  loading,
  failed,
  actions,
  selection,
}: {
  entries: PettyCashEntry[];
  total: number;
  // What every matching entry comes to, from the server.
  amount?: number;
  days: boolean;
  filtered: boolean;
  loading: boolean;
  failed: boolean;
  actions: EntryActions;
  selection?: Selection;
}) {
  const formats = useFormats();
  const locale = useAppearance().appearance?.formats.locale ?? "en-GB";
  const unitsText = useMemo(() => unitsFormat(locale), [locale]);
  const lead = selection ? 1 : 0;
  return (
    <DataTable
      columns={selection ? [SELECT, ...columns] : columns}
      loading={loading}
      loadingLabel="Loading expenses"
      isEmpty={!entries.length}
      failed={failed}
      emptyMessage={
        filtered
          ? "Nothing matches."
          : days
            ? "Nothing recorded in this period."
            : "Nothing recorded on this day."
      }
      footerWhenEmpty={!failed}
      footer={
        <tr>
          <td colSpan={4 + lead}>
            Expenses, {plural(total, "entry", "entries")}
          </td>
          <td className="r">
            {amount !== undefined
              ? formats.formatNumber(amount)
              : entries.length === total &&
                formats.formatNumber(counted(entries))}
          </td>
          <td />
        </tr>
      }
    >
      <Days
        entries={entries}
        grouped={days}
        span={6 + lead}
        note={(day) =>
          `${plural(day.entries.length, "entry", "entries")}, ${formats.kes(day.total)}`
        }
        row={(entry) => (
          <Tr key={entry.id}>
            {selection && (
              <Td label="Select">
                {selectable(entry) && (
                  <input
                    className="cb"
                    type="checkbox"
                    aria-label={`Select ${entryLabel(formats, entry)}`}
                    checked={selection.ids.includes(entry.id)}
                    onChange={() => selection.onToggle(entry)}
                  />
                )}
              </Td>
            )}
            <Td label="Vehicle">
              <RegPlate>{entry.registration}</RegPlate>
            </Td>
            <Td label="Item" className="item">
              {entry.expenseItemName}
              {notesOf(entry).map((note) => (
                <CellNote
                  key={note.text}
                  className={note.tone && `st ${note.tone}`}
                >
                  {note.icon}
                  {note.text}
                </CellNote>
              ))}
            </Td>
            <Td label="Qty" numeric>
              {unitsText(entry.units)}
            </Td>
            <Td label="Unit cost" numeric>
              {formats.formatNumber(entry.unitAmount)}
            </Td>
            <Td
              label="Total amount"
              numeric
              className={entry.total < 0 ? "tot neg" : "tot"}
            >
              {formats.formatNumber(entry.total)}
              {entry.total < 0 && <CellNote>Money back</CellNote>}
            </Td>
            <Td numeric>
              <RowActions entry={entry} actions={actions} />
            </Td>
          </Tr>
        )}
      />
    </DataTable>
  );
}
