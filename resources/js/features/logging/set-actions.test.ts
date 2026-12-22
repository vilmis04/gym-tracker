import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteSet, logSet, logSets, updateSet } from "./set-actions";

const SESSION_EXERCISE_ID = "e0000000-0000-4000-8000-000000000001";
const SET_ID = "5e7c0000-0000-4000-8000-000000000001";

const LOGGED_SET = {
  id: SET_ID,
  userId: "2",
  setNumber: 3,
  weightKg: "82.50",
  reps: 8,
  recordedBy: "1",
  createdAt: "2026-12-21T12:10:00Z",
  updatedAt: "2026-12-21T12:10:00Z",
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

const sentRequest = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  return {
    url,
    method: init?.method,
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
  };
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("logSet", () => {
  it("posts the set with the id chosen on the device", async () => {
    respondWith({ ok: true, data: LOGGED_SET });

    const result = await logSet({
      sessionExerciseId: SESSION_EXERCISE_ID,
      setId: SET_ID,
      participantId: "2",
      values: { weightKg: "82.50", reps: 8 },
    });

    expect(result).toEqual({ ok: true, data: LOGGED_SET });
    expect(sentRequest()).toEqual({
      url: `/actions/session-exercises/${SESSION_EXERCISE_ID}/sets`,
      method: "POST",
      body: { id: SET_ID, participantId: "2", weightKg: "82.50", reps: 8 },
    });
  });

  it.each([
    { weightKg: "82.5", reps: 8 },
    { weightKg: "-2.50", reps: 8 },
    { weightKg: "10000.00", reps: 8 },
    { weightKg: "82.50", reps: 0 },
    { weightKg: "82.50", reps: 1000 },
  ])("refuses $weightKg × $reps without asking", async (values) => {
    expect(
      await logSet({
        sessionExerciseId: SESSION_EXERCISE_ID,
        setId: SET_ID,
        participantId: "2",
        values,
      }),
    ).toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes on the server's code for a locked session", async () => {
    respondWith({ ok: false, error: "LOCKED" }, 423);

    expect(
      await logSet({
        sessionExerciseId: SESSION_EXERCISE_ID,
        setId: SET_ID,
        participantId: "2",
        values: { weightKg: "82.50", reps: 8 },
      }),
    ).toEqual({ ok: false, error: "LOCKED" });
  });
});

describe("updateSet", () => {
  it("patches the set's values", async () => {
    respondWith({ ok: true, data: LOGGED_SET });

    await updateSet({ setId: SET_ID, values: { weightKg: "82.50", reps: 8 } });

    expect(sentRequest()).toEqual({
      url: `/actions/sets/${SET_ID}`,
      method: "PATCH",
      body: { weightKg: "82.50", reps: 8 },
    });
  });

  it("answers NOT_FOUND for a malformed id without asking", async () => {
    expect(
      await updateSet({
        setId: "set-1",
        values: { weightKg: "1.00", reps: 1 },
      }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("deleteSet", () => {
  it("deletes the set", async () => {
    respondWith({ ok: true, data: null });

    expect(await deleteSet({ setId: SET_ID })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(sentRequest()).toEqual({
      url: `/actions/sets/${SET_ID}`,
      method: "DELETE",
      body: undefined,
    });
  });
});

describe("logSets", () => {
  const SECOND_SET_ID = "5e7c0000-0000-4000-8000-000000000002";

  it("posts the sets in order, each with its id, in one request", async () => {
    respondWith({ ok: true, data: [LOGGED_SET] });

    const result = await logSets({
      sessionExerciseId: SESSION_EXERCISE_ID,
      participantId: "2",
      sets: [
        { setId: SET_ID, values: { weightKg: "60.00", reps: 8 } },
        { setId: SECOND_SET_ID, values: { weightKg: "57.50", reps: 7 } },
      ],
    });

    expect(result).toEqual({ ok: true, data: [LOGGED_SET] });
    expect(sentRequest()).toEqual({
      url: `/actions/session-exercises/${SESSION_EXERCISE_ID}/sets/batch`,
      method: "POST",
      body: {
        participantId: "2",
        sets: [
          { id: SET_ID, weightKg: "60.00", reps: 8 },
          { id: SECOND_SET_ID, weightKg: "57.50", reps: 7 },
        ],
      },
    });
  });

  it("refuses an empty batch without asking", async () => {
    expect(
      await logSets({
        sessionExerciseId: SESSION_EXERCISE_ID,
        participantId: "2",
        sets: [],
      }),
    ).toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
