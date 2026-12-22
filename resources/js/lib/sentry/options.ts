import type { SentryConfig } from "@/lib/inertia/shared-props.types";

import { scrubBreadcrumb, scrubEvent } from "./scrub";

import type * as Sentry from "@sentry/react";

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;

/**
 * The browser's `Sentry.init()` options (E01-T07), from the server's
 * `sentry` shared prop: called only when its DSN is set, so CI and local
 * dev run without Sentry. `release` is the running version (`APP_VERSION`,
 * the commit SHA, which `/api/health` also reports).
 */
export function sentryOptions({
  dsn,
  environment,
  release,
}: SentryConfig): SentryOptions {
  return {
    dsn,
    // Collect as little as possible (the SDK's defaults collect everything):
    // no user info/IP, cookies, bodies, query strings, SQL values or local
    // variables; only a few harmless request headers. `beforeSend` scrubs
    // whatever remains (emails, tokens).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: {
          allow: ["accept-language", "content-type", "referer", "user-agent"],
        },
        response: false,
      },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    // Errors only for now; performance tracing and session replay are off
    // (replay would record user data). Counting sessions, on by default,
    // gives Sentry's crash-free rate, a success metric.
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
    ...(environment && { environment }),
    ...(release && { release }),
  };
}
