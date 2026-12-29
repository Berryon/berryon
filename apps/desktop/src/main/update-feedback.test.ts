import { expect, it, vi } from "vitest";
import { createUpdateFeedback } from "./update-feedback";

function setup() {
  const host = { send: vi.fn(), notify: vi.fn() };
  return { host, feedback: createUpdateFeedback(host) };
}

it("stays quiet during automatic checks and keeps the last status for a late window", () => {
  const { host, feedback } = setup();
  expect(feedback.latest()).toBeNull();
  feedback.receive({ status: "error", message: "offline" });
  feedback.receive({ status: "downloaded", version: "1.1.0" });
  expect(host.notify).not.toHaveBeenCalled();
  expect(host.send).toHaveBeenCalledTimes(2);
  expect(feedback.latest()).toEqual({ status: "downloaded", version: "1.1.0" });
});

it.each([
  [{ status: "not-available" as const }, /up to date/],
  [{ status: "error" as const, message: "404" }, /could not check/],
  [{ status: "available" as const, version: "1.1.0" }, /downloading/],
])("answers a manual check once for %o", (event, message) => {
  const { host, feedback } = setup();
  feedback.requested();
  feedback.receive({ status: "checking" });
  expect(host.notify).not.toHaveBeenCalled();
  feedback.receive(event);
  feedback.receive(event);
  expect(host.notify).toHaveBeenCalledTimes(1);
  expect(host.notify).toHaveBeenCalledWith(expect.stringMatching(message));
});

it.each([
  [{ status: "downloaded" as const, version: "1.1.0" }, /ready to install/],
  [{ status: "downloading" as const, progress: 40 }, /downloading/],
])("does not check again after %o", (event, message) => {
  const { host, feedback } = setup();
  feedback.receive(event);
  expect(feedback.requested()).toBe(false);
  expect(host.notify).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(message));
});
