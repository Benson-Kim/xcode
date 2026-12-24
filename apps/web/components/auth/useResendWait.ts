import { useCallback, useEffect, useState } from "react";

// The server sends no second code within a minute (identity.code_caps).
const WAIT_SECONDS = 60;

// The seconds until another code may be asked for: a minute from when the last one was sent, or until a given time.
export function useResendWait() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = left > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [waiting]);

  const waitUntil = useCallback((time: number) => {
    setNow(Date.now());
    setUntil(time);
  }, []);
  const restart = useCallback(
    (sentAt = Date.now()) => waitUntil(sentAt + WAIT_SECONDS * 1000),
    [waitUntil],
  );
  const clear = useCallback(() => setUntil(0), []);
  return { left, restart, waitUntil, clear };
}
