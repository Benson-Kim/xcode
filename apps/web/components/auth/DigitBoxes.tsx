import type { ComponentProps, CSSProperties } from "react";

import { cn } from "../ui";

// Digits typed as a row of boxes: one real input over drawn boxes, so the keyboard, paste, autofill and screen
// readers all meet an ordinary field. `secret` draws dots. A new `wrong` count shakes the row again.
export function DigitBoxes({
  length,
  value,
  onDigits,
  secret = false,
  wrong = 0,
  ...props
}: Omit<
  ComponentProps<"input">,
  "type" | "value" | "onChange" | "inputMode"
> & {
  length: number;
  value: string;
  onDigits: (digits: string) => void;
  secret?: boolean;
  wrong?: number;
}) {
  const refused = wrong > 0 && value === "";
  return (
    <div
      className={cn("sibx", secret && "pw", refused && "wrong")}
      data-n={length}
      style={{ "--n": length } as CSSProperties}
    >
      <div className="cells" aria-hidden="true" key={wrong}>
        {Array.from({ length }, (_, i) => (
          <i
            key={i}
            className={
              i < value.length ? "on" : i === value.length ? "cur" : undefined
            }
          >
            {secret ? "" : value[i]}
          </i>
        ))}
      </div>
      <input
        {...props}
        type={secret ? "password" : "text"}
        inputMode="numeric"
        aria-invalid={refused || undefined}
        value={value}
        onChange={(event) =>
          onDigits(event.target.value.replace(/\D/g, "").slice(0, length))
        }
      />
    </div>
  );
}
