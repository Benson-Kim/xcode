import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AuthError } from "@xcode/shared/auth";

import { AuthPanel } from "../components/AuthPanel";
import { authApi, readDevice } from "../lib/api";
import { retryTime, retryWords } from "../lib/codeStep";
import { readSession, restoreSession } from "../lib/session";
import { appearanceFixture } from "./fixtures";

vi.mock("../lib/api", () => ({ authApi: vi.fn(), readDevice: vi.fn() }));
vi.mock("../lib/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/session")>()),
  restoreSession: vi.fn(),
  readSession: vi.fn(),
}));

const session = {
  userId: "me",
  firstName: "Antony",
  lastName: "Maina",
  role: "Owner",
  permissions: [],
};

beforeEach(() => {
  window.sessionStorage.clear();
  vi.mocked(authApi).mockReset();
  vi.mocked(readDevice).mockReset();
  vi.mocked(readDevice).mockResolvedValue({ trusted: false });
  vi.mocked(restoreSession).mockResolvedValue(false);
  vi.mocked(readSession).mockResolvedValue(session);
  vi.stubGlobal("fetch", stubApp());
});

afterEach(() => vi.useRealTimers());

// The app behind the sign-in: the session, the appearance (with the idle limit given) and empty lists.
function stubApp(idleUnlockSeconds?: number) {
  return vi.fn(async (input: string) => {
    const body = input.includes("/auth/session")
      ? session
      : input.includes("appearance")
        ? { ...appearanceFixture("2026-10-12"), idleUnlockSeconds }
        : input.includes("trusted-devices")
          ? []
          : { items: [], pageNumber: 1, pageSize: 100, total: 0 };
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

async function renderPanel() {
  render(<AuthPanel />);
  await screen.findByRole("heading", { name: "Sign in" });
}

const GREETING = /^Good (morning|afternoon|evening), Antony$/;

const refused = (status: string, httpStatus: number, extra = {}) =>
  new AuthError({ status, ...extra } as never, httpStatus);

function typeNumber(value = "0733 520 614") {
  fireEvent.change(screen.getByLabelText("Mobile number"), {
    target: { value },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

it("asks for the mobile number alone, then the PIN, which submits itself on the fourth digit", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockResolvedValueOnce({ status: "authenticated" });
  await renderPanel();
  expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
  typeNumber();
  expect(await screen.findByLabelText("PIN")).toBeInTheDocument();
  expect(authApi).toHaveBeenCalledWith("start", { phoneNumber: "0733520614" });
  // On a device that is not trusted the PIN step shows the number only, never a name.
  expect(screen.getByText("0733 520 614")).toBeInTheDocument();
  expect(screen.queryByText("Antony Maina")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "482" } });
  expect(authApi).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "4826" } });
  await waitFor(() =>
    expect(authApi).toHaveBeenLastCalledWith("pin", {
      phoneNumber: "0733520614",
      pin: "4826",
    }),
  );
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
});

it("refuses a number that is not ten digits before asking the server", async () => {
  await renderPanel();
  typeNumber("0733");
  expect(
    await screen.findByText("Enter your 10 digit mobile number."),
  ).toBeInTheDocument();
  expect(authApi).not.toHaveBeenCalled();
});

it("says a wrong PIN with the tries left, then that the PIN is locked, with Reset PIN as the only way on", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockRejectedValueOnce(
      refused("authentication_failed", 401, { triesLeft: 1 }),
    )
    .mockRejectedValueOnce(
      refused("pin_locked", 423, { maskedEmail: "a•••y@example.com" }),
    )
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "pin_reset",
      maskedEmail: "a•••y@example.com",
    });
  await renderPanel();
  typeNumber();
  const pin = await screen.findByLabelText("PIN");
  fireEvent.change(pin, { target: { value: "1111" } });
  expect(await screen.findByText("Wrong PIN. 1 try left.")).toBeInTheDocument();
  expect(document.querySelector(".sibx")).toHaveClass("wrong");
  expect(screen.getByLabelText("PIN")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "2222" } });
  expect(
    await screen.findByRole("heading", { name: "PIN locked" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Five wrong tries. Reset it with a code sent to a•••y@example.com.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Forgot PIN" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset PIN" }));
  expect(
    await screen.findByRole("heading", { name: "Reset PIN" }),
  ).toBeInTheDocument();
  expect(authApi).toHaveBeenLastCalledWith("pin/forgot", {
    phoneNumber: "0733520614",
  });
  expect(screen.getByText("Code sent to")).toBeInTheDocument();
  expect(screen.getByText("a•••y@example.com")).toBeInTheDocument();
});

