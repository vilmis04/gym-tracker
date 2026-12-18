import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchRecentExercises, searchExercises } from "./search-exercises";

const BENCH_PRESS = {
  id: "5a19961e-ae33-5ce3-bce2-6d8935e0123d",
  name: "Bench press",
  displayName: "Spaudimas gulint",
  machineId: "58620391-c0e8-5dbe-83a3-d53a8ef99fdc",
  machineName: "Štanga",
  tags: [{ slug: "chest", label: "Krūtinė" }],
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

describe("searchExercises", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the server for ranked matches in the locale", async () => {
    const match = { ...BENCH_PRESS, score: 3.5, isExactMatch: false };
    respondWith({ ok: true, data: [match] });

    await expect(
      searchExercises("spaud", { locale: "lt", limit: 5 }),
    ).resolves.toEqual([match]);
    expect(fetch).toHaveBeenCalledWith(
      "/actions/exercises/search?q=spaud&locale=lt&limit=5",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("doesn't send queries shorter than two characters", async () => {
    await expect(searchExercises(" b ", { locale: "en" })).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an answer that isn't a list of matches", async () => {
    respondWith({ ok: true, data: [BENCH_PRESS] });

    await expect(searchExercises("bench", { locale: "en" })).rejects.toThrow(
      "Exercise search failed: UNKNOWN",
    );
  });
});

describe("fetchRecentExercises", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the user's recent exercises", async () => {
    respondWith({ ok: true, data: [BENCH_PRESS] });

    await expect(fetchRecentExercises({ locale: "en" })).resolves.toEqual([
      BENCH_PRESS,
    ]);
    expect(fetch).toHaveBeenCalledWith(
      "/actions/exercises/recent?locale=en",
      expect.anything(),
    );
  });

  it("fails with the server's code", async () => {
    respondWith({ ok: false, error: "UNAUTHORIZED" }, 401);

    await expect(fetchRecentExercises({ locale: "en" })).rejects.toThrow(
      "Recent exercises failed: UNAUTHORIZED",
    );
  });
});
