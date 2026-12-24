import { useState } from "react";

import { useFormats } from "../../lib/formats";
import type { Person, PersonDevice, PersonSignIn } from "../../lib/types";
import { ListSkeleton } from "../ui";
import { ComputersBlock, PhonesBlock, RemoveDeviceDialog } from "./DeviceLists";
import { invitationText, signInActions, statusChip } from "./model";

// The "Sign in" pane (v2.33): PIN status, last sign in, where codes go, the registered phones and
// the trusted computers. With the right `people.sign_in`: make the person reset the PIN, remove a computer, remove
// all; whoever may edit the person may remove a phone. These act at once and are logged.
export function SignInPane({
  person,
  signIn,
  loading,
  canAct,
  canRemovePhones,
  today,
  busy,
  onPinReset,
  onSendInvitation,
  onRemoveDevice,
  onRemoveAll,
}: {
  person?: Person;
  signIn?: PersonSignIn;
  loading: boolean;
  canAct: boolean;
  canRemovePhones: boolean;
  today: string;
  busy: boolean;
  onPinReset: () => void;
  onSendInvitation: () => void;
  onRemoveDevice: (device: PersonDevice) => Promise<void>;
  onRemoveAll: () => void;
}) {
  const formats = useFormats();
  const { formatDateTime } = formats;
  const [removing, setRemoving] = useState<PersonDevice | null>(null);
  if (!person)
    return (
      <div className="pblock">
        <div className="pbh">
          <b>PIN</b>
          <span className="chip wait">Not signed in yet</span>
        </div>
      </div>
    );
  if (!signIn)
    return loading ? (
      <div role="status" aria-busy="true">
        <span className="sr-only">Loading the sign in</span>
        <ListSkeleton rows={3} />
      </div>
    ) : null;
  const chip = statusChip(signIn.status);
  const { canInvite, canReset } = signInActions(signIn.status, canAct);
  const action = (label: string, onClick: () => void) => (
    <div>
      <button type="button" className="btn" disabled={busy} onClick={onClick}>
        {label}
      </button>
    </div>
  );
  return (
    <>
      <div className="pblock">
        <div className="pbh">
          <b>PIN</b>
          <span className={`chip ${chip.tone}`}>{chip.label}</span>
        </div>
        <div className="kvs">
          <div>
            <span>Last sign in</span>
            <b>
              {signIn.lastSignedInAt
                ? formatDateTime(signIn.lastSignedInAt)
                : "Never"}
            </b>
          </div>
          <div>
            <span>Codes go to</span>
            <b>{signIn.email}</b>
          </div>
          {signIn.invitation && (
            <div>
              <span>Invitation</span>
              <b>{invitationText(signIn.invitation, formats)}</b>
            </div>
          )}
        </div>
        {canInvite && action("Send invitation again", onSendInvitation)}
        {canReset &&
          action(`Make ${person.firstName} reset the PIN`, onPinReset)}
      </div>
      <PhonesBlock
        today={today}
        devices={signIn.devices.filter((device) => device.kind !== "web")}
        canRemove={canRemovePhones}
        busy={busy}
        onRemove={setRemoving}
      />
      <ComputersBlock
        canAct={canAct}
        devices={signIn.devices.filter((device) => device.kind === "web")}
        canRemove={canAct}
        busy={busy}
        onRemove={setRemoving}
        onRemoveAll={signIn.devices.length > 1 ? onRemoveAll : undefined}
      />
      {removing && (
        <RemoveDeviceDialog
          device={removing}
          onRemove={onRemoveDevice}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
