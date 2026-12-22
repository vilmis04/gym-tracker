import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { subscribeToEcho } from "@/lib/realtime/echo";
import { createFakeEcho } from "@tests/helpers/fake-echo";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import { SessionSyncStatus } from "./session-sync-status";
import {
  SESSION_CHANGED_EVENT,
  SYNC_THROTTLE_MS,
  useSessionSync,
} from "./use-session-sync";

import type { SessionParticipant } from "../sessions.types";

vi.mock("@/lib/realtime/echo", () => ({
  subscribeToEcho: vi.fn(),
  getSocketId: vi.fn(),
}));

const SESSION_ID = "5381f78e-c7b7-4621-8a36-09447f856845";
const CHANNEL = `sessions.${SESSION_ID}`;
const ME = "1";
const JONAS = "2";
const ONA = "3";

const createParticipant = (
  id: string,
  displayName: string,
  inviteStatus: SessionParticipant["inviteStatus"] = "accepted",
): SessionParticipant => ({
  user: { id, displayName, avatarUrl: null },
  role: id === JONAS ? "owner" : "participant",
  inviteStatus,
  respondedAt: null,
});

const PARTICIPANTS = [
  createParticipant(JONAS, "Jonas Jonaitis"),
  createParticipant(ME, "Rūta Žemaitė"),
  createParticipant(ONA, "Ona Onaitė", "invited"),
];

const LOG_RELOAD = expect.objectContaining({ only: ["loggedExercises"] });
const SESSION_RELOAD = expect.objectContaining({
  only: [
    "session",
    "isOwner",
    "inviteStatus",
    "canReopen",
    "isLocked",
    "loggedExercises",
  ],
});

const SyncedPage = ({ isEnabled = true }: { isEnabled?: boolean }) => {
  const sync = useSessionSync({ sessionId: SESSION_ID, isEnabled });
  return <SessionSyncStatus participants={PARTICIPANTS} {...sync} />;
};

let fakeEcho: ReturnType<typeof createFakeEcho>;

const renderSync = ({
  isEnabled = true,
  locale = "en",
}: { isEnabled?: boolean; locale?: "en" | "lt" } = {}) => {
  const { reload } = stubInertiaPage({
    url: `/${locale}/sessions/${SESSION_ID}`,
    user: createTestUser({ id: ME }),
  });
  const view = renderWithIntl(<SyncedPage isEnabled={isEnabled} />, {
    locale,
  });
  return { reload, ...view };
};

const broadcastChange = (change: string, sessionId = SESSION_ID) =>
  fakeEcho.broadcast(CHANNEL, SESSION_CHANGED_EVENT, {
    sessionId,
    change,
    actorId: JONAS,
    sessionExerciseId: null,
    setIds: [],
    participantId: null,
  });

const goOffline = (isOffline: boolean) => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(!isOffline);
  act(() => window.dispatchEvent(new Event(isOffline ? "offline" : "online")));
};

