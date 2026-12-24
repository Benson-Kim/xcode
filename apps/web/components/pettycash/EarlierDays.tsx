import type { ReactNode } from "react";

import type { PettyCashEarlier } from "@xcode/shared/pettyCash";

import { useFormats } from "../../lib/formats";
import { ChevronIcon, ClockIcon, ReturnIcon } from "../ui";
import { shortDay } from "./labels";

// The line under the bar: the approve button, then what is left on the days before the ones shown. Each opens the
// first day it is about.
export function EarlierDays({
  approve,
  earlier,
  onOpenDay,
}: {
  approve: ReactNode;
  earlier?: PettyCashEarlier | null;
  onOpenDay: (date: string) => void;
}) {
  const { formatNumber } = useFormats();
  const { waitingSince, sentBackOn } = earlier ?? {};
  if (!approve && !waitingSince && !sentBackOn) return null;
  return (
    <div className="pcearlies">
      {approve}
      {earlier && waitingSince && (
        <button
          type="button"
          className="pcearly wait"
          onClick={() => onOpenDay(waitingSince)}
        >
          <ClockIcon />
          <b>
            {`${earlier.waitingCount} waiting · ${formatNumber(earlier.waiting)}`}
          </b>{" "}
          <span>Since {shortDay(waitingSince)}</span>
          <ChevronIcon />
        </button>
      )}
      {earlier && sentBackOn && (
        <button
          type="button"
          className="pcearly back"
          onClick={() => onOpenDay(sentBackOn)}
        >
          <ReturnIcon />
          <b>{earlier.sentBackCount} sent back</b>{" "}
          <span>
            {[shortDay(sentBackOn), earlier.sentBackItem]
              .filter(Boolean)
              .join(", ")}
          </span>
          <ChevronIcon />
        </button>
      )}
    </div>
  );
}
