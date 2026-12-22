/** What to tell Sentry, kept until its SDK has loaded. */
export type ErrorReport =
  | { kind: "message"; message: string }
  | { kind: "exception"; error: unknown }
  | {
      kind: "uncaught";
      error: unknown;
      source: "onerror" | "onunhandledrejection";
    };
