// @vitest-environment node
/**
 * `npm run check:bundle` (E10-T03): what counts as a page's first load, and
 * the script's output and exit code on a small build. CI runs it on the
 * real one.
 */
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  listPages,
  measureFirstLoad,
} from "../../../scripts/bundle/first-load.mts";

import type { Manifest } from "../../../scripts/bundle/bundle.types.mts";

const execFileAsync = promisify(execFile);

const script = fileURLToPath(
  new URL("../../../scripts/check-bundle.mts", import.meta.url),
);

const MANIFEST: Manifest = {
  "resources/js/app.tsx": { file: "assets/app.js", imports: ["_shared.js"] },
  "resources/js/pages/Session.tsx": {
    file: "assets/Session.js",
    imports: ["resources/js/app.tsx", "_shared.js", "_button.js"],
  },
  "resources/js/pages/Dev/UI.tsx": { file: "assets/UI.js" },
  "resources/js/lib/i18n/messages/lt.ts": { file: "assets/lt.js" },
  "resources/js/lib/i18n/messages/en.ts": { file: "assets/en.js" },
  "resources/js/features/menu.tsx": { file: "assets/menu.js" },
  "_shared.js": { file: "assets/shared.js", imports: ["_button.js"] },
  "_button.js": { file: "assets/button.js", imports: ["_shared.js"] },
};

describe("measureFirstLoad", () => {
  it("counts each static import once, with the larger language, and nothing loaded later", () => {
    const sizes: Record<string, number> = { "assets/lt.js": 8 };

    expect(
      measureFirstLoad({
        manifest: MANIFEST,
        page: "Session",
        locales: ["en", "lt"],
        getGzipSize: (file) => sizes[file] ?? 1,
      }),
    ).toEqual({
      page: "Session",
      locale: "lt",
      bytes: 12,
      files: [
        "assets/app.js",
        "assets/shared.js",
        "assets/button.js",
        "assets/Session.js",
        "assets/lt.js",
      ],
    });
  });

  it("fails for a page that isn't built", () => {
    expect(() =>
      measureFirstLoad({
        manifest: MANIFEST,
        page: "Home",
        locales: ["en"],
        getGzipSize: () => 1,
      }),
    ).toThrow("resources/js/pages/Home.tsx isn't in the build's manifest");
  });

  it("lists the pages users open", () => {
    expect(listPages(MANIFEST)).toEqual(["Session"]);
  });
});

describe("check-bundle.mts", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "check-bundle-"));
    await mkdir(join(directory, "assets"));
    await Promise.all([
      writeFile(join(directory, "manifest.json"), JSON.stringify(MANIFEST)),
      ...Object.values(MANIFEST).map(({ file }) =>
        writeFile(join(directory, file), "export {};"),
      ),
    ]);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true });
  });

  const runScript = () =>
    execFileAsync(process.execPath, [script, directory], {
      env: { ...process.env, GITHUB_ACTIONS: "true" },
    });

  it("passes a build within the budget", async () => {
    const { stdout } = await runScript();

    expect(stdout).toContain("Session");
    expect(stdout).not.toContain("::error");
  });

  it("fails one over it", async () => {
    // Random bytes don't compress.
    await writeFile(
      join(directory, "assets/Session.js"),
      randomBytes(200_000).toString("latin1"),
      "latin1",
    );

    await expect(runScript()).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining(
        "::error::The Session page's first load is 200.",
      ),
    });
  });

  it("fails without a build", async () => {
    await rm(join(directory, "manifest.json"));

    await expect(runScript()).rejects.toMatchObject({
      code: 2,
      stderr: expect.stringContaining("manifest.json"),
    });
  });
});
