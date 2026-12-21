import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveNote } from "./note-actions";

const SESSION_EXERCISE_ID = "e0000000-0000-4000-8000-000000000001";

const SAVED_NOTE = {
  userId: "2",
  note: "Seat 4",
  updatedBy: { id: "1", displayName: "Rūta Žemaitė", avatarUrl: null },
  updatedAt: "2026-12-21T12:10:00Z",
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  document.cookie = "XSRF-TOKEN=token%3D1";
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

describe("saveNote", () => {
  it("puts the note in a request that outlives the page, with the CSRF token", async () => {
    respondWith({ ok: true, data: SAVED_NOTE });

    const result = await saveNote({
      sessionExerciseId: SESSION_EXERCISE_ID,
      participantId: "2",
      note: "Seat 4",
    });

    expect(result).toEqual({ ok: true, data: SAVED_NOTE });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe(
      `/actions/session-exercises/${SESSION_EXERCISE_ID}/notes/2`,
    );
    expect(init).toMatchObject({
      method: "PUT",
      keepalive: true,
      credentials: "same-origin",
      body: JSON.stringify({ note: "Seat 4" }),
      headers: expect.objectContaining({ "X-XSRF-TOKEN": "token=1" }),
    });
  });

  it("answers null once a blank note deleted it", async () => {
    respondWith({ ok: true, data: null });

    await expect(
      saveNote({
        sessionExerciseId: SESSION_EXERCISE_ID,
        participantId: "2",
        note: "",
      }),
    ).resolves.toEqual({ ok: true, data: null });
  });

  it.each([
    { participantId: "Jonas", sessionExerciseId: SESSION_EXERCISE_ID },
    { participantId: "2", sessionExerciseId: "exercise-1" },
  ])(
    "sends nothing for a malformed id ($participantId, $sessionExerciseId)",
    async (ids) => {
      await expect(saveNote({ ...ids, note: "Seat 4" })).resolves.toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("sends nothing over 1000 characters", async () => {
    await expect(
      saveNote({
        sessionExerciseId: SESSION_EXERCISE_ID,
        participantId: "2",
        note: "a".repeat(1001),
      }),
    ).resolves.toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
