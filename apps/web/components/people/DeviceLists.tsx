import { type ReactNode, useState } from "react";

import { shiftDate } from "@xcode/shared/dates";

import { useFormats } from "../../lib/formats";
import type { PersonDevice } from "../../lib/types";
import { Banner, Button, Dialog } from "../ui";

export const PHONE_LIMIT = 3;
const IDLE_DAYS = 30;

type ListProps = {
  devices: PersonDevice[];
  canRemove: boolean;
  busy: boolean;
  onRemove: (device: PersonDevice) => void;
};

// The phones a person signs in on, at most three: when each was registered and last used, with Remove.
export function PhonesBlock({
  today,
  ...list
}: ListProps & {
  today: string;
}) {
  const { formatDateOnly } = useFormats();
  const idleBefore = shiftDate(today, -IDLE_DAYS);
  return (
    <div className="pblock">
      <div className="pbh">
        <b>Phones</b>
        <span className="muted">
          {list.devices.length} of {PHONE_LIMIT}
        </span>
      </div>
      <DeviceTable
        {...list}
        empty="No phone registered"
        columns={["Phone", "Registered", "Last used"]}
        lastUsed={(value) =>
          value.slice(0, 10) < idleBefore ? (
            <span className="chip wait">
              Not used since {formatDateOnly(value.slice(0, 10))}
            </span>
          ) : null
        }
      />
    </div>
  );
}

export function ComputersBlock({
  canAct,
  onRemoveAll,
  ...list
}: ListProps & {
  canAct: boolean;
  // Phones and computers together, so it shows only when there is more than one in all.
  onRemoveAll?: () => void;
}) {
  return (
    <div className="pblock">
      <div className="pbh">
        <b>Trusted computers</b>
        {canAct && onRemoveAll && (
          <button
            type="button"
            className="mlink"
            disabled={list.busy}
            onClick={onRemoveAll}
          >
            Remove all phones and computers
          </button>
        )}
      </div>
      <DeviceTable
        {...list}
        empty="No trusted computer"
        columns={["Computer", "Trusted on", "Last used"]}
      />
    </div>
  );
}

function DeviceTable({
  devices,
  canRemove,
  busy,
  onRemove,
  empty,
  columns,
  lastUsed,
}: ListProps & {
  empty: string;
  columns: string[];
  // What to show in place of the time of the last use, if anything.
  lastUsed?: (value: string) => ReactNode;
}) {
  const { formatDateOnly, formatDateTime } = useFormats();
  if (!devices.length) return <div className="muted">{empty}</div>;
  return (
    <div className="tbl">
      <div className="scroll">
        <table className="tgh">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => (
              <tr key={device.id}>
                <td className="item">{deviceLabel(device)}</td>
                <td className="nw">
                  {formatDateOnly(device.trustedAt.slice(0, 10))}
                </td>
                <td className="nw">
                  {device.lastUsedAt
                    ? (lastUsed?.(device.lastUsedAt) ??
                      formatDateTime(device.lastUsedAt))
                    : ""}
                </td>
                <td className="r">
                  {canRemove && (
                    <button
                      type="button"
                      className="act bad"
                      disabled={busy}
                      aria-label={`Remove ${deviceLabel(device)}`}
                      onClick={() => onRemove(device)}
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const deviceLabel = (device: PersonDevice) =>
  device.name || (device.kind === "web" ? "Unnamed computer" : "Unnamed phone");

export function RemoveDeviceDialog({
  device,
  onRemove,
  onClose,
}: {
  device: PersonDevice;
  onRemove: (device: PersonDevice) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = deviceLabel(device);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onRemove(device);
      onClose();
    } catch (value) {
      setError((value as Error).message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      size="sm"
      title={device.kind === "web" ? "Remove computer" : "Remove phone"}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <Button tone="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button tone="danger" disabled={busy} onClick={() => void confirm()}>
            Remove
          </Button>
        </>
      }
    >
      <p>Remove {name}? It will need a code to sign in again.</p>
      {error && <Banner>{error}</Banner>}
    </Dialog>
  );
}
