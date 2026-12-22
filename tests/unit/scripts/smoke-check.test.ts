// @vitest-environment node
/**
 * `npm run smoke-check` (E10-T07): every check against a stand-in for the
 * deployed site, healthy and with one thing wrong at a time.
 */
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

import { runSmokeChecks } from "../../../scripts/smoke/run-smoke-checks.mts";

import type { SmokeSite } from "../../../scripts/smoke/smoke.types.mts";

const execFileAsync = promisify(execFile);

const script = fileURLToPath(
  new URL("../../../scripts/smoke-check.mts", import.meta.url),
);

const ORIGIN = "https://gym.example.com";
const LIVE_UPDATES_ORIGIN = "https://ws.gym.example.com";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const SCRIPT_PATH = "/build/assets/app-C1x9_Zab.js";

type Answer = {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
};

const buildPage = (locale: string, props: object = {}): Answer => ({
  headers: {
    "Content-Encoding": "gzip",
    "Content-Security-Policy": "script-src 'self' 'nonce-ABC'",
    "Strict-Transport-Security": "max-age=31536000",
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "accelerometer=(), camera=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  },
  body: `<!doctype html><html lang="${locale}" class="h-full"><script type="module" src="${SCRIPT_PATH}"></script><script data-page="app" type="application/json">${JSON.stringify({ props })}</script></html>`,
});

const CONTACT = {
  controllerName: "Example",
  contactEmail: "privacy@example.com",
  hosting: "Example Hosting, Finland",
};

const MANIFEST: Answer = {
  body: JSON.stringify({ icons: [{ src: "/icons/icon-192.png" }] }),
};

const HEALTHY_SITE: Record<string, Answer> = {
  "http://gym.example.com/en": {
    status: 308,
    headers: { Location: `${ORIGIN}/en` },
  },
  [`${ORIGIN}/api/health`]: {
    body: JSON.stringify({ status: "ok", version: COMMIT }),
  },
  [`${ORIGIN}/api/health/queue`]: {},
  [`${ORIGIN}/lt`]: buildPage("lt"),
  [`${ORIGIN}/en`]: buildPage("en"),
  [`${ORIGIN}/lt/privacy`]: buildPage("lt", { contact: CONTACT }),
  [`${ORIGIN}/en/privacy`]: buildPage("en", { contact: CONTACT }),
  [`${ORIGIN}${SCRIPT_PATH}`]: {
    headers: {
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Encoding": "gzip",
    },
  },
  [`${ORIGIN}/app-lt.webmanifest`]: MANIFEST,
  [`${ORIGIN}/app-en.webmanifest`]: MANIFEST,
  [`${ORIGIN}/icons/icon-192.png`]: {},
  [`${LIVE_UPDATES_ORIGIN}/up`]: {},
};

/** Answers from `answers`, and 404 to anything else. */
const createFetch =
  (answers: Record<string, Answer>): typeof fetch =>
  (input) => {
    const answer = answers[String(input)] ?? { status: 404 };
    return Promise.resolve(
      new Response(answer.body ?? "", {
        status: answer.status ?? 200,
        headers: answer.headers ?? {},
      }),
    );
  };

const findProblems = async (
  changes: Record<string, Answer> = {},
  site: Partial<SmokeSite> = {},
) => {
  const results = await runSmokeChecks({
    origin: ORIGIN,
    liveUpdatesOrigin: LIVE_UPDATES_ORIGIN,
    fetchPage: createFetch({ ...HEALTHY_SITE, ...changes }),
    ...site,
  });
  return results.flatMap(({ problems }) => problems);
};

describe("runSmokeChecks()", () => {
  it("finds nothing wrong with a healthy site", async () => {
    expect(await findProblems()).toEqual([]);
    expect(await findProblems({}, { expectedVersion: COMMIT })).toEqual([]);
    expect(await findProblems({}, { expectedVersion: "0123456" })).toEqual([]);
  });

  it("notices another version", async () => {
    expect(await findProblems({}, { expectedVersion: "fedcba9" })).toEqual([
      `version ${COMMIT} runs, not fedcba9`,
    ]);
  });

  it.each<[problem: string, url: string, answer: Answer]>([
    ["/api/health answers 503", `${ORIGIN}/api/health`, { status: 503 }],
    [
      "/api/health/queue answers 503",
      `${ORIGIN}/api/health/queue`,
      { status: 503 },
    ],
    [
      "http://gym.example.com/en answers 200",
      "http://gym.example.com/en",
      buildPage("en"),
    ],
    [
      `${SCRIPT_PATH} has Cache-Control "no-cache"`,
      `${ORIGIN}${SCRIPT_PATH}`,
      { headers: { "Cache-Control": "no-cache", "Content-Encoding": "br" } },
    ],
    [
      `${SCRIPT_PATH} isn't compressed`,
      `${ORIGIN}${SCRIPT_PATH}`,
      { headers: { "Cache-Control": "immutable" } },
    ],
    ["/lt isn't in its language", `${ORIGIN}/lt`, buildPage("en")],
    [
      "/app-lt.webmanifest answers 404 without a manifest",
      `${ORIGIN}/app-lt.webmanifest`,
      { status: 404 },
    ],
    [
      "/icons/icon-192.png answers 404",
      `${ORIGIN}/icons/icon-192.png`,
      { status: 404 },
    ],
    [
      "PRIVACY_CONTACT_EMAIL isn't set",
      `${ORIGIN}/en/privacy`,
      buildPage("en", { contact: { ...CONTACT, contactEmail: "" } }),
    ],
    ["/dev/sign-in answers 302", `${ORIGIN}/dev/sign-in`, { status: 302 }],
    ["/debug/error answers 200", `${ORIGIN}/debug/error`, {}],
    [
      `${LIVE_UPDATES_ORIGIN}/up answers 502`,
      `${LIVE_UPDATES_ORIGIN}/up`,
      { status: 502 },
    ],
  ])("reports: %s", async (problem, url, answer) => {
    // Icons are asked for once per language.
    expect(new Set(await findProblems({ [url]: answer }))).toEqual(
      new Set([problem]),
    );
  });

  it("reports missing and weak security headers", async () => {
    const { body, headers } = buildPage("en");
    const page = {
      ...(body !== undefined && { body }),
      headers: {
        ...headers,
        "X-Frame-Options": "",
        "Strict-Transport-Security": "max-age=0",
      },
    };

    expect(await findProblems({ [`${ORIGIN}/en`]: page })).toEqual([
      'Strict-Transport-Security is "max-age=0"',
      'X-Frame-Options is ""',
    ]);
  });

  it("goes on after a request that fails", async () => {
    const results = await runSmokeChecks({
      origin: ORIGIN,
      fetchPage: () =>
        Promise.reject(
          new TypeError("fetch failed", {
            cause: new Error("certificate has expired"),
          }),
        ),
    });

    expect(results).toHaveLength(9);
    for (const { problems } of results) {
      expect(problems).toEqual(["certificate has expired"]);
    }
  });
});

describe("smoke-check.mts", () => {
  it("prints what is wrong and fails", async () => {
    await using server = createServer((_request, response) => {
      response.writeHead(503).end();
    });
    const { promise, resolve } = Promise.withResolvers<void>();
    server.listen(0, "127.0.0.1", resolve);
    await promise;
    const { port } = server.address() as AddressInfo;

    await expect(
      execFileAsync(process.execPath, [script, `http://127.0.0.1:${port}`]),
    ).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringMatching(
        /FAIL {2}Health and version\n +\/api\/health answers 503/,
      ),
    });
  });

  it("explains its arguments", async () => {
    await expect(
      execFileAsync(process.execPath, [script]),
    ).rejects.toMatchObject({
      code: 2,
      stderr: expect.stringContaining("Usage: npm run smoke-check"),
    });
  });
});
