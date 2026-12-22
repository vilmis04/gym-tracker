import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchLastAttempts } from "./last-attempt-actions";

const SESSION_ID = "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f";
const EXERCISE_ID = "a1b2c3d4-0000-4000-8000-000000000001";

const ANSWER = [
  {
    exerciseId: EXERCISE_ID,
    participants: [
      {
        userId: "1",
        lastAttempt: {
          sessionId: "5e550000-0000-4000-8000-000000000009",
          sessionDate: "2026-12-14T08:00:00Z",
          sets: [{ setNumber: 1, weightKg: "57.50", reps: 7 }],
          note: null,
        },
        canOpenSession: true,
      },
      { userId: "2", lastAttempt: null, canOpenSession: false },
    ],
  },
];

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchLastAttempts", () => {
  it("reads the whole session's last attempts", async () => {
    respondWith({ ok: true, data: ANSWER });

    const result = await fetchLastAttempts({ sessionId: SESSION_ID });

    expect(result).toEqual({ ok: true, data: ANSWER });
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      `/actions/sessions/${SESSION_ID}/last-attempts`,
    );
  });

  it("reads one exercise's", async () => {
    respondWith({ ok: true, data: [] });

    await fetchLastAttempts({ sessionId: SESSION_ID, exerciseId: EXERCISE_ID });

    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      `/actions/sessions/${SESSION_ID}/last-attempts?exercise=${EXERCISE_ID}`,
    );
  });

  it("refuses an answer of another shape", async () => {
    respondWith({ ok: true, data: [{ exerciseId: EXERCISE_ID }] });

    expect(await fetchLastAttempts({ sessionId: SESSION_ID })).toEqual({
      ok: false,
      error: "UNKNOWN",
    });
  });

  it("answers NOT_FOUND for a malformed session id without asking", async () => {
    expect(await fetchLastAttempts({ sessionId: "session-1" })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
