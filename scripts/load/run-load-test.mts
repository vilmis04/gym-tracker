import { AppClient } from "./app-client.mts";
import { trainUntil } from "./virtual-user.mts";

import type { LoadTestOptions, Measurement } from "./load.types.mts";

/**
 * Lets `userCount` virtual users train at the same time. A request that
 * fails fails the test.
 */
export async function runLoadTest({
  baseUrl,
  userCount,
  durationMs,
  pauseMs,
  sessionCookie,
}: LoadTestOptions): Promise<Measurement[]> {
  const measurements: Measurement[] = [];
  const clients = await Promise.all(
    Array.from({ length: userCount }, (_, index) =>
      signIn({ baseUrl, sessionCookie, index }),
    ),
  );

  const endsAt = performance.now() + durationMs;
  const results = await Promise.allSettled(
    clients.map((client) =>
      trainUntil({
        client,
        endsAt,
        pauseMs,
        onMeasured: (measurement) => measurements.push(measurement),
      }),
    ),
  );
  // Only once every session is cancelled again.
  for (const result of results) {
    if (result.status === "rejected") throw result.reason;
  }
  return measurements;
}

const DEMO_EMAILS = [
  "demo@example.com",
  "demo-egle@example.com",
  "demo-tomas@example.com",
];

const signIn = async ({
  baseUrl,
  sessionCookie,
  index,
}: Pick<LoadTestOptions, "baseUrl" | "sessionCookie"> & { index: number }) => {
  const client = new AppClient(baseUrl);
  if (sessionCookie !== undefined) {
    client.setCookie("laravel_session", sessionCookie);
    return client;
  }

  // The lifters of the demo-load seed: ten trios with five years of history.
  const trio = Math.floor(index / DEMO_EMAILS.length);
  const email = `${trio === 0 ? "" : `demo-load-${trio}-`}${DEMO_EMAILS[index % DEMO_EMAILS.length]}`;
  const { status } = await client.send({
    method: "GET",
    path: `/dev/sign-in?${new URLSearchParams({ email, name: email })}`,
  });
  if (status !== 302 && status !== 303) {
    throw new Error(
      `/dev/sign-in answered ${status}: it only works with APP_ENV=local. Elsewhere give a signed-in session as LOAD_TEST_SESSION_COOKIE (docs/performance.md → On the server).`,
    );
  }
  return client;
};
