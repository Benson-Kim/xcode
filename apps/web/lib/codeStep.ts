import type { CodePurpose } from "@xcode/shared/auth";

const KEY = "xcode.code-step";
const LIFETIME_MS = 10 * 60 * 1000;
const PURPOSES: readonly string[] = [
  "new_device",
  "first_setup",
  "pin_reset",
] satisfies CodePurpose[];

// Where a sign-in waits for its emailed code. Never holds the code or a PIN.
export type CodeStep = {
  phone: string;
  // The code is for the person this computer remembers.
  known: boolean;
  purpose: CodePurpose;
  maskedEmail: string;
  inInvitation: boolean;
  sentAt: number;
  // Set when no code was sent because too many were asked for: when the next one may be.
  retryAt: number | null;
};

const MINUTE_MS = 60 * 1000;

// When another code may be asked for, on the whole minute the screen names, or null when one was sent.
export function retryTime(
  seconds: number | null | undefined,
  now = Date.now(),
) {
  return typeof seconds === "number" && seconds > 0
    ? Math.ceil((now + seconds * 1000) / MINUTE_MS) * MINUTE_MS
    : null;
}

export function retryWords(time: number, now = Date.now()) {
  const at = new Date(time);
  const clock = at.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return at.toDateString() === new Date(now).toDateString()
    ? clock
    : `${clock} tomorrow`;
}

export const codeRanOut = (sentAt: number, now = Date.now()) =>
  now - sentAt >= LIFETIME_MS;

// Kept for this tab only, so a page refresh returns to the code screen without asking for another code.
export function saveCodeStep(step: CodeStep) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(step));
  } catch {
    // Without storage a refresh starts the sign-in again.
  }
}

export function clearCodeStep() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

export function readCodeStep(now = Date.now()): CodeStep | null {
  try {
    const step = JSON.parse(
      window.sessionStorage.getItem(KEY) ?? "null",
    ) as Partial<CodeStep> | null;
    if (
      step &&
      typeof step.phone === "string" &&
      /^0\d{9}$/.test(step.phone) &&
      typeof step.known === "boolean" &&
      typeof step.purpose === "string" &&
      PURPOSES.includes(step.purpose) &&
      typeof step.maskedEmail === "string" &&
      typeof step.inInvitation === "boolean" &&
      typeof step.sentAt === "number" &&
      step.sentAt <= now &&
      !codeRanOut(step.sentAt, now) &&
      (step.retryAt === null || typeof step.retryAt === "number")
    )
      return step as CodeStep;
  } catch {
    // Unreadable: cleared below.
  }
  clearCodeStep();
  return null;
}
