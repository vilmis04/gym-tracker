import { act } from "@testing-library/react";
import { vi } from "vitest";

import type { subscribeToEcho } from "@/lib/realtime/echo";

type Listener = (payload: unknown) => void;
type StateListener = (state: { current: string }) => void;

/**
 * A stand-in for Echo (which `subscribeToEcho()`, mocked by the test, hands
 * out at once): private and
 * presence channels and the Pusher connection's state. Tests deliver
 * broadcasts, presence member lists and state changes with the helpers,
 * inside `act`.
 *
 * @example
 * const fakeEcho = createFakeEcho();
 * vi.mocked(subscribeToEcho).mockImplementation(fakeEcho.subscribe);
 * fakeEcho.broadcast("users.1", "BuddyConnectionChanged", payload);
 */
export function createFakeEcho() {
  const listeners = new Map<string, Listener>();
  const stateListeners = new Set<StateListener>();
  const presenceListeners = new Map<string, Listener>();
  const connection = {
    state: "connecting",
    bind: (_event: string, listener: StateListener) =>
      stateListeners.add(listener),
    unbind: (_event: string, listener: StateListener) =>
      stateListeners.delete(listener),
  };
  const createChannel = (channelName: string) => {
    const channel = {
      listen: (event: string, listener: Listener) => {
        listeners.set(`${channelName}:${event}`, listener);
        return channel;
      },
      here: (listener: Listener) => {
        presenceListeners.set(`${channelName}:here`, listener);
        return channel;
      },
      joining: (listener: Listener) => {
        presenceListeners.set(`${channelName}:joining`, listener);
        return channel;
      },
      leaving: (listener: Listener) => {
        presenceListeners.set(`${channelName}:leaving`, listener);
        return channel;
      },
    };
    return channel;
  };
  const echo = {
    private: vi.fn(createChannel),
    join: vi.fn(createChannel),
    leave: vi.fn((channelName: string) => {
      for (const key of [...listeners.keys(), ...presenceListeners.keys()]) {
        if (key.startsWith(`${channelName}:`)) {
          listeners.delete(key);
          presenceListeners.delete(key);
        }
      }
    }),
    connector: { pusher: { connection } },
  };
  const presenceEvent =
    (kind: "here" | "joining" | "leaving") =>
    (channelName: string, payload: unknown) =>
      act(() => presenceListeners.get(`${channelName}:${kind}`)?.(payload));

  const subscribe: typeof subscribeToEcho = (_config, start) =>
    start(echo as unknown as Parameters<typeof start>[0]);

  return {
    subscribe,
    spies: echo,
    broadcast: (channelName: string, event: string, payload: unknown) =>
      act(() => listeners.get(`${channelName}:${event}`)?.(payload)),
    /** Who is on a presence channel as the subscription succeeds. */
    here: presenceEvent("here"),
    joining: presenceEvent("joining"),
    leaving: presenceEvent("leaving"),
    changeState: (current: string) =>
      act(() => {
        connection.state = current;
        for (const listener of stateListeners) listener({ current });
      }),
  };
}