describe("useSessionSync", () => {
  beforeEach(() => {
    fakeEcho = createFakeEcho();
    vi.mocked(subscribeToEcho).mockImplementation(fakeEcho.subscribe);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("joins the session's presence channel and leaves it on unmount", () => {
    const { unmount } = renderSync();

    expect(fakeEcho.spies.join).toHaveBeenCalledExactlyOnceWith(CHANNEL);
    unmount();
    expect(fakeEcho.spies.leave).toHaveBeenCalledExactlyOnceWith(CHANNEL);
  });

  it("subscribes to nothing for someone who isn't a member", () => {
    const { reload } = renderSync({ isEnabled: false });

    act(() => window.dispatchEvent(new Event("focus")));

    expect(fakeEcho.spies.join).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(["exercises", "sets", "notes"])(
    "reloads only the logged exercises when %s change",
    (change) => {
      const { reload } = renderSync();

      broadcastChange(change);

      expect(reload).toHaveBeenCalledExactlyOnceWith(LOG_RELOAD);
    },
  );

  it.each(["session", "participants"])(
    "reloads the session's props too when its %s change",
    (change) => {
      const { reload } = renderSync();

      broadcastChange(change);

      expect(reload).toHaveBeenCalledExactlyOnceWith(SESSION_RELOAD);
    },
  );

  it("ignores another session's changes and unreadable ones", () => {
    const { reload } = renderSync();

    broadcastChange("sets", "another-session");
    broadcastChange("weather");
    fakeEcho.broadcast(CHANNEL, SESSION_CHANGED_EVENT, null);

    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads a burst once at once and once afterwards, with the widest scope asked", async () => {
    vi.useFakeTimers();
    const { reload } = renderSync();

    broadcastChange("sets");
    broadcastChange("sets");
    broadcastChange("session");
    broadcastChange("notes");
    expect(reload).toHaveBeenCalledExactlyOnceWith(LOG_RELOAD);

    await act(() => vi.advanceTimersByTimeAsync(SYNC_THROTTLE_MS));
    expect(reload).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenLastCalledWith(SESSION_RELOAD);

    await act(() => vi.advanceTimersByTimeAsync(SYNC_THROTTLE_MS));
    broadcastChange("sets");
    expect(reload).toHaveBeenLastCalledWith(LOG_RELOAD);
  });

  it("reloads everything when the tab comes back, the browser is online again or the connection is back", async () => {
    vi.useFakeTimers();
    const { reload } = renderSync();

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(reload).toHaveBeenCalledExactlyOnceWith(SESSION_RELOAD);
    await act(() => vi.advanceTimersByTimeAsync(SYNC_THROTTLE_MS));

    goOffline(false);
    await act(() => vi.advanceTimersByTimeAsync(SYNC_THROTTLE_MS));

    // The first connection isn't a reconnect.
    fakeEcho.changeState("connected");
    fakeEcho.changeState("unavailable");
    fakeEcho.changeState("connected");
    await act(() => vi.advanceTimersByTimeAsync(SYNC_THROTTLE_MS));

    expect(reload).toHaveBeenCalledTimes(4);
    expect(reload).toHaveBeenLastCalledWith(SESSION_RELOAD);
  });

  it("shows the other members who have the session open", () => {
    renderSync();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();

    // Me and an unreadable member don't count; an invitee can't be there.
    fakeEcho.here(CHANNEL, [{ id: ME }, { id: JONAS }, { name: "?" }]);
    const viewers = screen.getByRole("list", { name: "Here now" });
    expect(within(viewers).getAllByRole("img")).toHaveLength(1);
    expect(
      within(viewers).getByRole("img", { name: "Jonas Jonaitis" }),
    ).toBeInTheDocument();

    fakeEcho.leaving(CHANNEL, { id: JONAS });
    expect(screen.queryByRole("list")).not.toBeInTheDocument();

    fakeEcho.joining(CHANNEL, { id: JONAS });
    expect(screen.getByRole("list", { name: "Here now" })).toBeInTheDocument();
  });

  it("says it's offline only while the browser is offline or the connection can't be reached", () => {
    renderSync({ locale: "lt" });
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    fakeEcho.here(CHANNEL, [{ id: JONAS }]);
    goOffline(true);
    expect(status).toHaveTextContent(
      "Nėra ryšio – pakeitimai bus sinchronizuoti",
    );
    // Who is there can't be known offline.
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    goOffline(false);
    expect(status).toBeEmptyDOMElement();

    fakeEcho.changeState("unavailable");
    expect(status).toHaveTextContent("Nėra ryšio");
    fakeEcho.changeState("connecting");
    expect(status).toBeEmptyDOMElement();
  });

  it("still reloads and says it's offline while live updates are off", () => {
    vi.mocked(subscribeToEcho).mockReturnValue(() => {});
    const { reload } = renderSync();

    act(() => window.dispatchEvent(new Event("focus")));
    goOffline(true);

    expect(reload).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Offline – changes will sync",
    );
  });
});
