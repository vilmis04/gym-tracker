// @vitest-environment node
import { auth } from "@clerk/nextjs/server";
import * as Sentry from "@sentry/nextjs";
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createServerClient } from "@/lib/supabase/server";

import { cancelBuddyRequest, removeBuddy, sendBuddyRequest } from "./actions";

// The database paths run against local Supabase in
// tests/db/buddies/buddy-request-actions.test.ts; these cover the mapping of
// `send_buddy_request` errors without a database.
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: "user_alice" })),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerClient: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const CONNECTION_ID = "2d0e3a8b-4c5f-4a6b-9c7d-8e9f0a1b2c3d";

const CLERK_TEST_PUBLISHABLE_KEY =
  "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA";

const stubSendBuddyRequestError = (error: {
  code: string;
  message: string;
  details?: string;
}) => {
  const rpc = vi.fn(async () => ({
    data: null,
    error: { details: "", hint: "", ...error },
  }));
  vi.mocked(createServerClient).mockReturnValue({ rpc } as never);
  return rpc;
};

describe("buddy request actions", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", CLERK_TEST_PUBLISHABLE_KEY);
  });

  it("is UNAUTHORIZED without calling Clerk when Clerk isn't configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");

    await expect(sendBuddyRequest({ userId: "user_bob" })).resolves.toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    expect(auth).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is UNAUTHORIZED when signed out", async () => {
    vi.mocked(auth).mockResolvedValueOnce({ userId: null } as never);

    await expect(cancelBuddyRequest({ userId: "user_bob" })).resolves.toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty id", { userId: " " }],
    ["a far too long id", { userId: "u".repeat(256) }],
    ["another key", { userId: "user_bob", requesterId: "user_carol" }],
  ])("rejects %s before asking Clerk", async (_case, input) => {
    await expect(sendBuddyRequest(input as never)).resolves.toMatchObject({
      ok: false,
      error: "VALIDATION",
    });
    expect(auth).not.toHaveBeenCalled();
  });

  it("passes the target to send_buddy_request", async () => {
    const rpc = stubSendBuddyRequestError({
      code: "23505",
      message: "buddy_request_already_sent",
    });

    await sendBuddyRequest({ userId: " user_bob " });

    expect(rpc).toHaveBeenCalledWith("send_buddy_request", {
      target_user_id: "user_bob",
    });
  });

  it.each([
    [
      "buddy_request_already_sent",
      "23505",
      { ok: true, data: { status: "already_requested" } },
    ],
    [
      "buddy_request_already_buddies",
      "23505",
      { ok: true, data: { status: "already_buddies" } },
    ],
    ["buddy_request_to_self", "23514", { ok: false, error: "VALIDATION" }],
    [
      "buddy_request_target_not_found",
      "P0002",
      { ok: false, error: "NOT_FOUND" },
    ],
    ["not_signed_in", "42501", { ok: false, error: "UNAUTHORIZED" }],
  ])("maps %s to its outcome", async (message, code, expected) => {
    stubSendBuddyRequestError({ code, message });

    await expect(sendBuddyRequest({ userId: "user_bob" })).resolves.toEqual(
      expected,
    );
    expect(Sentry.captureException).not.toHaveBeenCalled();
    // The page re-renders with the database's state, also after a failure.
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("returns the cooldown's end", async () => {
    stubSendBuddyRequestError({
      code: "P0001",
      message: "buddy_request_cooldown",
      details: "2026-12-24T08:00:00Z",
    });

    await expect(sendBuddyRequest({ userId: "user_bob" })).resolves.toEqual({
      ok: true,
      data: { status: "cooldown", allowedAt: "2026-12-24T08:00:00Z" },
    });
  });

  it.each([
    ["a cooldown without a date", "buddy_request_cooldown", "soon"],
    ["an unknown error", "deadlock_detected", ""],
  ])("reports %s as UNKNOWN", async (_case, message, details) => {
    stubSendBuddyRequestError({ code: "P0001", message, details });

    await expect(sendBuddyRequest({ userId: "user_bob" })).resolves.toEqual({
      ok: false,
      error: "UNKNOWN",
    });
    expect(Sentry.captureException).toHaveBeenCalledOnce();
  });
});

describe("removeBuddy", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", CLERK_TEST_PUBLISHABLE_KEY);
  });

  it.each([
    ["a user id", { connectionId: "user_bob" }],
    ["another key", { connectionId: CONNECTION_ID, userId: "user_bob" }],
  ])("rejects %s before asking Clerk", async (_case, input) => {
    await expect(removeBuddy(input as never)).resolves.toMatchObject({
      ok: false,
      error: "VALIDATION",
    });
    expect(auth).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("deletes only the accepted connection, then refreshes", async () => {
    const filters: unknown[] = [];
    const query = {
      delete: vi.fn(() => query),
      eq: vi.fn((column: string, value: string) => {
        filters.push([column, value]);
        return filters.length === 2 ? Promise.resolve({ error: null }) : query;
      }),
    };
    const from = vi.fn(() => query);
    vi.mocked(createServerClient).mockReturnValue({ from } as never);

    await expect(removeBuddy({ connectionId: CONNECTION_ID })).resolves.toEqual(
      { ok: true, data: undefined },
    );
    expect(from).toHaveBeenCalledWith("buddy_connections");
    expect(filters).toEqual([
      ["id", CONNECTION_ID],
      ["status", "accepted"],
    ]);
    expect(refresh).toHaveBeenCalledOnce();
  });
});
