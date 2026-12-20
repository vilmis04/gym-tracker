import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  answerSessionInvitation,
  changeSessionStatus,
  createSession,
  inviteBuddiesToSession,
  leaveSession,
  removeSessionParticipant,
  updateSessionDetails,
} from "./session-actions";

import type { SessionFormValues } from "./sessions.types";

const SESSION_ID = "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f";

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

const sentBody = () => {
  const [, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
};

const VALUES: SessionFormValues = {
  status: "active",
  scheduledAt: null,
  title: "",
  location: "",
  buddyIds: [],
};

describe("createSession", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the form with blank text as null and returns the new id", async () => {
    respondWith({ ok: true, data: { id: SESSION_ID } });

    const result = await createSession({
      ...VALUES,
      title: "  Leg day ",
      location: "   ",
      buddyIds: ["42"],
    });

    expect(result).toEqual({ ok: true, data: { id: SESSION_ID } });
    expect(fetch).toHaveBeenCalledWith(
      "/actions/sessions",
      expect.objectContaining({ method: "POST" }),
    );
    expect(sentBody()).toEqual({
      status: "active",
      scheduledAt: null,
      title: "Leg day",
      location: null,
      buddyIds: ["42"],
    });
  });

  it.each([
    { title: "ė".repeat(81) },
    { location: "ė".repeat(81) },
    { buddyIds: ["not-an-id"] },
    { scheduledAt: "2026-12-22T18:00" },
  ])("refuses %j without sending", async (change) => {
    expect(await createSession({ ...VALUES, ...change })).toEqual({
      ok: false,
      error: "VALIDATION",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes on the server's error", async () => {
    respondWith({ ok: false, error: "FORBIDDEN" }, 403);
    expect(await createSession(VALUES)).toEqual({
      ok: false,
      error: "FORBIDDEN",
    });
  });
});

describe.each([
  {
    name: "accept",
    send: () =>
      answerSessionInvitation({ sessionId: SESSION_ID, answer: "accept" }),
    sendWithBadId: () =>
      answerSessionInvitation({ sessionId: "not-an-id", answer: "accept" }),
  },
  {
    name: "decline",
    send: () =>
      answerSessionInvitation({ sessionId: SESSION_ID, answer: "decline" }),
    sendWithBadId: () =>
      answerSessionInvitation({ sessionId: "../1", answer: "decline" }),
  },
  {
    name: "leave",
    send: () => leaveSession({ sessionId: SESSION_ID }),
    sendWithBadId: () => leaveSession({ sessionId: "" }),
  },
])("the $name endpoint", ({ name, send, sendWithBadId }) => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the session's path", async () => {
    respondWith({ ok: true, data: null });

    expect(await send()).toEqual({ ok: true, data: undefined });
    expect(fetch).toHaveBeenCalledWith(
      `/actions/sessions/${SESSION_ID}/${name}`,
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("passes the server's error code on", async () => {
    respondWith({ ok: false, error: "CONFLICT" }, 409);
    expect(await send()).toEqual({ ok: false, error: "CONFLICT" });
  });

  it("sends nothing for something that isn't a session id", async () => {
    expect(await sendWithBadId()).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe.each([
  {
    name: "edit details",
    send: () =>
      updateSessionDetails({
        sessionId: SESSION_ID,
        title: "  Leg day ",
        location: " ",
        scheduledAt: "2026-12-24T16:00:00.000Z",
      }),
    sendWithBadId: () =>
      updateSessionDetails({ sessionId: "x", title: "", location: "" }),
    method: "PATCH",
    path: "",
    body: {
      title: "Leg day",
      location: null,
      scheduledAt: "2026-12-24T16:00:00.000Z",
    },
  },
  {
    name: "status",
    send: () =>
      changeSessionStatus({ sessionId: SESSION_ID, status: "completed" }),
    sendWithBadId: () =>
      changeSessionStatus({ sessionId: "x", status: "completed" }),
    method: "POST",
    path: "/status",
    body: { status: "completed" },
  },
  {
    name: "invite",
    send: () =>
      inviteBuddiesToSession({ sessionId: SESSION_ID, buddyIds: ["3", "4"] }),
    sendWithBadId: () =>
      inviteBuddiesToSession({ sessionId: "x", buddyIds: ["3"] }),
    method: "POST",
    path: "/participants",
    body: { buddyIds: ["3", "4"] },
  },
  {
    name: "remove",
    send: () =>
      removeSessionParticipant({ sessionId: SESSION_ID, userId: "42" }),
    sendWithBadId: () =>
      removeSessionParticipant({ sessionId: "x", userId: "42" }),
    method: "DELETE",
    path: "/participants/42",
    body: undefined,
  },
])("the $name endpoint", ({ send, sendWithBadId, method, path, body }) => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the change to the session's path", async () => {
    respondWith({ ok: true, data: null });

    expect(await send()).toEqual({ ok: true, data: undefined });
    expect(fetch).toHaveBeenCalledWith(
      `/actions/sessions/${SESSION_ID}${path}`,
      expect.objectContaining({ method }),
    );
    expect(sentBody()).toEqual(body);
  });

  it("passes the server's error code on", async () => {
    respondWith({ ok: false, error: "FORBIDDEN" }, 403);
    expect(await send()).toEqual({ ok: false, error: "FORBIDDEN" });
  });

  it("passes on LOCKED for a session past its edit window", async () => {
    respondWith({ ok: false, error: "LOCKED" }, 423);
    expect(await send()).toEqual({ ok: false, error: "LOCKED" });
  });

  it("sends nothing for something that isn't a session id", async () => {
    expect(await sendWithBadId()).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the management endpoints' checks", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    () => inviteBuddiesToSession({ sessionId: SESSION_ID, buddyIds: [] }),
    () =>
      updateSessionDetails({
        sessionId: SESSION_ID,
        title: "x".repeat(81),
        location: "",
      }),
    () =>
      updateSessionDetails({
        sessionId: SESSION_ID,
        title: "",
        location: "",
        scheduledAt: "2026-12-24T16:00",
      }),
  ])("refuses invalid input without sending (%#)", async (send) => {
    expect(await send()).toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends nothing to remove someone who isn't a user id", async () => {
    expect(
      await removeSessionParticipant({ sessionId: SESSION_ID, userId: "../1" }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