it("confirms a new device with a code, ticks Remember this computer by default, and the code submits on the sixth digit", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "new_device",
      maskedEmail: "m•••a@zurigenesis.co.ke",
    })
    .mockResolvedValueOnce({ status: "authenticated" });
  await renderPanel();
  typeNumber();
  fireEvent.change(await screen.findByLabelText("PIN"), {
    target: { value: "4826" },
  });
  expect(
    await screen.findByRole("heading", { name: "Confirm this computer" }),
  ).toBeInTheDocument();
  expect(screen.getByText("m•••a@zurigenesis.co.ke")).toBeInTheDocument();
  expect(screen.getByLabelText("Remember this computer")).toBeChecked();
  fireEvent.change(screen.getByLabelText("6 digit code"), {
    target: { value: "123456" },
  });
  await waitFor(() =>
    expect(authApi).toHaveBeenLastCalledWith("code", {
      phoneNumber: "0733520614",
      purpose: "new_device",
      code: "123456",
      trustDevice: true,
    }),
  );
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
});

it("takes a first sign in through a code to choosing a PIN, checked on screen before it is sent", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "first_setup",
      maskedEmail: "m•••y@zurigenesis.co.ke",
    })
    .mockResolvedValueOnce({ status: "code_verified" })
    .mockRejectedValueOnce(refused("invalid_pin", 400, { pinProblem: "weak" }))
    .mockResolvedValueOnce({ status: "authenticated" });
  await renderPanel();
  typeNumber("0705337482");
  expect(
    await screen.findByRole("heading", { name: "First sign in" }),
  ).toBeInTheDocument();
  expect(document.querySelector("[aria-current=step]")).toHaveTextContent(
    "Code",
  );
  fireEvent.change(screen.getByLabelText("6 digit code"), {
    target: { value: "654321" },
  });
  expect(
    await screen.findByRole("heading", { name: "Choose your PIN" }),
  ).toBeInTheDocument();
  expect(document.querySelector("[aria-current=step]")).toHaveTextContent(
    "PIN",
  );
  fireEvent.change(screen.getByLabelText("PIN"), {
    target: { value: "1234" },
  });
  fireEvent.change(screen.getByLabelText("Repeat PIN"), {
    target: { value: "1235" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save and sign in" }));
  expect(
    await screen.findByText("The two PINs do not match."),
  ).toBeInTheDocument();
  expect(authApi).toHaveBeenCalledTimes(2);
  fireEvent.change(screen.getByLabelText("Repeat PIN"), {
    target: { value: "1234" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save and sign in" }));
  expect(
    await screen.findByText("Choose a PIN that is harder to guess."),
  ).toBeInTheDocument();
  expect(authApi).toHaveBeenLastCalledWith("pin/new", {
    phoneNumber: "0705337482",
    purpose: "first_setup",
    code: "654321",
    pin: "1234",
    trustDevice: true,
  });
  fireEvent.change(screen.getByLabelText("PIN"), {
    target: { value: "4826" },
  });
  fireEvent.change(screen.getByLabelText("Repeat PIN"), {
    target: { value: "4826" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save and sign in" }));
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
});

it("says when a wrong code was the last try and a new one has been sent, and sends a new code once the wait is over", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    vi.mocked(authApi)
      .mockResolvedValueOnce({
        status: "verification_required",
        purpose: "first_setup",
      })
      .mockResolvedValueOnce({ status: "code_resent" })
      .mockResolvedValueOnce({ status: "verification_required" });
    await renderPanel();
    typeNumber();
    fireEvent.change(await screen.findByLabelText("6 digit code"), {
      target: { value: "000000" },
    });
    expect(
      await screen.findByText("Wrong code. A new code has been sent."),
    ).toBeInTheDocument();
    const wait = screen.getByRole("button", {
      name: /^New code in (1:00|0:5\d)$/,
    });
    expect(wait).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    await waitFor(() =>
      expect(authApi).toHaveBeenLastCalledWith("code/resend", {
        phoneNumber: "0733520614",
        purpose: "first_setup",
      }),
    );
    expect(
      await screen.findByText(
        "Check your email. If no new code arrives, use the last one or try again later.",
      ),
    ).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it("starts at the PIN with the person's name on a trusted device, and returns there after sign out", async () => {
  vi.mocked(readDevice).mockResolvedValue({
    trusted: true,
    phoneNumber: "0733520614",
    firstName: "Antony",
    lastName: "Maina",
    role: "Owner",
  });
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "authenticated" })
    .mockResolvedValueOnce({ status: "signed_out" });
  render(<AuthPanel />);
  expect(
    await screen.findByRole("heading", { name: GREETING }),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("Mobile number")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "4826" } });
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(authApi).toHaveBeenCalledWith("pin", {
    phoneNumber: "0733520614",
    pin: "4826",
  });
  fireEvent.click(screen.getByRole("button", { name: "Antony Maina" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
  expect(await screen.findByLabelText("PIN")).toBeInTheDocument();
  expect(
    within(document.querySelector(".signin")!).getByText(GREETING),
  ).toBeInTheDocument();
});

it("forgets the name once the server asks a trusted device for a code again", async () => {
  vi.mocked(readDevice).mockResolvedValue({
    trusted: true,
    phoneNumber: "0733520614",
    firstName: "Antony",
    lastName: "Maina",
    role: "Owner",
  });
  vi.mocked(authApi).mockResolvedValueOnce({
    status: "verification_required",
    purpose: "new_device",
    maskedEmail: "m•••a@zurigenesis.co.ke",
  });
  render(<AuthPanel />);
  fireEvent.change(await screen.findByLabelText("PIN"), {
    target: { value: "4826" },
  });
  expect(
    await screen.findByRole("heading", { name: "Confirm this computer" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(await screen.findByLabelText("Mobile number")).toBeInTheDocument();
});

it("blocks a refused number at the number step", async () => {
  vi.mocked(authApi).mockRejectedValueOnce(refused("blocked", 403));
  await renderPanel();
  typeNumber();
  expect(
    await screen.findByText("This number is blocked. Speak to the office."),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Mobile number")).toBeInTheDocument();
});

it("tells a number nobody holds to ask the office, and stays at the number", async () => {
  vi.mocked(authApi).mockRejectedValueOnce(refused("not_registered", 404));
  await renderPanel();
  typeNumber();
  expect(
    await screen.findByText("This number is not registered. Ask the office."),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Mobile number")).toHaveValue("0733 520 614");
});

it("clears the PIN when the service cannot be reached, so typing it again retries", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce({ status: "authenticated" });
  await renderPanel();
  typeNumber();
  const typePin = async () =>
    fireEvent.change(await screen.findByLabelText("PIN"), {
      target: { value: "4826" },
    });
  await typePin();
  expect(
    await screen.findByText("Could not reach the service. Please try again."),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("PIN")).toHaveValue("");
  expect(document.querySelector(".sibx")).not.toHaveClass("wrong");
  await typePin();
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
});

it("asks for the PIN again after a while without activity, keeping the app underneath", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    vi.mocked(restoreSession).mockResolvedValue(true);
    vi.mocked(readDevice).mockResolvedValue({
      trusted: true,
      phoneNumber: "0733520614",
      firstName: "Antony",
      lastName: "Maina",
      role: "Owner",
    });
    vi.stubGlobal("fetch", stubApp(60));
    vi.mocked(authApi).mockResolvedValueOnce({ status: "authenticated" });
    render(<AuthPanel />);
    expect(
      await screen.findByRole("heading", { name: "Dashboard" }),
    ).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(await screen.findByLabelText("PIN")).toBeInTheDocument();
    expect(
      within(document.querySelector(".signin")!).getByText(GREETING),
    ).toBeInTheDocument();
    // The app is still there, inert, under the PIN screen.
    expect(
      screen.getByRole("heading", { name: "Dashboard", hidden: true }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("PIN"), {
      target: { value: "4826" },
    });
    await waitFor(() =>
      expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument(),
    );
    expect(authApi).toHaveBeenLastCalledWith("pin", {
      phoneNumber: "0733520614",
      pin: "4826",
    });
  } finally {
    vi.useRealTimers();
  }
});

it("picks the session back up after a page refresh", async () => {
  vi.mocked(restoreSession).mockResolvedValue(true);
  render(<AuthPanel />);
  expect(
    await screen.findByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(authApi).not.toHaveBeenCalled();
});

it("returns to sign-in when the session can no longer be refreshed", async () => {
  vi.mocked(restoreSession).mockResolvedValue(true);
  render(<AuthPanel />);
  await screen.findByRole("heading", { name: "Dashboard" });
  act(() => {
    window.dispatchEvent(new Event("xcode:session-expired"));
  });
  expect(
    await screen.findByText("Your session has ended. Sign in again."),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Mobile number")).toBeInTheDocument();
});

it("points to the invitation email when the number's first-setup code is in it", async () => {
  vi.mocked(authApi).mockResolvedValueOnce({
    status: "verification_required",
    purpose: "first_setup",
    maskedEmail: "a•••n@example.com",
    invitation: true,
  });
  await renderPanel();
  typeNumber();
  expect(
    await screen.findByText(/Use the code in your XCODE invitation email/),
  ).toBeTruthy();
  expect(screen.queryByText(/Code sent to/)).toBeNull();
});

const SAVED = "xcode.code-step";

async function openReset() {
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "pin_reset",
      maskedEmail: "a•••y@example.com",
    });
  const page = render(<AuthPanel />);
  await screen.findByRole("heading", { name: "Sign in" });
  typeNumber();
  fireEvent.click(await screen.findByRole("button", { name: "Forgot PIN" }));
  await screen.findByRole("heading", { name: "Reset PIN" });
  return page;
}

function sentAgo(milliseconds: number) {
  const saved = JSON.parse(window.sessionStorage.getItem(SAVED)!);
  window.sessionStorage.setItem(
    SAVED,
    JSON.stringify({ ...saved, sentAt: Date.now() - milliseconds }),
  );
}

it("stays on the code screen after a page refresh, with the wait running on and no other code asked for", async () => {
  const page = await openReset();
  expect(window.sessionStorage.getItem(SAVED)).not.toMatch(/"(code|pin)"/);
  page.unmount();
  sentAgo(30_000);
  vi.mocked(authApi).mockClear();
  render(<AuthPanel />);
  expect(
    await screen.findByRole("heading", { name: "Reset PIN" }),
  ).toBeInTheDocument();
  expect(screen.getByText("a•••y@example.com")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /^New code in 0:(2\d|30)$/ }),
  ).toBeDisabled();
  expect(authApi).not.toHaveBeenCalled();
  vi.mocked(authApi).mockResolvedValueOnce({ status: "code_verified" });
  fireEvent.change(screen.getByLabelText("6 digit code"), {
    target: { value: "123456" },
  });
  expect(
    await screen.findByRole("heading", { name: "New PIN" }),
  ).toBeInTheDocument();
  expect(authApi).toHaveBeenLastCalledWith(
    "code",
    expect.objectContaining({
      phoneNumber: "0733520614",
      purpose: "pin_reset",
    }),
  );
});

it("starts again after a refresh once the code has run out", async () => {
  const page = await openReset();
  page.unmount();
  sentAgo(10 * 60 * 1000);
  await renderPanel();
  expect(window.sessionStorage.getItem(SAVED)).toBeNull();
});

it("starts again after a refresh once the person has gone back", async () => {
  const page = await openReset();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(window.sessionStorage.getItem(SAVED)).toBeNull();
  page.unmount();
  await renderPanel();
});

it("forgets the code screen once signed in", async () => {
  vi.mocked(authApi)
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "new_device",
      maskedEmail: "a•••y@example.com",
    })
    .mockResolvedValueOnce({ status: "authenticated" });
  await renderPanel();
  typeNumber();
  fireEvent.change(await screen.findByLabelText("6 digit code"), {
    target: { value: "123456" },
  });
  await screen.findByRole("heading", { name: "Dashboard" });
  expect(window.sessionStorage.getItem(SAVED)).toBeNull();
});

it("never pairs the remembered person with another number's code after a refresh", async () => {
  vi.mocked(readDevice).mockResolvedValue({
    trusted: true,
    phoneNumber: "0711000111",
    firstName: "Antony",
    lastName: "Maina",
    role: "Owner",
  } as never);
  window.sessionStorage.setItem(
    SAVED,
    JSON.stringify({
      phone: "0733520614",
      known: false,
      purpose: "pin_reset",
      maskedEmail: "b•••n@example.com",
      inInvitation: false,
      sentAt: Date.now(),
      retryAt: null,
    }),
  );
  render(<AuthPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "Back" }));
  expect(screen.getByLabelText("Mobile number")).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: GREETING }),
  ).not.toBeInTheDocument();
});

it("ignores a stored code screen it cannot read", async () => {
  window.sessionStorage.setItem(SAVED, "{not json");
  await renderPanel();
  expect(window.sessionStorage.getItem(SAVED)).toBeNull();
});

const clockIn = (seconds: number) =>
  retryWords(retryTime(seconds, Date.now())!);

it("says no code was sent and when to try again once too many were asked for, and keeps saying so after a refresh", async () => {
  vi.setSystemTime(new Date(2026, 11, 24, 10, 0, 10));
  vi.mocked(authApi)
    .mockResolvedValueOnce({ status: "pin_required" })
    .mockResolvedValueOnce({
      status: "verification_required",
      purpose: "pin_reset",
      maskedEmail: "a•••y@example.com",
      retryAfterSeconds: 1500,
    });
  const page = render(<AuthPanel />);
  await screen.findByRole("heading", { name: "Sign in" });
  typeNumber();
  fireEvent.click(await screen.findByRole("button", { name: "Forgot PIN" }));
  const shown = async () => {
    expect(
      await screen.findByText("No new code was sent to"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Code sent to")).not.toBeInTheDocument();
    expect(screen.queryByText("Expires in 10 minutes")).not.toBeInTheDocument();
    expect(screen.getByText(`Try again at ${clockIn(1500)}`)).toBeVisible();
    expect(
      screen.getByRole("button", { name: `New code at ${clockIn(1500)}` }),
    ).toBeDisabled();
  };
  await shown();
  page.unmount();
  render(<AuthPanel />);
  await shown();
});

it("says a third wrong code brought no new one past the limit", async () => {
  vi.setSystemTime(new Date(2026, 11, 24, 10, 0, 10));
  await openReset();
  vi.mocked(authApi).mockResolvedValueOnce({
    status: "code_resent",
    purpose: "pin_reset",
    retryAfterSeconds: 1500,
  });
  fireEvent.change(screen.getByLabelText("6 digit code"), {
    target: { value: "000000" },
  });
  expect(
    await screen.findByText(
      `Wrong code. No new code was sent. Try again at ${clockIn(1500)}.`,
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("a•••y@example.com")).toBeInTheDocument();
});

it("asks for a fresh reset once the wait is over", async () => {
  await openReset();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    vi.mocked(authApi)
      .mockResolvedValueOnce({
        status: "code_resent",
        purpose: "pin_reset",
        retryAfterSeconds: 1500,
      })
      .mockResolvedValueOnce({
        status: "verification_required",
        purpose: "pin_reset",
        maskedEmail: "a•••y@example.com",
      });
    fireEvent.change(screen.getByLabelText("6 digit code"), {
      target: { value: "000000" },
    });
    await screen.findByText("No new code was sent to");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_561_000);
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Send a new code" }),
    );
    expect(await screen.findByText("Code sent to")).toBeInTheDocument();
    expect(authApi).toHaveBeenLastCalledWith("pin/forgot", {
      phoneNumber: "0733520614",
    });
  } finally {
    vi.useRealTimers();
  }
});

it("asks for the PIN again for a new-device code that ran out", async () => {
  vi.mocked(authApi).mockResolvedValueOnce({
    status: "verification_required",
    purpose: "new_device",
    maskedEmail: "a•••y@example.com",
  });
  await renderPanel();
  typeNumber();
  await screen.findByLabelText("6 digit code");
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60_000 + 1000);
    });
    vi.mocked(authApi).mockClear();
    fireEvent.click(
      await screen.findByRole("button", { name: "Send a new code" }),
    );
    expect(
      await screen.findByText("Enter your PIN to get a new code."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("PIN")).toBeInTheDocument();
    expect(authApi).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("names the day when the next code is only possible tomorrow", () => {
  const evening = new Date(2026, 11, 24, 22, 0, 30).getTime();
  const soon = retryTime(600, evening)!;
  expect(retryWords(soon, evening)).toBe("22:11");
  const later = retryTime(3 * 3600, evening)!;
  expect(retryWords(later, evening)).toBe("01:01 tomorrow");
  expect(retryTime(null)).toBeNull();
});
