import {
  captureException,
  captureMessage,
  init,
  isInitialized,
} from "@sentry/react";

import type { SentryConfig } from "@/lib/inertia/shared-props.types";

import { sentryOptions } from "./options";

import type { ErrorReport } from "./sentry.types";

/** The SDK behind `./error-reporting`, which loads it once the page has. */
export function startSentry(config: SentryConfig) {
  if (!isInitialized()) init(sentryOptions(config));
}

export function sendReport(report: ErrorReport) {
  switch (report.kind) {
    case "message":
      captureMessage(report.message);
      return;
    case "exception":
      captureException(report.error);
      return;
    case "uncaught":
      // As the SDK's own global handlers mark what nobody caught.
      captureException(report.error, {
        mechanism: { type: report.source, handled: false },
      });
  }
}
