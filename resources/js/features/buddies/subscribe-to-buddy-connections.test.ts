import { describe, expect, it, vi } from "vitest";

import type { TypedSupabaseClient } from "@/lib/supabase/types";

import { subscribeToBuddyConnections } from "./subscribe-to-buddy-connections";

type StatusCallback = (status: string) => void;
type ChangeCallback = (payload: unknown) => void;

/** A Supabase client whose one channel records what is done with it. */
const createFakeClient = () => {
  const changeCallbacks: ChangeCallback[] = [];
  const statusCallbacks: StatusCallback[] = [];
  const channel = {
    on: vi.fn((_type: string, _filter: unknown, callback: ChangeCallback) => {
      changeCallbacks.push(callback);
      return channel;
    }),
    subscribe: vi.fn((callback: StatusCallback) => {
      statusCallbacks.push(callback);
      return channel;
    }),
  };
  let resolveAuth = () => {};
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(async () => "ok"),
    realtime: {
      setAuth: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            resolveAuth = resolve;
          }),
      ),
    },
  };
  return {
    client,
    typedClient: client as unknown as TypedSupabaseClient,
    channel,
    changeCallbacks,
    statusCallbacks,
    resolveAuth: async () => {
      resolveAuth();
      await Promise.resolve();
    },
  };
};

const subscribe = (fake: ReturnType<typeof createFakeClient>) => {
  const onChange = vi.fn();
  const onSubscribed = vi.fn();
  const unsubscribe = subscribeToBuddyConnections(fake.typedClient, {
    userId: "user_ruta",
    onChange,
    onSubscribed,
  });
  return { onChange, onSubscribed, unsubscribe };
};

describe("subscribeToBuddyConnections", () => {
  it("listens to rows the user sent and rows sent to them", () => {
    const fake = createFakeClient();
    subscribe(fake);

    expect(fake.client.channel).toHaveBeenCalledWith(
      expect.stringMatching(/^buddy-connections:user_ruta:\d+$/),
    );
    expect(
      fake.channel.on.mock.calls.map(([type, filter]) => [type, filter]),
    ).toEqual([
      [
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "buddy_connections",
          filter: "requester_id=eq.user_ruta",
        },
      ],
      [
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "buddy_connections",
          filter: "addressee_id=eq.user_ruta",
        },
      ],
    ]);
  });

  it("joins only once the user's token is set", async () => {
    const fake = createFakeClient();
    subscribe(fake);

    expect(fake.client.realtime.setAuth).toHaveBeenCalledWith();
    expect(fake.channel.subscribe).not.toHaveBeenCalled();
    await fake.resolveAuth();
    expect(fake.channel.subscribe).toHaveBeenCalledTimes(1);
  });

  it("passes changes on and reports each join, not other states", async () => {
    const fake = createFakeClient();
    const { onChange, onSubscribed } = subscribe(fake);
    await fake.resolveAuth();
    const [reportStatus] = fake.statusCallbacks;

    fake.changeCallbacks[1]?.({ eventType: "INSERT" });
    reportStatus?.("SUBSCRIBED");
    reportStatus?.("CHANNEL_ERROR");
    reportStatus?.("SUBSCRIBED");

    expect(onChange).toHaveBeenCalledWith({ eventType: "INSERT" });
    expect(onSubscribed).toHaveBeenCalledTimes(2);
  });

  it("removes the channel, and doesn't join if stopped before the token came", async () => {
    const fake = createFakeClient();
    const { unsubscribe } = subscribe(fake);

    unsubscribe();
    await fake.resolveAuth();

    expect(fake.client.removeChannel).toHaveBeenCalledWith(fake.channel);
    expect(fake.channel.subscribe).not.toHaveBeenCalled();
  });

  it("uses a new topic each time", () => {
    const fake = createFakeClient();
    subscribe(fake);
    subscribe(fake);

    const [[firstTopic], [secondTopic]] = fake.client.channel.mock
      .calls as unknown as [[string], [string]];
    expect(firstTopic).not.toBe(secondTopic);
  });
});
