import { describe, expect, it } from "vitest";

import {
  getAppPath,
  isNavItemActive,
  isNavSectionActive,
  NAV_ITEMS,
} from "./nav-items";

describe("NAV_ITEMS", () => {
  it("lists Home (the dashboard route), Sessions, Progress and Buddies", () => {
    expect(NAV_ITEMS.map(({ section, segment }) => [section, segment])).toEqual(
      [
        ["home", "dashboard"],
        ["sessions", "sessions"],
        ["progress", "progress"],
        ["buddies", "buddies"],
      ],
    );
    expect(getAppPath("lt", "sessions")).toBe("/lt/sessions");
  });
});

describe("isNavSectionActive", () => {
  const progress = NAV_ITEMS.find(({ section }) => section === "progress");

  it.each([
    ["/en/progress", true],
    ["/en/exercises", true],
    ["/en/exercises/0b9d2a7e-8f4c-4b55-9d0e-1f2a3b4c5d6e", true],
    ["/lt/exercises", false],
    ["/en/exercises-archive", false],
    ["/en/buddies", false],
  ])("Progress on %s → %s", (pathname, isActive) => {
    expect(progress && isNavSectionActive(pathname, "en", progress)).toBe(
      isActive,
    );
  });
});

describe("isNavItemActive", () => {
  it.each([
    ["/lt/sessions", "/lt/sessions", true],
    ["/lt/sessions/123", "/lt/sessions", true],
    ["/en/progress/exercise/abc", "/en/progress", true],
    ["/en/progress/session/abc", "/en/progress", true],
    ["/lt/sessions-archive", "/lt/sessions", false],
    ["/lt/settings", "/lt/dashboard", false],
    ["/en/sessions", "/lt/sessions", false],
  ])("%s with %s → %s", (pathname, itemHref, isActive) => {
    expect(isNavItemActive(pathname, itemHref)).toBe(isActive);
  });
});
