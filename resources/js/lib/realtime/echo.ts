import type { BroadcastingConfig } from "@/lib/inertia/shared-props.types";
import { createLazyModule } from "@/lib/lazy/create-lazy-module";

import type Echo from "laravel-echo";

/** How long to wait before loading the client again after a failure. */
export const ECHO_RETRY_MS = 5000;

/**
 * Subscribes to broadcasts with the browser's connection to Reverb, made on
 * first use from the server's broadcasting config (a shared prop, so one
 * image serves every host). `subscribe` gets the client and returns how to
 * unsubscribe; nothing happens while live updates are off
 * (`BROADCAST_CONNECTION` isn't `reverb`). One connection per page load:
 * Inertia visits keep it.
 *
 * The client (Echo and Pusher, 28 kB) loads after the page has rendered
 * (E10-T03), so `subscribe` may run a moment later, and again after
 * {@link ECHO_RETRY_MS} when it couldn't load. Returns how to stop, which
 * also cancels what hasn't started yet.
 */
export function subscribeToEcho(
  config: BroadcastingConfig,
  subscribe: (echo: Echo<"reverb">) => () => void,
): () => void {
  if (!config.enabled || config.key === "") return () => {};

  let isStopped = false;
  let retryTimer: number | undefined;
  let unsubscribe = () => {};

  const start = async () => {
    try {
      const { createEcho } = await echoClient.load();
      if (isStopped) return;
      echo ??= createEcho(config);
    } catch {
      if (!isStopped) retryTimer = window.setTimeout(start, ECHO_RETRY_MS);
      return;
    }
    unsubscribe = subscribe(echo);
  };
  void start();

  return () => {
    isStopped = true;
    window.clearTimeout(retryTimer);
    unsubscribe();
  };
}

/**
 * This tab's Reverb connection (`X-Socket-ID`), once connected; `undefined`
 * before that or with live updates off.
 */
export function getSocketId(): string | undefined {
  return echo?.socketId();
}

const echoClient = createLazyModule(() => import("./echo-client"));
let echo: Echo<"reverb"> | null = null;
