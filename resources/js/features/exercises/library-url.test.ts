import { describe, expect, it } from "vitest";

import {
  buildLibraryUrl,
  hasNarrowingFilter,
  NO_LIBRARY_FILTERS,
  toLibraryQuery,
} from "./library-url";

describe("buildLibraryUrl", () => {
  it("leaves out the filters at their defaults", () => {
    expect(buildLibraryUrl({ locale: "lt", filters: NO_LIBRARY_FILTERS })).toBe(
      "/lt/exercises",
    );
  });

  it("writes every filter the server reads, tags comma-separated", () => {
    expect(
      buildLibraryUrl({
        locale: "en",
        filters: {
          q: "bench press & co",
          tags: ["legs", "barbell"],
          machineId: "4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f",
          isOnlyDone: true,
        },
      }),
    ).toBe(
      "/en/exercises?q=bench%20press%20%26%20co&tags=legs,barbell&machine=4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f&done=1",
    );
  });
});

describe("toLibraryQuery", () => {
  it.each([
    ["  squat ", "squat"],
    ["s", ""],
    ["   ", ""],
    ["šū", "šū"],
  ])("%j → %j", (text, query) => {
    expect(toLibraryQuery(text)).toBe(query);
  });
});

describe("hasNarrowingFilter", () => {
  it("doesn't count only done, which has its own empty state", () => {
    expect(
      hasNarrowingFilter({ ...NO_LIBRARY_FILTERS, isOnlyDone: true }),
    ).toBe(false);
    expect(hasNarrowingFilter({ ...NO_LIBRARY_FILTERS, tags: ["legs"] })).toBe(
      true,
    );
  });
});
