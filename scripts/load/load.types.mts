export interface LoadTestOptions {
  baseUrl: string;
  /** How many people train at the same time. */
  userCount: number;
  durationMs: number;
  /** Between two sets of one person. */
  pauseMs: number;
  /**
   * The session cookie of a signed-in browser, which every virtual user
   * shares; without one each signs in as a demo lifter (`/dev/sign-in`,
   * local only).
   */
  sessionCookie?: string | undefined;
}

export interface AppRequest {
  method: "GET" | "POST";
  path: string;
  body?: Record<string, unknown> | undefined;
}

export interface AppResponse {
  status: number;
  text: string;
  /** Until the whole answer was there. */
  durationMs: number;
}

/** One timed request, by what it does ("log a set", "session page"). */
export interface Measurement {
  kind: string;
  durationMs: number;
}

export interface MeasurementSummary {
  kind: string;
  count: number;
  p50: number;
  p95: number;
  max: number;
}
