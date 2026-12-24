import { DigitBoxes } from "./DigitBoxes";

// What is wrong with a new PIN before it is sent, or null.
export function newPinProblem(newPin: string, repeatPin: string) {
  if (!/^\d{4}$/.test(newPin)) return "The PIN is 4 digits.";
  if (newPin !== repeatPin) return "The two PINs do not match.";
  return null;
}

// The new PIN typed twice, for a first sign in, a reset or an invitation.
export function NewPinFields({
  newPin,
  repeatPin,
  onNewPin,
  onRepeatPin,
}: {
  newPin: string;
  repeatPin: string;
  onNewPin: (value: string) => void;
  onRepeatPin: (value: string) => void;
}) {
  return (
    <>
      <label className="silab" htmlFor="siNew">
        PIN
      </label>
      <DigitBoxes
        id="siNew"
        name="newPin"
        length={4}
        secret
        autoComplete="new-password"
        autoFocus
        value={newPin}
        onDigits={onNewPin}
      />
      <label className="silab" htmlFor="siNew2">
        Repeat PIN
      </label>
      <DigitBoxes
        id="siNew2"
        name="repeatPin"
        length={4}
        secret
        autoComplete="new-password"
        value={repeatPin}
        onDigits={onRepeatPin}
      />
    </>
  );
}
