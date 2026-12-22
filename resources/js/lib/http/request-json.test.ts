import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { getSocketId } from "@/lib/realtime/echo";

import { requestJson } from "./request-json";

vi.mock("@/lib/realtime/echo", () => ({ getSocketId: vi.fn() }));

const sendRequest = () =>
  requestJson({
    method: "POST",
    url: "/actions/sets",
    body: { reps: 8 },
    schema: z.undefined(),
  });

const sentHeaders = () => vi.mocked(fetch).mock.calls[0]?.[1]?.headers;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ ok: true, data: null }))),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestJson", () => {
  it("names this tab's live connection, so its own change isn't sent back to it", async () => {
    vi.mocked(getSocketId).mockReturnValue("123.456");

    await expect(sendRequest()).resolves.toEqual({
      ok: true,
      data: undefined,
    });

    expect(sentHeaders()).toMatchObject({ "X-Socket-ID": "123.456" });
  });

  it("sends no socket id before the connection is up", async () => {
    vi.mocked(getSocketId).mockReturnValue(undefined);

    await sendRequest();

    expect(sentHeaders()).not.toHaveProperty("X-Socket-ID");
  });
});
