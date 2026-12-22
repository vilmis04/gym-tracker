import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addSessionExercise,
  moveSessionExercise,
  removeSessionExercise,
} from "./session-exercise-actions";

const SESSION_ID = "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f";
const EXERCISE_ID = "a1b2c3d4-0000-4000-8000-000000000001";
const SESSION_EXERCISE_ID = "e0000000-0000-4000-8000-000000000001";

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

describe("addSessionExercise", () => {
  it("posts the exercise and returns the new session exercise's id", async () => {
    respondWith({ ok: true, data: { id: SESSION_EXERCISE_ID } });

    const result = await addSessionExercise({
      sessionId: SESSION_ID,
      exerciseId: EXERCISE_ID,
    });

    expect(result).toEqual({ ok: true, data: { id: SESSION_EXERCISE_ID } });
    expect(sentRequest()).toEqual({
      url: `/actions/sessions/${SESSION_ID}/exercises`,
      method: "POST",
      body: { exerciseId: EXERCISE_ID },
    });
  });

  it("passes on the server's code for an exercise already in the session", async () => {
    respondWith({ ok: false, error: "CONFLICT" }, 409);

    expect(
      await addSessionExercise({
        sessionId: SESSION_ID,
        exerciseId: EXERCISE_ID,
      }),
    ).toEqual({ ok: false, error: "CONFLICT" });
  });

  it("sends nothing for ids that aren't UUIDs", async () => {
    expect(
      await addSessionExercise({ sessionId: "x", exerciseId: EXERCISE_ID }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("moveSessionExercise", () => {
  it("posts the new position", async () => {
    respondWith({ ok: true, data: null });

    expect(
      await moveSessionExercise({
        sessionExerciseId: SESSION_EXERCISE_ID,
        position: 2,
      }),
    ).toEqual({ ok: true, data: undefined });
    expect(sentRequest()).toEqual({
      url: `/actions/session-exercises/${SESSION_EXERCISE_ID}/position`,
      method: "POST",
      body: { position: 2 },
    });
  });

  it("refuses a position before the first", async () => {
    expect(
      await moveSessionExercise({
        sessionExerciseId: SESSION_EXERCISE_ID,
        position: 0,
      }),
    ).toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("removeSessionExercise", () => {
  it("deletes the session exercise", async () => {
    respondWith({ ok: true, data: null });

    expect(
      await removeSessionExercise({ sessionExerciseId: SESSION_EXERCISE_ID }),
    ).toEqual({ ok: true, data: undefined });
    expect(sentRequest()).toEqual({
      url: `/actions/session-exercises/${SESSION_EXERCISE_ID}`,
      method: "DELETE",
      body: undefined,
    });
  });

  it("passes on LOCKED", async () => {
    respondWith({ ok: false, error: "LOCKED" }, 423);

    expect(
      await removeSessionExercise({ sessionExerciseId: SESSION_EXERCISE_ID }),
    ).toEqual({ ok: false, error: "LOCKED" });
  });
});
