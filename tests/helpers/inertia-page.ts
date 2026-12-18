import { router, usePage } from "@inertiajs/react";
import { vi } from "vitest";

import type { FlashData, SharedProps } from "@/lib/inertia/shared-props.types";

import { createTestUser } from "./test-user";

import type { InertiaPageStub } from "./helpers.types";

/**
 * Puts a component under test on an Inertia page: `usePage()` returns `url`,
 * the shared props (a signed-in user unless `user: null`, live updates off)
 * merged with `props`, and `flash`. tests/setup/unit.ts mocks
 * `@inertiajs/react`, so `router.visit`, `router.get`, `router.reload`,
 * `router.post` and `router.replace` are spies; they come back from here
 * for assertions.
 *
 * @example
 * const { visit } = stubInertiaPage({ url: "/en/sessions?tab=x" });
 * expect(visit).toHaveBeenCalledWith("/lt/sessions?tab=x", expect.anything());
 */
export function stubInertiaPage({
  url = "/lt",
  user = createTestUser(),
  props = {},
  flash = {},
}: InertiaPageStub = {}) {
  window.history.replaceState(null, "", url);
  vi.mocked(usePage).mockReturnValue(
    createPage({ url, props: { auth: { user }, ...props }, flash }),
  );
  return {
    visit: vi.mocked(router.visit),
    get: vi.mocked(router.get),
    reload: vi.mocked(router.reload),
    post: vi.mocked(router.post),
    replace: vi.mocked(router.replace),
  };
}

/** The page `usePage()` returns when a test hasn't stubbed one. */
export function createPage({
  url = "/lt",
  props = {},
  flash = {},
}: {
  url?: string;
  props?: Partial<SharedProps> & Record<string, unknown>;
  flash?: FlashData;
} = {}): ReturnType<typeof usePage> {
  return {
    component: "Test",
    url,
    version: null,
    rescuedProps: [],
    rememberedState: {},
    flash,
    props: {
      errors: {},
      locale: "lt",
      timeZone: "Europe/Vilnius",
      auth: { user: null },
      broadcasting: {
        enabled: false,
        key: "",
        host: "localhost",
        port: 8080,
        scheme: "http",
        path: "",
      },
      sentry: { dsn: "", environment: "test", release: "test" },
      devPages: false,
      ...props,
    },
  };
}
