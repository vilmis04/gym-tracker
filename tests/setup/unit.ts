import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { createPage } from "@tests/helpers/inertia-page";

import type * as InertiaReact from "@inertiajs/react";

// Components read the page from Inertia, which only a running app has: tests
// get a default guest page (stub another with `stubInertiaPage`) and a
// router whose visits are spies.
// (By name: the generic `usePage` has no typed stand-in.)
vi.mock("@inertiajs/react", async (importOriginal) => {
  const inertia = await importOriginal<typeof InertiaReact>();
  return {
    ...inertia,
    usePage: vi.fn(() => createPage()),
    router: Object.assign(Object.create(inertia.router), {
      visit: vi.fn(),
      // Finishes at once, as a reload of unchanged props would.
      reload: vi.fn((options?: { onFinish?: () => void }) => {
        options?.onFinish?.();
      }),
      post: vi.fn(),
    }),
  };
});

// Unmount anything rendered by the previous test so tests stay independent.
afterEach(() => {
  cleanup();
  // A Radix dialog closed while its trigger's row unmounts can leave the
  // body inert, which would block the next test's clicks.
  if (typeof document !== "undefined") document.body.style.pointerEvents = "";
});

// Browser APIs jsdom lacks (skipped in `@vitest-environment node` files).
// Defined on the prototypes / window (not with vi.stubGlobal), so tests can
// still stub them and get these back afterwards.
if (typeof window !== "undefined") {
  // cmdk (Combobox) keeps the active option in view and measures its list.
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  window.ResizeObserver = class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  // useMediaQuery: nothing matches (the phone layout) unless a test stubs it.
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}
