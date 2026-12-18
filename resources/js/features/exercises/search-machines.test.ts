import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchMachineSuggestions, searchMachines } from "./search-machines";

const DUMBBELLS = {
  id: "58620391-c0e8-5dbe-83a3-d53a8ef99fdc",
  name: "Dumbbells",
  displayName: "Hanteliai",
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

describe("searchMachines", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the server for ranked matches in the locale", async () => {
    const match = { ...DUMBBELLS, score: 3.5, isExactMatch: false };
    respondWith({ ok: true, data: [match] });

    await expect(
      searchMachines("hantel", { locale: "lt", limit: 5 }),
    ).resolves.toEqual([match]);
    expect(fetch).toHaveBeenCalledWith(
      "/actions/machines/search?q=hantel&locale=lt&limit=5",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("doesn't send queries shorter than two characters", async () => {
    await expect(searchMachines(" s ", { locale: "en" })).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an answer that isn't a list of matches", async () => {
    respondWith({ ok: true, data: [DUMBBELLS] });

    await expect(searchMachines("hantel", { locale: "en" })).rejects.toThrow(
      "Machine search failed: UNKNOWN",
    );
  });
});

describe("fetchMachineSuggestions", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for the common machines in the locale", async () => {
    respondWith({ ok: true, data: [DUMBBELLS] });

    await expect(
      fetchMachineSuggestions({ locale: "lt", limit: 8 }),
    ).resolves.toEqual([DUMBBELLS]);
    expect(fetch).toHaveBeenCalledWith(
      "/actions/machines/suggestions?locale=lt&limit=8",
      expect.anything(),
    );
  });

  it("fails with the server's code", async () => {
    respondWith({ ok: false, error: "UNAUTHORIZED" }, 401);

    await expect(fetchMachineSuggestions({ locale: "en" })).rejects.toThrow(
      "Machine suggestions failed: UNAUTHORIZED",
    );
  });
});
