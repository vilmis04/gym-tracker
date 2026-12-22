import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BroadcastingConfig } from "@/lib/inertia/shared-props.types";

import type * as EchoModule from "./echo";

const { createEcho } = vi.hoisted(() => ({ createEcho: vi.fn() }));

vi.mock("./echo-client", () => ({ createEcho }));

const CONFIG: BroadcastingConfig = {
  enabled: true,
  key: "key",
  host: "localhost",
  port: 8080,
  scheme: "http",
  path: "",
};

describe("subscribeToEcho", () => {
  const client = { socketId: () => "1.2" };
  // One connection per page load: a fresh copy for every test.
  let realtime: typeof EchoModule;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    realtime = await import("./echo");
    createEcho.mockReturnValue(client);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shares one connection and unsubscribes each on its own", async () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn(() => unsubscribe);
    expect(realtime.getSocketId()).toBeUndefined();

    const stop = realtime.subscribeToEcho(CONFIG, subscribe);
    realtime.subscribeToEcho(CONFIG, subscribe);
    await vi.dynamicImportSettled();

    expect(createEcho).toHaveBeenCalledExactlyOnceWith(CONFIG);
    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(subscribe).toHaveBeenCalledWith(client);
    expect(realtime.getSocketId()).toBe("1.2");
    stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("doesn't subscribe once stopped, nor with live updates off", async () => {
    const subscribe = vi.fn(() => () => {});

    realtime.subscribeToEcho(CONFIG, subscribe)();
    realtime.subscribeToEcho({ ...CONFIG, enabled: false }, subscribe);
    await vi.dynamicImportSettled();

    expect(subscribe).not.toHaveBeenCalled();
    expect(createEcho).not.toHaveBeenCalled();
  });

  it("tries again when the client couldn't start", async () => {
    createEcho.mockImplementationOnce(() => {
      throw new Error("offline");
    });
    const subscribe = vi.fn(() => () => {});

    realtime.subscribeToEcho(CONFIG, subscribe);
    await vi.dynamicImportSettled();
    expect(subscribe).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(realtime.ECHO_RETRY_MS);

    expect(subscribe).toHaveBeenCalledOnce();
  });
});
