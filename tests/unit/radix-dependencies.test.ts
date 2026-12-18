// @vitest-environment node
/**
 * Radix layers coordinate through module state: a Dialog's focus trap and
 * outside-click guard know about a Popover opened inside it only when both
 * use the same copy of these packages. Two copies (cmdk once brought its own
 * react-dialog) made the exercise form's Machine picker unusable on desktop
 * (E06-T04), so package.json pins cmdk's react-dialog to radix-ui's.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { z } from "zod";

const LOCKFILE = fileURLToPath(
  new URL("../../package-lock.json", import.meta.url),
);

const SHARED_LAYER_PACKAGES = [
  "@radix-ui/react-dialog",
  "@radix-ui/react-dismissable-layer",
  "@radix-ui/react-focus-guards",
  "@radix-ui/react-focus-scope",
];

const lockfileSchema = z.object({
  packages: z.record(z.string(), z.unknown()),
});

describe("Radix dependencies", () => {
  const { packages } = lockfileSchema.parse(
    JSON.parse(readFileSync(LOCKFILE, "utf8")),
  );
  const installPaths = Object.keys(packages);

  it.each(SHARED_LAYER_PACKAGES)("installs %s once", (name) => {
    expect(
      installPaths.filter((path) => path.endsWith(`node_modules/${name}`)),
    ).toEqual([`node_modules/${name}`]);
  });
});
