/**
 * `npm run smoke-check -- https://gym.example.com` (E10-T07): checks what
 * anyone can see of a deployment without signing in, and exits with 1 when
 * something is wrong. It only reads. docs/launch-checklist.md says when to run
 * it and what to try by hand besides.
 *
 * Usage: node scripts/smoke-check.mts <url> [--version <commit>] [--live-updates <url>]
 */
import { parseArgs } from "node:util";

import { z } from "zod";

import { runSmokeChecks } from "./smoke/run-smoke-checks.mts";

const USAGE =
  "Usage: npm run smoke-check -- <url> [--version <commit>] [--live-updates <url>]";

const originSchema = z.url().transform((url) => new URL(url).origin);

const readOptions = () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      version: { type: "string" },
      "live-updates": { type: "string" },
    },
  });
  return z
    .object({
      origin: originSchema,
      expectedVersion: z.string().min(1).optional(),
      liveUpdatesOrigin: originSchema.optional(),
    })
    .parse({
      origin: positionals[0],
      expectedVersion: values.version,
      liveUpdatesOrigin: values["live-updates"],
    });
};

const parseOptions = () => {
  try {
    return readOptions();
  } catch {
    console.error(USAGE);
    process.exit(2);
  }
};

const options = parseOptions();
const results = await runSmokeChecks({ ...options, fetchPage: fetch });

console.log(`${options.origin}\n`);
for (const { name, problems } of results) {
  console.log(`${problems.length === 0 ? "ok  " : "FAIL"}  ${name}`);
  for (const problem of problems) console.log(`      ${problem}`);
}
if (options.liveUpdatesOrigin === undefined) {
  console.log("\nLive updates weren't checked: add --live-updates <url>.");
}
if (results.some(({ problems }) => problems.length > 0)) process.exitCode = 1;
