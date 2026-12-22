import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { SharedUser } from "@/lib/inertia/shared-props.types";
import { subscribeToEcho } from "@/lib/realtime/echo";
import { createFakeEcho } from "@tests/helpers/fake-echo";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import { useBuddyConnectionsVersion } from "./buddy-connections-version";
import { BuddyNotifications } from "./buddy-notifications";
import {
  BUDDY_ACCOUNT_DELETED_EVENT,
  BUDDY_CONNECTION_CHANGED_EVENT,
  REFRESH_THROTTLE_MS,
} from "./use-buddy-notifications";

vi.mock("@/lib/realtime/echo", () => ({
  subscribeToEcho: vi.fn(),
  getSocketId: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const ME = "1";
const JONAS = "2";
const CONNECTION_ID = "5381f78e-c7b7-4621-8a36-09447f856845";

const createChange = (change: Record<string, unknown> = {}) => ({
  connectionId: CONNECTION_ID,
  requesterId: JONAS,
  addresseeId: ME,
  requesterName: "Jonas Jonaitis",
  addresseeName: "Rūta Žemaitė",
  status: "pending",
  deleted: false,
  createdAt: "2026-12-03T11:38:42.176Z",
  respondedAt: null,
  ...change,
});

const ACCEPTED_CHANGE = createChange({
  requesterId: ME,
  addresseeId: JONAS,
  requesterName: "Rūta Žemaitė",
  addresseeName: "Jonas Jonaitis",
  status: "accepted",
  respondedAt: "2026-12-03T11:38:43.688Z",
});

const VersionProbe = () => <output>{useBuddyConnectionsVersion()}</output>;

const renderTree = () => (
  <BuddyNotifications>
    <VersionProbe />
  </BuddyNotifications>
);

let fakeEcho: ReturnType<typeof createFakeEcho>;

const broadcastChange = (userId: string, payload: unknown) =>
  fakeEcho.broadcast(
    `users.${userId}`,
    BUDDY_CONNECTION_CHANGED_EVENT,
    payload,
  );

const renderNotifications = ({
  user = createTestUser({ id: ME }),
  locale = "en",
}: { user?: SharedUser | null; locale?: Locale } = {}) => {
  const router = stubInertiaPage({ url: `/${locale}/dashboard`, user });
  const view = renderWithIntl(renderTree(), { locale });
  return { ...router, ...view };
};

describe("BuddyNotifications", () => {
  beforeEach(() => {
    fakeEcho = createFakeEcho();
    vi.mocked(subscribeToEcho).mockImplementation(fakeEcho.subscribe);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("listens to nothing while signed out", () => {
    renderNotifications({ user: null });

    expect(fakeEcho.spies.private).not.toHaveBeenCalled();
  });

  it("listens on the user's private channel and leaves it on unmount", () => {
    const { unmount } = renderNotifications();

    expect(fakeEcho.spies.private).toHaveBeenCalledWith(`users.${ME}`);
    unmount();
    expect(fakeEcho.spies.leave).toHaveBeenCalledExactlyOnceWith(`users.${ME}`);
  });

  it("still reloads when the tab comes back while live updates are off", () => {
    vi.mocked(subscribeToEcho).mockReturnValue(() => {});

    const { reload } = renderNotifications();
    act(() => window.dispatchEvent(new Event("focus")));

    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads and shows a toast with View for a new request", () => {
    const { reload, visit } = renderNotifications();

    broadcastChange(ME, createChange());

    expect(reload).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("1");
    expect(showToast).toHaveBeenCalledWith(
      "Jonas Jonaitis wants to be your gym buddy",
      {
        id: expect.stringContaining(CONNECTION_ID),
        action: { label: "View", onClick: expect.any(Function) },
      },
    );

    act(() => vi.mocked(showToast).mock.lastCall?.[1]?.action?.onClick());
    expect(visit).toHaveBeenCalledWith("/en/buddies");
  });

  it("shows a toast when the user's request is accepted, in Lithuanian too", () => {
    renderNotifications({ locale: "lt" });

    broadcastChange(ME, ACCEPTED_CHANGE);

    expect(showToast).toHaveBeenCalledWith(
      "Jūs ir Jonas Jonaitis dabar treniruočių draugai",
      { id: expect.stringContaining(CONNECTION_ID) },
    );
  });

  it("shows the same event once, however often it arrives", () => {
    renderNotifications();

    broadcastChange(ME, createChange());
    broadcastChange(ME, createChange());
    broadcastChange(ME, ACCEPTED_CHANGE);
    broadcastChange(ME, ACCEPTED_CHANGE);

    expect(showToast).toHaveBeenCalledTimes(2);
  });

  it("only reloads for the user's own actions, removals and unreadable payloads", async () => {
    vi.useFakeTimers();
    const { reload } = renderNotifications();

    broadcastChange(ME, createChange({ requesterId: ME, addresseeId: JONAS }));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    broadcastChange(ME, createChange({ deleted: true }));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    broadcastChange(ME, { connectionId: "nope" });
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));

    expect(reload).toHaveBeenCalledTimes(3);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("reloads without a toast when a buddy deleted their account", () => {
    const { reload } = renderNotifications();

    fakeEcho.broadcast(`users.${ME}`, BUDDY_ACCOUNT_DELETED_EVENT, {});

    expect(reload).toHaveBeenCalledOnce();
    expect(showToast).not.toHaveBeenCalled();
  });

  it("reloads a burst of changes once at once and once afterwards", async () => {
    vi.useFakeTimers();
    const { reload } = renderNotifications();

    broadcastChange(ME, createChange({ deleted: true }));
    broadcastChange(ME, createChange({ deleted: true }));
    broadcastChange(ME, createChange({ deleted: true }));
    expect(reload).toHaveBeenCalledOnce();

    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    expect(reload).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent("2");
  });

  it("reloads when the tab comes back", async () => {
    vi.useFakeTimers();
    const { reload } = renderNotifications();

    // A phone waking up fires both.
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(reload).toHaveBeenCalledOnce();
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload while the tab is hidden, or after unmount", () => {
    const visibilityState = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    const { reload, unmount } = renderNotifications();

    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(reload).not.toHaveBeenCalled();

    visibilityState.mockReturnValue("visible");
    unmount();
    window.dispatchEvent(new Event("focus"));
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads when the connection is back, not when it first connects", () => {
    const { reload } = renderNotifications();

    fakeEcho.changeState("connected");
    expect(reload).not.toHaveBeenCalled();

    fakeEcho.changeState("unavailable");
    fakeEcho.changeState("connected");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("listens anew for another user", () => {
    const { rerender } = renderNotifications();

    stubInertiaPage({
      url: "/en/dashboard",
      user: createTestUser({ id: "3" }),
    });
    rerender(renderTree());

    expect(fakeEcho.spies.leave).toHaveBeenCalledExactlyOnceWith(`users.${ME}`);
    expect(fakeEcho.spies.private).toHaveBeenLastCalledWith("users.3");
  });
});
