import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const scripts = fileURLToPath(new URL("./resources/js", import.meta.url));
const tests = fileURLToPath(new URL("./tests", import.meta.url));
const messages = fileURLToPath(new URL("./messages", import.meta.url));

/**
 * Frontend unit tests: components and logic in jsdom, no network
 * (`npm test`). The Go tests run with `go test ./...`; see tests/README.md.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": scripts,
      // Shared test helpers for tests next to the code (`@tests/helpers/…`).
      "@tests": tests,
      "@messages": messages,
    },
  },
  test: {
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    environment: "jsdom",
    include: [
      "resources/js/**/*.test.{ts,tsx}",
      "tests/unit/**/*.test.{ts,tsx}",
    ],
    setupFiles: ["tests/setup/unit.ts"],
    // Tailwind runs as a Vite plugin in the app build; tests never need CSS.
    css: false,
    coverage: {
      provider: "v8",
      include: ["resources/js/**/*.{ts,tsx}"],
      exclude: [
        "resources/js/**/__typetests__/**",
        "resources/js/**/*.test.{ts,tsx}",
        "resources/js/pages/Dev/**",
        "resources/js/pages/Debug/**",
      ],
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
    },
  },
});
