/**
 * `npm run load-test` (E10-T03): virtual users who each log sets in a session
 * of their own and open pages in between, then p50/p95/max of every kind of
 * request, and exit code 1 if logging a set takes over 300 ms at the p95.
 * docs/performance.md → On the server says how to run it against a deployment.
 * It writes sessions (cancelled at the end): never use a real user's account.
 *
 * Usage: node scripts/load-test.mts [url] [--users 20] [--seconds 60] [--pause 3]
 */
import { parseArgs } from "node:util";

import { z } from "zod";

import { runLoadTest } from "./load/run-load-test.mts";
import { summarizeMeasurements } from "./load/summarize.mts";
import { LOG_SET_KIND } from "./load/virtual-user.mts";

const DEFAULT_URL = "http://localhost:8000";
const MAXIMUM_LOG_SET_P95_MS = 300;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    users: { type: "string", default: "20" },
    seconds: { type: "string", default: "60" },
    pause: { type: "string", default: "3" },
  },
});

try {
  const { url, users, seconds, pause } = z
    .object({
      url: z.url(),
      users: z.coerce.number().int().positive(),
      seconds: z.coerce.number().positive(),
      pause: z.coerce.number().nonnegative(),
    })
    .parse({ url: positionals[0] ?? DEFAULT_URL, ...values });

  console.log(`${users} users for ${seconds} s at ${url}\n`);
  const measurements = await runLoadTest({
    baseUrl: url,
    userCount: users,
    durationMs: seconds * 1000,
    pauseMs: pause * 1000,
    sessionCookie: process.env.LOAD_TEST_SESSION_COOKIE,
  });

  const summaries = summarizeMeasurements(measurements);
  for (const { kind, count, p50, p95, max } of summaries) {
    console.log(
      `${kind.padEnd(20)} ${String(count).padStart(6)}×  p50 ${formatMs(p50)}  p95 ${formatMs(p95)}  max ${formatMs(max)}`,
    );
  }
  console.log(
    `\n${(measurements.length / seconds).toFixed(1)} requests a second`,
  );

  const logSet = summaries.find(({ kind }) => kind === LOG_SET_KIND);
  if (logSet === undefined || logSet.p95 > MAXIMUM_LOG_SET_P95_MS) {
    console.error(
      `\nLogging a set has to take under ${MAXIMUM_LOG_SET_P95_MS} ms at the p95.`,
    );
    process.exitCode = 1;
  }
} catch (error) {
  // `fetch` only says why in the cause ("connect ECONNREFUSED …").
  const reason = error instanceof Error ? (error.cause ?? error) : error;
  console.error(`ERROR: ${reason instanceof Error ? reason.message : reason}`);
  process.exitCode = 2;
}

function formatMs(durationMs: number): string {
  return `${durationMs.toFixed(0)} ms`.padStart(8);
}
