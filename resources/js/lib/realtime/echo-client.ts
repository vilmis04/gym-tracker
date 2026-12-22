import Echo from "laravel-echo";
import Pusher from "pusher-js";

import { readCookie } from "@/lib/http/read-cookie";
import type { BroadcastingConfig } from "@/lib/inertia/shared-props.types";

/** The browser's connection to Reverb; `./echo` loads this and keeps the one. */
export function createEcho(config: BroadcastingConfig): Echo<"reverb"> {
  return new Echo({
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
}
