import { REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";

import type { TypedSupabaseClient } from "@/lib/supabase/types";

import type { BuddyConnectionsSubscriptionOptions } from "./buddies.types";

/**
 * Listens to changes of the user's `buddy_connections` rows over Supabase
 * Realtime (E05-T06) and returns the function that stops listening.
 *
 * Postgres changes filter on one column, so there is one listener for rows
 * the user sent (`requester_id`) and one for rows sent to them
 * (`addressee_id`). Realtime also applies RLS. The table's replica identity
 * is `full`, so deletions are filtered too and reach only the two users
 * (with just the row's `id`); without it they would reach no filtered
 * listener at all.
 *
 * The channel joins only after `realtime.setAuth()` has fetched the user's
 * token: joining earlier would listen as `anon`, which sees no rows. The
 * client refreshes the token itself on every heartbeat.
 */
export function subscribeToBuddyConnections(
  client: TypedSupabaseClient,
  { userId, onChange, onSubscribed }: BuddyConnectionsSubscriptionOptions,
): () => void {
  let isActive = true;
  // A topic of its own each time: `channel()` returns an existing channel
  // with the same topic, e.g. one still being removed after a remount.
  channelCount += 1;
  const channel = client.channel(`buddy-connections:${userId}:${channelCount}`);
  for (const column of FILTER_COLUMNS) {
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "buddy_connections",
        filter: `${column}=eq.${userId}`,
      },
      (payload) => onChange(payload),
    );
  }

  const joinChannel = () => {
    if (!isActive) return;
    channel.subscribe((status) => {
      if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) onSubscribed();
    });
  };
  // Joins even if the token couldn't be fetched: it then sees nothing until
  // the next heartbeat sends the token.
  client.realtime.setAuth().then(joinChannel, joinChannel);

  return () => {
    isActive = false;
    void client.removeChannel(channel);
  };
}

const FILTER_COLUMNS = ["requester_id", "addressee_id"] as const;

let channelCount = 0;
