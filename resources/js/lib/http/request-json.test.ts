import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { getSocketId } from "@/lib/realtime/echo";
import { reportMessage } from "@/lib/sentry/error-reporting";

import { requestJson } from "./request-json";

vi.mock("@/lib/realtime/echo", () => ({ getSocketId: vi.fn() }));
vi.mock("@/lib/sentry/error-reporting", () => ({
  reportError: vi.fn(),
  reportMessage: vi.fn(),
}));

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
  vi.clearAllMocks();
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

  it("knows a rate limit by its status, whoever answers it", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response("Too Many Requests", { status: 429 }),
    );

    await expect(sendRequest()).resolves.toEqual({
      ok: false,
      error: "TOO_MANY_REQUESTS",
    });
    expect(reportMessage).not.toHaveBeenCalled();
  });

  it("reports an unexpected answer without what was searched for", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 502 }));

    await requestJson({
      method: "GET",
      url: "/actions/buddies/search?q=jonas",
      schema: z.undefined(),
    });

    expect(reportMessage).toHaveBeenCalledExactlyOnceWith(
      "Unexpected 502 from /actions/buddies/search",
    );
  });
});
