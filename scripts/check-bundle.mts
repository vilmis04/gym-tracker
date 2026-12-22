/**
 * `npm run check:bundle` (E10-T03), after `npm run build`: the gzipped
 * JavaScript of every page's first load (scripts/bundle/first-load.mts), and
 * exit code 1 if a page is over its budget.
 * Usage: node scripts/check-bundle.mts [path/to/public/build]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { z } from "zod";

import {
  FIRST_LOAD_BUDGETS,
  listPages,
  measureFirstLoad,
} from "./bundle/first-load.mts";

const LOCALES = ["lt", "en"];

const DEFAULT_BUILD_DIRECTORY = fileURLToPath(
  new URL("../public/build", import.meta.url),
);

const manifestSchema = z.record(
  z.string(),
  z.object({ file: z.string(), imports: z.array(z.string()).optional() }),
);

const buildDirectory = process.argv[2] ?? DEFAULT_BUILD_DIRECTORY;
const isGitHubActions = process.env.GITHUB_ACTIONS === "true";
const budgets = new Map(
  FIRST_LOAD_BUDGETS.map(({ page, maximumBytes }) => [page, maximumBytes]),
);

try {
  const manifest = manifestSchema.parse(
    JSON.parse(readFileSync(join(buildDirectory, "manifest.json"), "utf8")),
  );
  const problems: string[] = [];

  console.log("First-load JavaScript per page, gzipped\n");
  for (const page of new Set([...budgets.keys(), ...listPages(manifest)])) {
    const { bytes, files, locale } = measureFirstLoad({
      manifest,
      page,
      locales: LOCALES,
      getGzipSize,
    });
    const maximumBytes = budgets.get(page);
    const budget =
      maximumBytes === undefined ? "" : `  budget ${formatSize(maximumBytes)}`;
    console.log(
      `${page.padEnd(18)} ${formatSize(bytes)}  ${String(files.length).padStart(2)} files (${locale})${budget}`,
    );
    if (maximumBytes !== undefined && bytes > maximumBytes) {
      problems.push(
        `The ${page} page's first load is ${formatSize(bytes).trim()} of JavaScript, over its budget of ${formatSize(maximumBytes).trim()}. Load what it doesn't need at once with createLazyModule (docs/performance.md).`,
      );
    }
  }

  for (const problem of problems) {
    if (isGitHubActions) console.log(`::error::${problem}`);
    console.error(`\n${problem}`);
  }
  if (problems.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(`ERROR: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 2;
}

function getGzipSize(file: string): number {
  return gzipSync(readFileSync(join(buildDirectory, file))).length;
}

function formatSize(bytes: number): string {
  return `${(bytes / 1000).toFixed(1)} kB`.padStart(9);
}
