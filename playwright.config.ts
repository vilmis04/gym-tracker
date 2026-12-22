import { randomUUID } from "node:crypto";

import { defineConfig, devices } from "@playwright/test";

const APP_ADDRESS = "http://localhost:8000";
const REVERB_ADDRESS = "http://localhost:8080";
// Compiling the app the first time takes a while.
const STACK_START_TIMEOUT_MS = 180_000;
// Set to test an already running stack instead of starting one.
const runningStackUrl = process.env.E2E_BASE_URL;

// What the suite needs whatever .env says: /dev/sign-in (local only) and
// live updates. The rest (APP_KEY, DATABASE_URL) comes from .env or CI.
const stackEnvironment = {
  APP_ENV: "local",
  APP_URL: APP_ADDRESS,
  // With --quiet: only warnings and errors among the test results.
  LOG_LEVEL: "warning",
  BROADCAST_CONNECTION: "reverb",
  QUEUE_CONNECTION: "database",
  REVERB_APP_ID: "gym-tracker",
  REVERB_APP_KEY: randomUUID(),
  REVERB_APP_SECRET: randomUUID(),
  REVERB_HOST: "localhost",
  REVERB_PORT: "8080",
  REVERB_SCHEME: "http",
  SENTRY_DSN: "",
};

/**
 * End-to-end tests against the whole stack: the server, Reverb and a queue
 * worker on a migrated database with the exercise catalog, serving the
 * assets of `npm run build` (tests/README.md → End-to-end).
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // A flaky test is a bug to fix, not to run again.
  retries: 0,
  workers: 2,
  timeout: 90_000,
  // GitHub ends a job without its artifacts at the job's timeout; end first.
  globalTimeout: 8 * 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["list", { printSteps: true }],
    ["html", { open: "never" }],
    ...(process.env.CI ? [["github"] as const] : []),
  ],
  use: {
    baseURL: runningStackUrl ?? APP_ADDRESS,
    locale: "en-GB",
    timezoneId: "Europe/Vilnius",
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    // It would answer requests that tests watch or block (web-app.e2e.ts allows it).
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "iphone",
      // The iPhone's screen, touch and user agent, in Chromium (not WebKit).
      use: { ...devices["iPhone 15"], browserName: "chromium" },
    },
    {
      name: "desktop",
      // Drives two phones whatever the project.
      testIgnore: "**/session-sync.e2e.ts",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer:
    runningStackUrl === undefined
      ? [
          // It has nothing to wait for; the servers after it take longer to
          // start, and jobs wait in the database. Every second, as in
          // production (docker-compose.yml).
          { name: "queue", command: "go run . queue:work --sleep=1 --quiet" },
          {
            name: "reverb",
            command: "go run . reverb:start --quiet",
            url: `${REVERB_ADDRESS}/up`,
          },
          {
            name: "app",
            command: "go run . serve --quiet",
            url: `${APP_ADDRESS}/api/health`,
          },
        ].map((process) => ({
          ...process,
          env: stackEnvironment,
          timeout: STACK_START_TIMEOUT_MS,
        }))
      : undefined,
});
