import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SentryConfig } from "@/lib/inertia/shared-props.types";

import type * as ErrorReporting from "./error-reporting";

const { sendReport, startSentry } = vi.hoisted(() => ({
  sendReport: vi.fn(),
  startSentry: vi.fn(),
}));

vi.mock("./sentry-client", () => ({ sendReport, startSentry }));

const CONFIG: SentryConfig = {
  dsn: "https://public@sentry.example.com/1",
  environment: "test",
  release: "abc",
};

describe("error reporting", () => {
  // It keeps its state for the page's life: a fresh copy for every test.
  let reporting: typeof ErrorReporting;

  // Vitest fails a run on an error event nobody listens to.
  const handleError = () => {};

  beforeEach(async () => {
    window.addEventListener("error", handleError);
    vi.resetModules();
    reporting = await import("./error-reporting");
  });

  afterEach(() => {
    reporting.startErrorTracking({ ...CONFIG, dsn: "" });
    window.removeEventListener("error", handleError);
  });

  const dispatchErrors = () => {
    window.dispatchEvent(
      new ErrorEvent("error", { error: new Error("early") }),
    );
    const rejection = Object.assign(new Event("unhandledrejection"), {
      reason: new Error("rejected"),
    });
    window.dispatchEvent(rejection);
  };

  it("hands over what failed before Sentry had loaded, as uncaught", async () => {
    reporting.watchForEarlyErrors();
    dispatchErrors();
    reporting.reportMessage("Unexpected 500");

    expect(startSentry).not.toHaveBeenCalled();
    reporting.startErrorTracking(CONFIG);

    await vi.waitFor(() => expect(sendReport).toHaveBeenCalledTimes(3));
    expect(startSentry).toHaveBeenCalledExactlyOnceWith(CONFIG);
    expect(sendReport.mock.calls).toEqual([
      [{ kind: "uncaught", error: new Error("early"), source: "onerror" }],
      [
        {
          kind: "uncaught",
          error: new Error("rejected"),
          source: "onunhandledrejection",
        },
      ],
      [{ kind: "message", message: "Unexpected 500" }],
    ]);
  });

  it("leaves uncaught errors to Sentry once it has started, and sends reports straight away", async () => {
    reporting.watchForEarlyErrors();
    reporting.startErrorTracking(CONFIG);
    reporting.reportError(new Error("first"));
    await vi.waitFor(() => expect(sendReport).toHaveBeenCalledOnce());

    dispatchErrors();
    reporting.reportError(new Error("second"));

    expect(sendReport).toHaveBeenCalledTimes(2);
    expect(sendReport).toHaveBeenLastCalledWith({
      kind: "exception",
      error: new Error("second"),
    });
  });

  it("drops reports and stops listening without a DSN", async () => {
    reporting.watchForEarlyErrors();
    dispatchErrors();
    reporting.startErrorTracking({ ...CONFIG, dsn: "" });
    dispatchErrors();
    reporting.reportError(new Error("later"));
    await vi.dynamicImportSettled();

    expect(startSentry).not.toHaveBeenCalled();
    expect(sendReport).not.toHaveBeenCalled();
  });
});
