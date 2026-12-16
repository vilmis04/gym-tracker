import Echo from "laravel-echo";
import Pusher from "pusher-js";

import { readCookie } from "@/lib/http/request-json";
import type { BroadcastingConfig } from "@/lib/inertia/shared-props.types";

/**
 * The browser's connection to Reverb, made on first use from the server's
 * broadcasting config (a shared prop, so one image serves every host), or
 * `null` when live updates are off (`BROADCAST_CONNECTION` isn't `reverb`).
 * One connection per page load: Inertia visits keep it.
 */
export function getEcho(config: BroadcastingConfig): Echo<"reverb"> | null {
  if (!config.enabled || config.key === "") return null;
  echo ??= new Echo({
    broadcaster: "reverb",
    key: config.key,
    wsHost: config.host,
    wsPort: config.port,
    wssPort: config.port,
    wsPath: config.path,
    forceTLS: config.scheme === "https",
    enabledTransports: ["ws", "wss"],
    // The server broadcasts events by their Go type name.
    namespace: false,
    Pusher,
    // Private channels are authorized with the session (routes/channels.go).
    authEndpoint: "/broadcasting/auth",
    auth: { headers: { "X-XSRF-TOKEN": readCookie("XSRF-TOKEN") ?? "" } },
  });
  return echo;
}

let echo: Echo<"reverb"> | null = null;
