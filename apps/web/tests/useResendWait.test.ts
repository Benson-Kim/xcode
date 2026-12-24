import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useResendWait } from "../components/auth/useResendWait";

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
});
afterEach(() => {
  vi.useRealTimers();
});

it("holds a new code back for the whole minute the server waits", () => {
  const { result } = renderHook(() => useResendWait());
  act(() => result.current.restart());
  expect(result.current.left).toBe(60);
  act(() => vi.advanceTimersByTime(59_500));
  expect(result.current.left).toBe(1);
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.left).toBe(0);
});

it("offers a new code within half a second of the minute when another was sent meanwhile", () => {
  const { result } = renderHook(() => useResendWait());
  act(() => result.current.restart());
  act(() => vi.advanceTimersByTime(100));
  act(() => result.current.restart());
  act(() => vi.advanceTimersByTime(60_000));
  expect(result.current.left).toBe(1);
  act(() => vi.advanceTimersByTime(500));
  expect(result.current.left).toBe(0);
});
