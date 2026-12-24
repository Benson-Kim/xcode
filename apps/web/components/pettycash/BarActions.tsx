"use client";

import type {
  PettyCashEntry,
  PettyCashFigures,
  PettyCashWaiting,
} from "@xcode/shared/pettyCash";
import { pettyCashExportPath } from "@xcode/shared/reports";

import { useFormats } from "../../lib/formats";
import { ExportMenu } from "../reports/ExportMenu";
import type { useReportExport } from "../reports/exportReport";
import { Button, TickIcon } from "../ui";

type Range = { from: string; to: string };

// The approve button under the bar (the design's pcApproveBtn): the ticked entries when there are any, otherwise
// everything waiting on the days shown, of the manager and the vehicle chosen, with how many and what they come to.
// The status filter and the search never narrow it.
export function ApproveButton({
  ticked,
  range,
  holderId,
  vehicleId,
  figures,
  busy,
  onApprove,
}: {
  ticked: PettyCashEntry[];
  range: Range;
  holderId: string;
  vehicleId: string;
  figures: PettyCashFigures | PettyCashWaiting | undefined;
  busy: boolean;
  onApprove: (path: string, body: unknown, nothing: string) => void;
}) {
  const formats = useFormats();
  const narrowed = {
    ...(holderId ? { holderId } : {}),
    ...(vehicleId ? { vehicleId } : {}),
  };
  if (ticked.length)
    return (
      <Button
        tone="ok"
        disabled={busy}
        onClick={() =>
          onApprove(
            "setup/pettycash/approve",
            {
              entries: ticked.map((entry) => ({
                id: entry.id,
                version: entry.version,
              })),
            },
            "Nothing to approve.",
          )
        }
      >
        <TickIcon />
        {`Approve ${ticked.length} selected · ${formats.formatNumber(ticked.reduce((sum, entry) => sum + entry.total, 0))}`}
      </Button>
    );
  const oneDay = range.from === range.to;
  const none = !figures?.waitingCount;
  return (
    <Button
      tone="ok"
      disabled={none || busy}
      onClick={() =>
        onApprove(
          "setup/pettycash/approve-day",
          oneDay
            ? { date: range.from, ...narrowed }
            : { date: range.from, to: range.to, ...narrowed },
          oneDay
            ? "Nothing to approve on this day."
            : "Nothing to approve in this period.",
        )
      }
    >
      <TickIcon />
      {none
        ? "Approve"
        : `Approve ${figures.waitingCount} · ${formats.formatNumber(figures.waiting)}`}
    </Button>
  );
}

// Export of the tab shown, for the same period, manager, vehicle, status and search.
export function PettyCashExport({
  exporter,
  tab,
  range,
  holderId,
  vehicleId,
  status,
  query,
}: {
  exporter: ReturnType<typeof useReportExport>;
  tab: "expenses" | "cash";
  range: Range;
  holderId: string;
  vehicleId: string;
  status: string;
  query: string;
}) {
  return (
    <ExportMenu
      disabled={exporter.exporting}
      onExport={(format) =>
        void exporter.run(
          pettyCashExportPath({
            from: range.from,
            to: range.to,
            holderId: holderId || undefined,
            vehicleId: (tab === "expenses" && vehicleId) || undefined,
            view: tab,
            status: tab === "expenses" && status !== "all" ? status : undefined,
            q: query || undefined,
            format,
          }),
          tab === "cash" ? "Petty cash, cash received" : "Petty cash, expenses",
          range,
          format,
        )
      }
    />
  );
}
