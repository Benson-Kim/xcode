"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  AuthError,
  type AuthResponse,
  type CodePurpose,
} from "@xcode/shared/auth";
import { formatPhone, initials, normalisePhone } from "@xcode/shared/format";

import { authApi, readDevice } from "../lib/api";
import { SecurityCheckError } from "../lib/checkedFetch";
import {
  clearCodeStep,
  codeRanOut,
  readCodeStep,
  retryTime,
  retryWords,
  saveCodeStep,
} from "../lib/codeStep";
import { useResource } from "../lib/data";
import {
  onSessionExpired,
  readSession,
  restoreSession,
  watchSession,
} from "../lib/session";
import { AppShell } from "./AppShell";
import { AuthFrame } from "./auth/AuthFrame";
import { DigitBoxes } from "./auth/DigitBoxes";
import { NewPinFields, newPinProblem } from "./auth/NewPinFields";
import {
  EmailCard,
  FirstSignInSteps,
  LockCard,
  SignInError,
  greeting,
} from "./auth/parts";
import { PhoneField } from "./auth/PhoneField";
import { useResendWait } from "./auth/useResendWait";
import { Skeleton } from "./ui";

// Steps: phone, then pin when the person has one, code when the device is new, at first sign in or for a reset,
// and newpin after a first sign in or reset code. A trusted device that remembers its person starts at pin with
// the name shown.
type Step = "phone" | "pin" | "code" | "newpin";

type Known = { firstName: string; lastName: string; role: string };

const DEFAULT_IDLE_SECONDS = 900;
const ACTIVITY = ["pointerdown", "keydown", "touchstart", "wheel"] as const;

const titles: Record<CodePurpose, string> = {
  new_device: "Confirm this computer",
  first_setup: "First sign in",
  pin_reset: "Reset PIN",
};

const LAST_CODE = "If you still have the last code, use it until it expires.";

const tries = (left: number | null | undefined, what: string) =>
  typeof left === "number"
    ? `Wrong ${what}. ${left} ${left === 1 ? "try" : "tries"} left.`
    : what === "PIN"
      ? "Wrong PIN."
      : "That code has expired. Send a new one.";

// Asks for the PIN again after a while without activity, so a screen left open does not stay open.
function useIdleLock(enabled: boolean, seconds: number, onIdle: () => void) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(onIdle, seconds * 1000);
    };
    arm();
    for (const event of ACTIVITY)
      window.addEventListener(event, arm, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const event of ACTIVITY) window.removeEventListener(event, arm);
    };
  }, [enabled, seconds, onIdle]);
}

