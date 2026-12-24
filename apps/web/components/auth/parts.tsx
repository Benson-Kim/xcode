import type { ReactNode } from "react";

const PATHS = {
  warn: "M12 3l10 18H2zM12 10v5M12 18v.5",
  mail: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6",
  lock: "M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3",
  tick: "M5 12l5 5 9-10",
};

function SignInIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function SignInError({ children }: { children: ReactNode }) {
  return (
    <div className="sierr" role="alert">
      <SignInIcon name="warn" />
      <span>{children}</span>
    </div>
  );
}

export function EmailCard({
  title,
  address,
  note,
}: {
  title: string;
  address: string;
  note?: string;
}) {
  return (
    <div className="simail">
      <SignInIcon name="mail" />
      <div>
        <small>{title}</small>
        <b>{address}</b>
        {note && <small>{note}</small>}
      </div>
    </div>
  );
}

export function LockCard({ maskedEmail }: { maskedEmail: string }) {
  return (
    <div className="silock" role="alert">
      <h1 id="auth-title">
        <SignInIcon name="lock" />
        PIN locked
      </h1>
      <span>
        Five wrong tries. Reset it with{" "}
        {maskedEmail ? `a code sent to ${maskedEmail}` : "an emailed code"}.
      </span>
    </div>
  );
}

const STEPS = ["Code", "PIN"];

// Where a first sign in is: the code, then the PIN.
export function FirstSignInSteps({ at }: { at: 1 | 2 }) {
  return (
    <ol className="sisteps" aria-label="First sign in">
      {STEPS.map((label, i) => {
        const done = i + 1 < at;
        const current = i + 1 === at;
        return (
          <li
            key={label}
            className={done ? "done" : current ? "on" : undefined}
            aria-current={current ? "step" : undefined}
          >
            <b>{done ? <SignInIcon name="tick" /> : i + 1}</b>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

export function greeting(hour = new Date().getHours()) {
  return hour < 12
    ? "Good morning"
    : hour < 17
      ? "Good afternoon"
      : "Good evening";
}
