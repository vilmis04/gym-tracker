import { LIVE_UPDATES_CHECK, SMOKE_CHECKS } from "./checks.mts";

import type { SmokeResult, SmokeSite } from "./smoke.types.mts";

/** Runs every check, also after one failed; an unanswered request fails its check. */
export function runSmokeChecks(site: SmokeSite): Promise<SmokeResult[]> {
  const checks =
    site.liveUpdatesOrigin === undefined
      ? SMOKE_CHECKS
      : [...SMOKE_CHECKS, LIVE_UPDATES_CHECK];
  return Promise.all(
    checks.map(async ({ name, findProblems }) => {
      try {
        return { name, problems: await findProblems(site) };
      } catch (error) {
        return { name, problems: [describeError(error)] };
      }
    }),
  );
}

const describeError = (error: unknown) => {
  // `fetch` only says why in the cause ("certificate has expired").
  const reason = error instanceof Error ? (error.cause ?? error) : error;
  return reason instanceof Error ? reason.message : String(reason);
};
