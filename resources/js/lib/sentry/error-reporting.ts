import type { SentryConfig } from "@/lib/inertia/shared-props.types";
import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { runWhenIdle } from "@/lib/lazy/run-when-idle";

import type { ErrorReport } from "./sentry.types";

/**
 * Error tracking without its SDK (28 kB) in the way of the first page
 * (E10-T03): `watchForEarlyErrors()` listens from the start, reports wait
 * here, and `startErrorTracking()` loads Sentry once the page rests, or at
 * once when there is something to report, and hands over what waited.
 */
export function watchForEarlyErrors() {
  window.addEventListener("error", reportUncaughtError);
  window.addEventListener("unhandledrejection", reportUnhandledRejection);
}

/** Starts Sentry when the server gives a DSN; without one, reports are dropped. */
export function startErrorTracking(sentryConfig: SentryConfig) {
  if (sentryConfig.dsn === "") {
    waitingReports = null;
    stopWatching();
    return;
  }
  if (config !== null) return;
  config = sentryConfig;
  if (waitingReports !== null && waitingReports.length > 0) {
    void handOver();
    return;
  }
  runWhenIdle(() => void handOver());
}

export function reportError(error: unknown) {
  report({ kind: "exception", error });
}

export function reportMessage(message: string) {
  report({ kind: "message", message });
}

const sentryClient = createLazyModule(() => import("./sentry-client"));

// Enough for the first seconds of a page that fails in a loop.
const MAX_WAITING_REPORTS = 20;
let waitingReports: ErrorReport[] | null = [];
let config: SentryConfig | null = null;
let isStarted = false;

const report = (errorReport: ErrorReport) => {
  if (isStarted) {
    sentryClient.get()?.sendReport(errorReport);
    return;
  }
  if (waitingReports === null || waitingReports.length >= MAX_WAITING_REPORTS)
    return;
  waitingReports.push(errorReport);
  void handOver();
};

const handOver = async () => {
  if (config === null || isStarted) return;
  try {
    const { startSentry, sendReport } = await sentryClient.load();
    // A second caller waited for the same module.
    if (isStarted) return;
    startSentry(config);
    isStarted = true;
    stopWatching();
    for (const waitingReport of waitingReports ?? []) sendReport(waitingReport);
    waitingReports = null;
  } catch {
    // Offline: the next report tries again.
  }
};

const stopWatching = () => {
  window.removeEventListener("error", reportUncaughtError);
  window.removeEventListener("unhandledrejection", reportUnhandledRejection);
};

const reportUncaughtError = (event: ErrorEvent) =>
  report({
    kind: "uncaught",
    error: event.error ?? event.message,
    source: "onerror",
  });

const reportUnhandledRejection = (event: PromiseRejectionEvent) =>
  report({
    kind: "uncaught",
    error: event.reason,
    source: "onunhandledrejection",
  });
