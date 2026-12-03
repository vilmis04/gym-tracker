import { act, screen, waitFor } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountContext } from "@/components/common/auth/account-context";
import type { Account } from "@/components/common/auth/auth.types";
import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestAccount } from "@tests/helpers/test-account";

import { useBuddyConnectionsVersion } from "./buddy-connections-version";
import { BuddyNotifications } from "./buddy-notifications";
import { REFRESH_THROTTLE_MS } from "./use-buddy-notifications";
import { readUserDisplayName } from "../read-user-display-name";
import { subscribeToBuddyConnections } from "../subscribe-to-buddy-connections";

import type { BuddyConnectionsSubscriptionOptions } from "../buddies.types";

vi.mock(import("next/navigation"), async (importOriginal) => ({
  ...(await importOriginal()),
  useRouter: vi.fn(),
}));
vi.mock("../subscribe-to-buddy-connections", () => ({
  subscribeToBuddyConnections: vi.fn(),
}));
vi.mock("../read-user-display-name", () => ({
  readUserDisplayName: vi.fn(),
}));
vi.mock("@/components/common/auth/use-supabase-browser-client", () => ({
  useSupabaseBrowserClient: () => SUPABASE_CLIENT,
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SUPABASE_CLIENT = { realtime: { setAuth: vi.fn(async () => {}) } };
const ME = "user_ruta";
const JONAS = "user_jonas";
const CONNECTION_ID = "5381f78e-c7b7-4621-8a36-09447f856845";

const createChange = (
  eventType: "INSERT" | "UPDATE",
  row: Partial<Record<string, string | null>> = {},
) => ({
  eventType,
  new: {
    id: CONNECTION_ID,
    requester_id: JONAS,
    addressee_id: ME,
    status: "pending",
    created_at: "2026-12-03T11:38:42.17608+00:00",
    responded_at: null,
    ...row,
  },
  old: {},
  errors: null,
});

const ACCEPTED_CHANGE = createChange("UPDATE", {
  requester_id: ME,
  addressee_id: JONAS,
  status: "accepted",
  responded_at: "2026-12-03T11:38:43.688167+00:00",
});

const VersionProbe = () => <output>{useBuddyConnectionsVersion()}</output>;

const refresh = vi.fn();
const push = vi.fn();
const unsubscribe = vi.fn();

const renderNotifications = ({
  account = createTestAccount(),
  locale = "en",
}: { account?: Account | null; locale?: Locale } = {}) =>
  renderWithIntl(
    <AccountContext value={account}>
      <BuddyNotifications>
        <VersionProbe />
      </BuddyNotifications>
    </AccountContext>,
    { locale },
  );

/** The options of the latest subscription. */
const getSubscription = (): BuddyConnectionsSubscriptionOptions => {
  const options = vi.mocked(subscribeToBuddyConnections).mock.lastCall?.[1];
  if (!options) throw new Error("Not subscribed");
  return options;
};

const receive = (payload: unknown) =>
  act(() => getSubscription().onChange(payload));

describe("BuddyNotifications", () => {
  beforeEach(() => {
    refresh.mockReset();
    push.mockReset();
    unsubscribe.mockReset();
    SUPABASE_CLIENT.realtime.setAuth.mockClear();
    vi.mocked(useRouter).mockReturnValue({
      refresh,
      push,
      replace: vi.fn(),
      prefetch: vi.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    vi.mocked(subscribeToBuddyConnections).mockReturnValue(unsubscribe);
    vi.mocked(readUserDisplayName).mockResolvedValue("Jonas Jonaitis");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("listens to nothing while signed out", () => {
    renderNotifications({ account: null });

    expect(subscribeToBuddyConnections).not.toHaveBeenCalled();
  });

  it("listens to the signed-in user's connections and stops on unmount", () => {
    const { unmount } = renderNotifications();

    expect(subscribeToBuddyConnections).toHaveBeenCalledWith(
      SUPABASE_CLIENT,
      expect.objectContaining({ userId: ME }),
    );
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("refreshes and shows a toast with View for a new request", async () => {
    renderNotifications();

    await receive(createChange("INSERT"));

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("1");
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Jonas Jonaitis wants to be your gym buddy",
        {
          id: expect.stringContaining(CONNECTION_ID),
          action: { label: "View", onClick: expect.any(Function) },
        },
      ),
    );
    expect(readUserDisplayName).toHaveBeenCalledWith(SUPABASE_CLIENT, JONAS);

    act(() => vi.mocked(showToast).mock.lastCall?.[1]?.action?.onClick());
    expect(push.mock.lastCall?.[0]).toBe("/en/buddies");
  });

  it("shows a toast when the user's request is accepted, in Lithuanian too", async () => {
    renderNotifications({ locale: "lt" });

    await receive(ACCEPTED_CHANGE);

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Jūs ir Jonas Jonaitis dabar treniruočių draugai",
        { id: expect.stringContaining(CONNECTION_ID) },
      ),
    );
  });

  it("shows the same event once, however often it arrives", async () => {
    renderNotifications();

    await receive(createChange("INSERT"));
    await receive(createChange("INSERT"));
    await receive(ACCEPTED_CHANGE);
    await receive(ACCEPTED_CHANGE);

    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(2));
    // Give a duplicate the time to show up, too.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(showToast).toHaveBeenCalledTimes(2);
  });

  it("only refreshes for the user's own actions, declines, removals and unreadable changes", async () => {
    vi.useFakeTimers();
    renderNotifications();

    await receive(
      createChange("INSERT", { requester_id: ME, addressee_id: JONAS }),
    );
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    await receive({ eventType: "DELETE", old: { id: CONNECTION_ID } });
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    await receive({ eventType: "INSERT", new: {}, errors: ["Error 401"] });
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));

    expect(refresh).toHaveBeenCalledTimes(3);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("names nobody when the other user's name can't be read", async () => {
    vi.mocked(readUserDisplayName).mockResolvedValue(null);
    renderNotifications();

    await receive(createChange("INSERT"));
    await receive(ACCEPTED_CHANGE);

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(
        "You have a new buddy request",
        expect.objectContaining({ action: expect.anything() }),
      );
      expect(showToast).toHaveBeenCalledWith(
        "Your buddy request was accepted",
        {
          id: expect.any(String),
        },
      );
    });
  });

  it("refreshes a burst of changes once at once and once afterwards", async () => {
    vi.useFakeTimers();
    renderNotifications();

    await receive(
      createChange("INSERT", { requester_id: ME, addressee_id: JONAS }),
    );
    await receive({ eventType: "DELETE", old: { id: CONNECTION_ID } });
    await receive({ eventType: "DELETE", old: { id: CONNECTION_ID } });
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent("2");
  });

  it("refreshes and renews the realtime token when the tab comes back", async () => {
    vi.useFakeTimers();
    renderNotifications();

    // A phone waking up fires both.
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(SUPABASE_CLIENT.realtime.setAuth).toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_THROTTLE_MS));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does not refresh while the tab is hidden, or after unmount", () => {
    const visibilityState = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    const { unmount } = renderNotifications();

    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(refresh).not.toHaveBeenCalled();

    visibilityState.mockReturnValue("visible");
    unmount();
    window.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes when the channel joins again, not when it first joins", () => {
    renderNotifications();

    act(() => getSubscription().onSubscribed());
    expect(refresh).not.toHaveBeenCalled();

    act(() => getSubscription().onSubscribed());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("listens anew for another user", () => {
    const { rerender } = renderNotifications();

    rerender(
      <AccountContext
        value={createTestAccount({
          user: { id: "user_ona", name: "Ona", email: null, imageUrl: null },
        })}
      >
        <BuddyNotifications>
          <VersionProbe />
        </BuddyNotifications>
      </AccountContext>,
    );

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(getSubscription().userId).toBe("user_ona");
  });
});
