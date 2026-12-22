import { usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";

import { reloadInBackground } from "@/lib/inertia/reload-in-background";
import { subscribeToEcho } from "@/lib/realtime/echo";
import { createThrottle } from "@/lib/utils/create-throttle";

import { sessionChangedSchema, sessionViewerSchema } from "../schemas";

import type { SessionSync, SessionSyncOptions } from "../sessions.types";
import type Echo from "laravel-echo";

/** At most two reloads a second for a burst of changes. */
export const SYNC_THROTTLE_MS = 500;

/** The broadcast of a changed session (events/sessions.go). */
export const SESSION_CHANGED_EVENT = "SessionChanged";

/**
 * Keeps an open session page in step with its other members (E08-T07).
 * The page subscribes to the session's presence channel (members only,
 * routes/channels.go) and, as the buddy notifications do, reloads its
 * props instead of patching them, so what shows is always the server's:
 *
 * - a change of exercises, sets or notes reloads `loggedExercises` (this
 *   device's unsaved sets and notes stay on top: `useSetLog`, `useNoteLog`
 *   match them by id; an open note field keeps what is typed);
 * - a change of the session or its participants reloads the session's
 *   props too (status, lock, participants: the last attempts refetch for a
 *   new participant, `useLastAttempts`);
 * - the tab coming back, the browser coming online and the live connection
 *   coming back reload both, since changes made meanwhile aren't replayed.
 *
 * Reloads are throttled ({@link SYNC_THROTTLE_MS}): the first goes at once,
 * the rest of a burst become one. The tab that made a change doesn't hear
 * it (the server leaves its socket out). Returns who has the session open
 * and whether this device is offline.
 */
export function useSessionSync({
  sessionId,
  isEnabled,
}: SessionSyncOptions): SessionSync {
  const { broadcasting } = usePage().props;
  const [viewerIds, setViewerIds] = useState<ReadonlySet<string>>(NO_VIEWERS);
  const [isBrowserOffline, setIsBrowserOffline] = useState(
    () => !navigator.onLine,
  );
  const [isSocketUnavailable, setIsSocketUnavailable] = useState(false);

  useEffect(() => {
    if (!isEnabled) return;

    let shouldReloadSession = false;
    const reloadThrottle = createThrottle(() => {
      reloadInBackground({
        only: shouldReloadSession ? SESSION_PROPS : LOG_PROPS,
      });
      shouldReloadSession = false;
    }, SYNC_THROTTLE_MS);
    const requestReload = (isSessionChange: boolean) => {
      shouldReloadSession ||= isSessionChange;
      reloadThrottle.request();
    };
    const reloadOnReturn = () => {
      if (document.visibilityState === "visible") requestReload(true);
    };
    const handleOnline = () => {
      setIsBrowserOffline(false);
      requestReload(true);
    };
    const handleOffline = () => setIsBrowserOffline(true);
    window.addEventListener("focus", reloadOnReturn);
    document.addEventListener("visibilitychange", reloadOnReturn);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const stopListening = subscribeToEcho(broadcasting, (echo) =>
      listenToSession(echo, sessionId, {
        onChange: (payload) => {
          const changed = sessionChangedSchema.safeParse(payload);
          if (!changed.success || changed.data.sessionId !== sessionId) return;
          requestReload(SESSION_CHANGES.has(changed.data.change));
        },
        onViewersChange: setViewerIds,
        onReconnected: () => requestReload(true),
        onAvailabilityChange: (isAvailable) =>
          setIsSocketUnavailable(!isAvailable),
      }),
    );

    return () => {
      stopListening();
      reloadThrottle.cancel();
      setViewerIds(NO_VIEWERS);
      setIsSocketUnavailable(false);
      window.removeEventListener("focus", reloadOnReturn);
      document.removeEventListener("visibilitychange", reloadOnReturn);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [broadcasting, isEnabled, sessionId]);

  return {
    viewerIds,
    isOffline: isEnabled && (isBrowserOffline || isSocketUnavailable),
  };
}

const LOG_PROPS = ["loggedExercises"];
const SESSION_PROPS = [
  "session",
  "isOwner",
  "inviteStatus",
  "canReopen",
  "isLocked",
  "loggedExercises",
];
// Changes that reach beyond the logged exercises.
const SESSION_CHANGES = new Set(["participants", "session"]);
const NO_VIEWERS: ReadonlySet<string> = new Set();

// Pusher's states once a connection attempt timed out (`unavailable`) or
// WebSockets don't work at all (`failed`).
const UNAVAILABLE_STATES = new Set(["unavailable", "failed"]);

const listenToSession = (
  echo: Echo<"reverb">,
  sessionId: string,
  {
    onChange,
    onViewersChange,
    onReconnected,
    onAvailabilityChange,
  }: {
    onChange: (payload: unknown) => void;
    onViewersChange: (viewerIds: ReadonlySet<string>) => void;
    onReconnected: () => void;
    onAvailabilityChange: (isAvailable: boolean) => void;
  },
): (() => void) => {
  const channelName = `sessions.${sessionId}`;
  let viewerIds = new Set<string>();
  const publishViewers = (next: Set<string>) => {
    viewerIds = next;
    onViewersChange(next);
  };
  echo
    .join(channelName)
    .here((members: unknown) => {
      const ids = Array.isArray(members) ? members.flatMap(readViewerId) : [];
      publishViewers(new Set(ids));
    })
    .joining((member: unknown) =>
      publishViewers(new Set([...viewerIds, ...readViewerId(member)])),
    )
    .leaving((member: unknown) => {
      const [leftId] = readViewerId(member);
      publishViewers(new Set([...viewerIds].filter((id) => id !== leftId)));
    })
    .listen(SESSION_CHANGED_EVENT, onChange);

  // Changes made while the connection was down are missed: reload once it
  // is back.
  const connection = echo.connector.pusher.connection;
  let hasConnected = connection.state === "connected";
  onAvailabilityChange(!UNAVAILABLE_STATES.has(connection.state));
  const handleStateChange = ({ current }: { current: string }) => {
    onAvailabilityChange(!UNAVAILABLE_STATES.has(current));
    if (current !== "connected") return;
    if (hasConnected) onReconnected();
    hasConnected = true;
  };
  connection.bind("state_change", handleStateChange);

  return () => {
    connection.unbind("state_change", handleStateChange);
    echo.leave(channelName);
  };
};

const readViewerId = (member: unknown): string[] => {
  const viewer = sessionViewerSchema.safeParse(member);
  return viewer.success ? [viewer.data.id] : [];
};
