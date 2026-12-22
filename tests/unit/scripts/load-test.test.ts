// @vitest-environment node
/**
 * `npm run load-test` (E10-T03): the percentiles, and the script against a
 * stand-in for the app. Its numbers against the real one are in
 * docs/performance.md.
 */
import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { afterEach, describe, expect, it } from "vitest";

import { summarizeMeasurements } from "../../../scripts/load/summarize.mts";

const execFileAsync = promisify(execFile);

const script = fileURLToPath(
  new URL("../../../scripts/load-test.mts", import.meta.url),
);

const HOME_PAGE = `<script data-page="app" type="application/json">${JSON.stringify(
  { props: { auth: { user: { id: "7" } } } },
)}</script>`;

describe("summarizeMeasurements", () => {
  it("gives each kind its count, median, p95 and maximum", () => {
    const measurements = Array.from({ length: 20 }, (_, index) => ({
      kind: "log a set",
      durationMs: 20 - index,
    }));

    expect(
      summarizeMeasurements([...measurements, { kind: "Home", durationMs: 5 }]),
    ).toEqual([
      { kind: "log a set", count: 20, p50: 10, p95: 19, max: 20 },
      { kind: "Home", count: 1, p50: 5, p95: 5, max: 5 },
    ]);
  });
});

describe("load-test.mts", () => {
  let server: Server | undefined;

  afterEach(async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    if (server === undefined) resolve();
    server?.close(() => resolve());
    server?.closeAllConnections();
    server = undefined;
    await promise;
  });

  const runScript = async (setStatus: number) => {
    const requests: string[] = [];
    server = createServer((request, response) => {
      const url = request.url ?? "";
      requests.push(`${request.method} ${url}`);
      if (url.startsWith("/dev/sign-in")) {
        response.writeHead(302, { "Set-Cookie": "XSRF-TOKEN=a%3D; Path=/" });
        response.end();
        return;
      }
      if (!url.startsWith("/actions/")) {
        response.end(HOME_PAGE);
        return;
      }
      response.statusCode = url.endsWith("/sets") ? setStatus : 200;
      response.end(
        JSON.stringify({
          ok: request.headers["x-xsrf-token"] === "a=",
          data: { id: "11", exercises: [{ id: "12" }] },
        }),
      );
    });
    const { promise, resolve } = Promise.withResolvers<void>();
    server.listen(0, "127.0.0.1", resolve);
    await promise;
    const { port } = server.address() as AddressInfo;
    const run = execFileAsync(process.execPath, [
      script,
      `http://127.0.0.1:${port}`,
      ...["--users", "2", "--seconds", "0.2", "--pause", "0.01"],
    ]);
    return { run, requests };
  };

  it("trains with every user, cancels the sessions and reports the times", async () => {
    const { run, requests } = await runScript(200);
    const { stdout } = await run;

    expect(stdout).toMatch(/log a set +\d+× {2}p50/);
    expect(stdout).toContain("session page");
    expect(
      requests.filter((request) => request.startsWith("GET /dev/sign-in")),
    ).toEqual([
      "GET /dev/sign-in?email=demo%40example.com&name=demo%40example.com",
      "GET /dev/sign-in?email=demo-egle%40example.com&name=demo-egle%40example.com",
    ]);
    expect(
      requests.filter((request) => request.endsWith("/sessions/11/status")),
    ).toHaveLength(2);
  });

  it("fails when a request does", async () => {
    const { run } = await runScript(500);

    await expect(run).rejects.toMatchObject({
      code: 2,
      stderr: expect.stringContaining("log a set: POST /actions/"),
    });
  });
});
