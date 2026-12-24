import { normalisePhone } from "@xcode/shared/format";

// "0705 337 482" while it is typed; a +254 number becomes its 07 form.
export function spacedPhone(value: string) {
  const digits = normalisePhone(value).slice(0, 10);
  return [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)]
    .filter(Boolean)
    .join(" ");
}

export function PhoneField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      className="sinum"
      id={id}
      name="phoneNumber"
      aria-label={label}
      inputMode="tel"
      autoComplete="tel"
      placeholder="07__ ___ ___"
      autoFocus
      value={spacedPhone(value)}
      onChange={(event) => onChange(spacedPhone(event.target.value))}
    />
  );
}