export function AuthPanel() {
  const [restoring, setRestoring] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  // The PIN is asked again over the app after a while without activity; what was typed stays underneath.
  const [locked, setLocked] = useState(false);
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [known, setKnown] = useState<Known | null>(null);
  const [pinLocked, setPinLocked] = useState(false);
  const [purpose, setPurpose] = useState<CodePurpose>("new_device");
  const [maskedEmail, setMaskedEmail] = useState("");
  // No code was sent: the first-setup code is in the invitation email.
  const [inInvitation, setInInvitation] = useState(false);
  // No code was sent because too many were asked for: when the next one may be.
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const codeSentAt = useRef(0);
  const [trust, setTrust] = useState(true);
  const [message, setMessage] = useState("");
  // Counts refusals, so the boxes shake once for each.
  const [refusals, setRefusals] = useState(0);
  const resendWait = useResendWait();
  const { restart: restartWait, waitUntil } = resendWait;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [developmentCode, setDevelopmentCode] = useState("");
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [newPin, setNewPin] = useState("");
  const [repeatPin, setRepeatPin] = useState("");
  // The code that was confirmed, sent again with the new PIN.
  const verifiedCode = useRef("");

  const appearance = useResource<{ idleUnlockSeconds?: number }>(
    signedIn ? "setup/appearance" : null,
  );
  const idleSeconds =
    appearance.data?.idleUnlockSeconds && appearance.data.idleUnlockSeconds > 0
      ? appearance.data.idleUnlockSeconds
      : DEFAULT_IDLE_SECONDS;

  // Where sign-in starts: a trusted device remembers its person and asks for the PIN only.
  const startDevice = useCallback(async (keepPhone = "") => {
    const device = await readDevice();
    setMessage("");
    setNote("");
    setPin("");
    setPinLocked(false);
    if (device.trusted && device.phoneNumber) {
      setPhone(device.phoneNumber);
      setKnown({
        firstName: device.firstName ?? "",
        lastName: device.lastName ?? "",
        role: device.role ?? "",
      });
      setStep("pin");
    } else if (keepPhone) {
      setPhone(keepPhone);
      setKnown(null);
      setStep("pin");
    } else {
      setPhone("");
      setKnown(null);
      setStep("phone");
    }
  }, []);

  // Back to the code screen a refresh interrupted; the code already sent still works.
  const resumeCode = useCallback(() => {
    const saved = readCodeStep();
    if (!saved) return;
    setPhone(saved.phone);
    // Back returns to the remembered person's PIN only when the code was for that person.
    setKnown((person) => (saved.known ? person : null));
    setPurpose(saved.purpose);
    setMaskedEmail(saved.maskedEmail);
    setInInvitation(saved.inInvitation);
    setRetryAt(saved.retryAt);
    codeSentAt.current = saved.sentAt;
    if (saved.retryAt) waitUntil(saved.retryAt);
    else if (!saved.inInvitation) restartWait(saved.sentAt);
    setStep("code");
  }, [restartWait, waitUntil]);

  useEffect(() => {
    let active = true;
    // A page refresh keeps the session cookies: pick the session back up instead of asking for the PIN again.
    void restoreSession().then(async (open) => {
      if (!active) return;
      if (open) {
        clearCodeStep();
        setSignedIn(true);
      } else {
        await startDevice();
        if (active) resumeCode();
      }
      if (active) setRestoring(false);
    });
    return () => {
      active = false;
    };
  }, [startDevice, resumeCode]);

  useEffect(
    () =>
      onSessionExpired(() => {
        setSignedIn(false);
        setLocked(false);
        clearCodeStep();
        void startDevice().then(() =>
          setMessage("Your session has ended. Sign in again."),
        );
      }),
    [startDevice],
  );

  useEffect(() => (signedIn ? watchSession() : undefined), [signedIn]);

  const lock = useCallback(() => {
    void readSession().then(async (person) => {
      // Work typed but not sent is kept underneath while the PIN is asked for again. Without a number to ask it for
      // (a session restored on a device that is not trusted), the sign-in starts over.
      const device = await readDevice();
      const number = device.phoneNumber || phone;
      if (!number) {
        setSignedIn(false);
        await startDevice();
        return;
      }
      setPhone(number);
      setKnown(
        person ??
          (device.trusted
            ? {
                firstName: device.firstName ?? "",
                lastName: device.lastName ?? "",
                role: device.role ?? "",
              }
            : null),
      );
      setPin("");
      setMessage("");
      setNote("");
      setPinLocked(false);
      setStep("pin");
      setLocked(true);
    });
  }, [phone, startDevice]);
  useIdleLock(signedIn && !locked, idleSeconds, lock);

  // What was typed is cleared on every failure: the last digit sends it, so typing it again is the way to retry.
  function fail(error: unknown, what: "PIN" | "code") {
    setPin("");
    setCode("");
    if (error instanceof AuthError) {
      const { status, triesLeft } = error.response;
      if (status === "pin_locked") {
        setPinLocked(true);
        setMaskedEmail(error.response.maskedEmail ?? "");
        setStep("pin");
      } else if (status === "authentication_failed") {
        setMessage(tries(triesLeft, what));
        setRefusals((count) => count + 1);
      } else setMessage(error.message);
    } else if (error instanceof SecurityCheckError) setMessage(error.message);
    else setMessage("Could not reach the service. Please try again.");
  }

  async function run(work: () => Promise<void>, what: "PIN" | "code") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setNote("");
    setRefusals(0);
    try {
      await work();
    } catch (error) {
      fail(error, what);
    } finally {
      setBusy(false);
    }
  }

  function signedInNow() {
    clearCodeStep();
    setSignedIn(true);
    setLocked(false);
    setPin("");
    setCode("");
    setNewPin("");
    setRepeatPin("");
    setDevelopmentCode("");
    verifiedCode.current = "";
  }

  // The code screen after an answer: a code is on its way, is in the invitation, or none was sent for now.
  function awaitCode(
    next: CodePurpose,
    email: string,
    result: AuthResponse,
    invitation = false,
  ) {
    const sentAt = Date.now();
    const retry = retryTime(result.retryAfterSeconds, sentAt);
    setPurpose(next);
    setMaskedEmail(email);
    setInInvitation(invitation);
    setDevelopmentCode(result.developmentCode ?? "");
    setCode("");
    setRetryAt(retry);
    codeSentAt.current = sentAt;
    saveCodeStep({
      phone: normalisePhone(phone),
      known: next !== "new_device" && known !== null,
      purpose: next,
      maskedEmail: email,
      inInvitation: invitation,
      sentAt,
      retryAt: retry,
    });
    if (retry) waitUntil(retry);
    else if (invitation) resendWait.clear();
    else restartWait(sentAt);
    setStep("code");
    return retry;
  }

  function toCode(next: CodePurpose, result: AuthResponse) {
    const retry = awaitCode(
      next,
      result.maskedEmail ?? "",
      result,
      result.invitation === true,
    );
    if (retry) setNote(LAST_CODE);
  }

  // Mobile number first, alone. The server decides the next step.
  function continueWithNumber() {
    const number = normalisePhone(phone);
    if (!/^0\d{9}$/.test(number))
      return setMessage("Enter your 10 digit mobile number.");
    setPhone(number);
    void run(async () => {
      const result = await authApi("start", { phoneNumber: number });
      if (result.status === "pin_required") {
        setKnown(null);
        setPinLocked(false);
        setPin("");
        setStep("pin");
      } else if (result.status === "verification_required")
        toCode(result.purpose ?? "first_setup", result);
    }, "PIN");
  }

  function submitPin(value = pin) {
    if (pinLocked) return;
    if (!/^\d{4}$/.test(value)) return setMessage("Enter your 4 digit PIN.");
    void run(async () => {
      const result = await authApi("pin", { phoneNumber: phone, pin: value });
      if (result.status === "authenticated") signedInNow();
      else if (result.status === "verification_required") {
        // The server no longer trusts this device: the name stays off the screen until it does again.
        setKnown(null);
        setLocked(false);
        setSignedIn(false);
        toCode(result.purpose ?? "new_device", result);
      }
    }, "PIN");
  }

  function submitCode(value = code) {
    const digits = value.replace(/\D/g, "");
    if (digits.length !== 6) return setMessage("Enter the 6 digit code.");
    void run(async () => {
      const result = await authApi("code", {
        phoneNumber: phone,
        purpose,
        code: digits,
        trustDevice: trust,
      });
      if (result.status === "authenticated") signedInNow();
      else if (result.status === "code_verified") {
        verifiedCode.current = digits;
        setNewPin("");
        setRepeatPin("");
        setStep("newpin");
      } else if (result.status === "code_resent") {
        const retry = awaitCode(purpose, maskedEmail, result);
        setRefusals((count) => count + 1);
        setMessage(
          retry
            ? `Wrong code. No new code was sent. Try again at ${retryWords(retry)}.`
            : "Wrong code. A new code has been sent.",
        );
      }
    }, "code");
  }

  function resend() {
    // A new-device code is only sent again shortly after a right PIN.
    if (purpose === "new_device" && (retryAt || codeRanOut(codeSentAt.current)))
      return askPinForCode();
    void run(async () => {
      // A reset starts afresh, since the server only sends one again while the last is recent.
      const result =
        purpose === "pin_reset"
          ? await authApi("pin/forgot", { phoneNumber: phone })
          : await authApi("code/resend", { phoneNumber: phone, purpose });
      const retry = awaitCode(
        purpose,
        result.maskedEmail ?? maskedEmail,
        result,
      );
      setNote(
        retry
          ? LAST_CODE
          : "Check your email. If no new code arrives, use the last one or try again later.",
      );
    }, "code");
  }

  function askPinForCode() {
    clearCodeStep();
    setCode("");
    setPin("");
    setNote("");
    setPinLocked(false);
    setMessage("Enter your PIN to get a new code.");
    setStep("pin");
  }

  function forgot() {
    void run(async () => {
      const result = await authApi("pin/forgot", { phoneNumber: phone });
      toCode("pin_reset", result);
    }, "code");
  }

  function saveNewPin() {
    const problem = newPinProblem(newPin, repeatPin);
    if (problem) return setMessage(problem);
    void run(async () => {
      try {
        const result = await authApi("pin/new", {
          phoneNumber: phone,
          purpose,
          code: verifiedCode.current,
          pin: newPin,
          trustDevice: trust,
        });
        if (result.status === "authenticated") signedInNow();
      } catch (error) {
        if (
          error instanceof AuthError &&
          error.response.status === "authentication_failed"
        ) {
          // The code ran out while the PIN was chosen: ask for a fresh one.
          setStep("code");
          setCode("");
          resendWait.clear();
          setMessage("That code has expired. Send a new one.");
          return;
        }
        throw error;
      }
    }, "PIN");
  }

  function useAnotherNumber() {
    clearCodeStep();
    setPhone("");
    setKnown(null);
    setPin("");
    setCode("");
    setMessage("");
    setNote("");
    setPinLocked(false);
    setStep("phone");
  }

  function back() {
    clearCodeStep();
    setCode("");
    setNewPin("");
    setRepeatPin("");
    setMessage("");
    setNote("");
    setStep(known ? "pin" : "phone");
  }

  function signOut() {
    void run(async () => {
      await authApi("sign-out", {});
      setSignedIn(false);
      setLocked(false);
      // On a trusted device, sign out returns to the PIN screen for that person.
      await startDevice();
    }, "PIN");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === "phone") continueWithNumber();
    else if (step === "pin") (pinLocked ? forgot : submitPin)();
    else if (step === "code") submitCode();
    else saveNewPin();
  }

  const shell = signedIn && !restoring && <AppShell onSignOut={signOut} />;
  if (signedIn && !locked) return shell;

  const trustBox = (
    <label className="ck">
      <input
        type="checkbox"
        checked={trust}
        onChange={(event) => setTrust(event.target.checked)}
      />
      Remember this computer
    </label>
  );
  const feedback = (
    <>
      {message && <SignInError>{message}</SignInError>}
      {note && (
        <div className="muted" role="status">
          {note}
        </div>
      )}
    </>
  );
  const anotherNumber = (
    <button
      type="button"
      className="linkb"
      disabled={busy}
      onClick={useAnotherNumber}
    >
      Use another number
    </button>
  );
  const formattedDevelopmentCode =
    developmentCode.length === 6
      ? `${developmentCode.slice(0, 3)} ${developmentCode.slice(3)}`
      : developmentCode;

  const form = (
    <form onSubmit={submit} className="box" aria-labelledby="auth-title">
      {step === "phone" && (
        <>
          <h1 id="auth-title">Sign in</h1>
          <p className="sisub">Your mobile number</p>
          <PhoneField
            id="siPhone"
            label="Mobile number"
            value={phone}
            onChange={setPhone}
          />
          {feedback}
          <button type="submit" className="btn ok" disabled={busy}>
            Continue
          </button>
        </>
      )}
      {step === "pin" && pinLocked && (
        <>
          <LockCard maskedEmail={maskedEmail} />
          {feedback}
          <button
            type="button"
            className="btn ok"
            disabled={busy}
            onClick={forgot}
          >
            Reset PIN
          </button>
          <div className="silinks">{anotherNumber}</div>
        </>
      )}
      {step === "pin" && !pinLocked && (
        <>
          {known ? (
            <div className="sihi">
              <span className="siav" aria-hidden="true">
                {initials(known.firstName, known.lastName)}
              </span>
              <div>
                <h1 id="auth-title">
                  {[greeting(), known.firstName].filter(Boolean).join(", ")}
                </h1>
                <p className="sisub">Enter your PIN</p>
              </div>
            </div>
          ) : (
            <>
              <h1 id="auth-title">Enter your PIN</h1>
              <p className="sisub">{formatPhone(phone)}</p>
            </>
          )}
          <DigitBoxes
            id="siPin"
            name="pin"
            aria-label="PIN"
            length={4}
            secret
            wrong={message ? refusals : 0}
            autoComplete="current-password"
            autoFocus
            value={pin}
            onDigits={(digits) => {
              setPin(digits);
              setMessage("");
              // The fourth digit signs in.
              if (digits.length === 4) submitPin(digits);
            }}
          />
          {feedback}
          <div className="silinks">
            <button
              type="button"
              className="linkb"
              disabled={busy}
              onClick={forgot}
            >
              Forgot PIN
            </button>
            {anotherNumber}
          </div>
        </>
      )}
      {step === "code" && (
        <>
          {purpose === "first_setup" && <FirstSignInSteps at={1} />}
          <h1 id="auth-title">{titles[purpose]}</h1>
          <p className="sisub">Enter the 6 digit code from your email</p>
          {maskedEmail && (
            <EmailCard
              title={
                retryAt
                  ? "No new code was sent to"
                  : inInvitation
                    ? "Use the code in your XCODE invitation email"
                    : "Code sent to"
              }
              address={maskedEmail}
              note={
                retryAt
                  ? `Try again at ${retryWords(retryAt)}`
                  : inInvitation
                    ? undefined
                    : "Expires in 10 minutes"
              }
            />
          )}
          <DigitBoxes
            id="siCode"
            name="code"
            aria-label="6 digit code"
            length={6}
            wrong={message ? refusals : 0}
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onDigits={(digits) => {
              setCode(digits);
              setMessage("");
              // The sixth digit continues.
              if (digits.length === 6) submitCode(digits);
            }}
          />
          {purpose === "new_device" && trustBox}
          {feedback}
          <div className="silinks">
            <button
              type="button"
              className="linkb num"
              disabled={busy || resendWait.left > 0}
              onClick={resend}
            >
              {resendWait.left > 0
                ? retryAt
                  ? `New code at ${retryWords(retryAt)}`
                  : `New code in ${Math.floor(resendWait.left / 60)}:${String(resendWait.left % 60).padStart(2, "0")}`
                : "Send a new code"}
            </button>
            <button
              type="button"
              className="linkb"
              disabled={busy}
              onClick={back}
            >
              Back
            </button>
          </div>
          {developmentCode && (
            <div data-demo-code={developmentCode} className="hint">
              Demo only: your code is{" "}
              <strong className="num">{formattedDevelopmentCode}</strong>
            </div>
          )}
        </>
      )}
      {step === "newpin" && (
        <>
          {purpose === "first_setup" && <FirstSignInSteps at={2} />}
          <h1 id="auth-title">
            {purpose === "first_setup" ? "Choose your PIN" : "New PIN"}
          </h1>
          <p className="sisub">Choose 4 digits, then type them again</p>
          <NewPinFields
            newPin={newPin}
            repeatPin={repeatPin}
            onNewPin={setNewPin}
            onRepeatPin={setRepeatPin}
          />
          {trustBox}
          {feedback}
          <button type="submit" className="btn ok" disabled={busy}>
            Save and sign in
          </button>
          <div className="silinks">
            <button
              type="button"
              className="linkb"
              disabled={busy}
              onClick={back}
            >
              Back
            </button>
          </div>
        </>
      )}
    </form>
  );

  const screen = (
    <AuthFrame>
      {restoring ? (
        <section aria-busy="true" aria-labelledby="auth-title" className="box">
          <h1 id="auth-title">Signing you in</h1>
          <div className="muted">Checking for your session...</div>
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </section>
      ) : (
        form
      )}
    </AuthFrame>
  );

  // Locked: the app stays mounted underneath, with what was typed, and the PIN screen covers it.
  if (locked)
    return (
      <>
        <div aria-hidden="true" inert className="contents">
          {shell}
        </div>
        <div
          className="fixed inset-0 z-50 overflow-auto"
          style={{ background: "var(--shell)" }}
        >
          {screen}
        </div>
      </>
    );
  return screen;
}
