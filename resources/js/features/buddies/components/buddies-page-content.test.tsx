import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { Result } from "@/lib/result";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { BuddiesPageContent } from "./buddies-page-content";
import {
  acceptBuddyRequest,
  declineBuddyRequest,
  removeBuddy,
} from "../actions";

import type { Buddy, BuddyRequest } from "../buddies.types";

vi.mock("../actions", () => ({
  acceptBuddyRequest: vi.fn(),
  declineBuddyRequest: vi.fn(),
  removeBuddy: vi.fn(),
}));
// The empty state's Add-buddy sheet searches with it.
vi.mock("@/components/common/auth/use-supabase-browser-client", () => ({
  useSupabaseBrowserClient: () => ({}),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const TOMAS_REQUEST: BuddyRequest = {
  connectionId: "1c9d2f7a-3b4e-4f5a-8b6c-7d8e9f0a1b2c",
  user: { id: "user_tomas", displayName: "Tomas Žukauskas", avatarUrl: null },
  sentAt: "2026-12-02T08:00:00Z",
};

const ONA_BUDDY: Buddy = {
  connectionId: "2d0e3a8b-4c5f-4a6b-9c7d-8e9f0a1b2c3d",
  user: { id: "user_ona", displayName: "Ona Petraitė", avatarUrl: null },
  buddiesSince: "2026-11-20T12:00:00Z",
  lastTrainedTogetherAt: null,
};

const RUTA_REQUEST: BuddyRequest = {
  connectionId: "8a6f9a3e-1d2b-4c5d-9e8f-0a1b2c3d4e5f",
  user: { id: "user_ruta", displayName: "Rūta Jonaitė", avatarUrl: null },
  sentAt: "2026-12-01T10:00:00Z",
};

const renderContent = ({
  incomingRequests = [TOMAS_REQUEST],
  outgoingRequests = [],
  buddies = [ONA_BUDDY],
  locale = "en",
}: {
  incomingRequests?: readonly BuddyRequest[];
  outgoingRequests?: readonly BuddyRequest[];
  buddies?: readonly Buddy[];
  locale?: Locale;
} = {}) => {
  const user = userEvent.setup();
  const view = renderWithIntl(
    <BuddiesPageContent
      incomingRequests={incomingRequests}
      outgoingRequests={outgoingRequests}
      inviteCode={null}
      buddies={buddies}
    />,
    { locale },
  );
  return { user, ...view };
};

/** An action call that answers when the test says so. */
const deferAction = (
  action: typeof acceptBuddyRequest | typeof removeBuddy,
) => {
  let resolveAction = (_result: Result<undefined>) => {};
  vi.mocked(action).mockReturnValue(
    new Promise((resolve) => {
      resolveAction = resolve;
    }),
  );
  return (result: Result<undefined>) => resolveAction(result);
};

const queryRequestCards = () =>
  screen
    .queryAllByRole("listitem")
    .filter((item) => item.textContent?.includes("wants to be your gym buddy"));

/** The buddy rows' names in list order. */
const getBuddyNames = () =>
  within(screen.getByRole("list", { name: "Your buddies" }))
    .getAllByRole("listitem")
    .map((item) =>
      BUDDY_NAMES.find((name) => item.textContent?.includes(name)),
    );

const BUDDY_NAMES = ["Tomas Žukauskas", "Ona Petraitė"];

describe("BuddiesPageContent", () => {
  it("shows incoming requests as cards above the buddy list", () => {
    renderContent();

    const requests = screen.getByRole("list", { name: "Buddy requests" });
    const card = within(requests).getByRole("listitem");
    expect(card).toHaveTextContent(
      "Tomas Žukauskas wants to be your gym buddy",
    );
    expect(
      within(card).getByRole("button", {
        name: "Decline request from Tomas Žukauskas",
      }),
    ).toHaveTextContent("Decline");
    expect(
      within(card).getByRole("button", {
        name: "Accept request from Tomas Žukauskas",
      }),
    ).toHaveTextContent("Accept");
    const buddyRow = within(
      screen.getByRole("list", { name: "Your buddies" }),
    ).getByRole("listitem");
    expect(buddyRow).toHaveTextContent("Ona Petraitė");
    expect(buddyRow).toHaveTextContent("Buddies since November 20, 2026");
  });

  it("is translated to Lithuanian", () => {
    renderContent({ locale: "lt" });

    expect(
      screen.getByRole("list", { name: "Draugystės kvietimai" }),
    ).toHaveTextContent("Tomas Žukauskas kviečia tapti treniruočių draugais");
    expect(
      screen.getByRole("button", { name: "Atmesti kvietimą: Tomas Žukauskas" }),
    ).toBeVisible();
  });

  it("moves an accepted request to the buddy list at once", async () => {
    const answer = deferAction(acceptBuddyRequest);
    const { user, container } = renderContent();

    await user.click(screen.getByRole("button", { name: /^Accept request/ }));

    expect(acceptBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    expect(queryRequestCards()).toHaveLength(0);
    // Not trained together yet: in name order.
    expect(getBuddyNames()).toEqual(["Ona Petraitė", "Tomas Žukauskas"]);
    // Focus doesn't fall back to the page when the card goes away.
    expect(container.firstElementChild).toHaveFocus();
    answer({ ok: true, data: undefined });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "You and Tomas Žukauskas are now gym buddies",
      ),
    );
  });

  it("removes a declined request at once", async () => {
    const answer = deferAction(declineBuddyRequest);
    const { user } = renderContent();

    await user.click(screen.getByRole("button", { name: /^Decline request/ }));

    expect(declineBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    expect(queryRequestCards()).toHaveLength(0);
    expect(getBuddyNames()).toEqual(["Ona Petraitė"]);
    answer({ ok: true, data: undefined });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Request from Tomas Žukauskas declined",
      ),
    );
  });

  it("shows the server's lists once the page re-renders", async () => {
    vi.mocked(acceptBuddyRequest).mockResolvedValue({
      ok: true,
      data: undefined,
    });
    const { user, rerender } = renderContent();

    await user.click(screen.getByRole("button", { name: /^Accept request/ }));
    // What `refresh()` renders after the action.
    rerender(
      <BuddiesPageContent
        incomingRequests={[]}
        outgoingRequests={[]}
        inviteCode={null}
        buddies={[
          { ...ONA_BUDDY, connectionId: TOMAS_REQUEST.connectionId },
          ONA_BUDDY,
        ]}
      />,
    );

    await waitFor(() => expect(queryRequestCards()).toHaveLength(0));
    expect(
      screen.queryByRole("list", { name: "Buddy requests" }),
    ).not.toBeInTheDocument();
  });

  it("rolls back with a toast when the action fails", async () => {
    vi.mocked(acceptBuddyRequest).mockResolvedValue({
      ok: false,
      error: "UNKNOWN",
    });
    const { user } = renderContent();

    await user.click(screen.getByRole("button", { name: /^Accept request/ }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      ),
    );
    // useOptimistic reverts only once the transition has ended, in a render
    // after the toast: wait for it rather than racing it (flaky under load).
    await waitFor(() => expect(queryRequestCards()).toHaveLength(1));
    expect(getBuddyNames()).toEqual(["Ona Petraitė"]);
  });

  it("says the request changed when it was cancelled or answered meanwhile", async () => {
    vi.mocked(declineBuddyRequest).mockResolvedValue({
      ok: false,
      error: "NOT_FOUND",
    });
    const { user } = renderContent();

    await user.click(screen.getByRole("button", { name: /^Decline request/ }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This request has changed. The list is up to date now.",
      ),
    );
  });

  it("shows one empty state with Add buddy without requests or buddies", async () => {
    const { user } = renderContent({
      incomingRequests: [],
      outgoingRequests: [RUTA_REQUEST],
      buddies: [],
    });

    expect(
      screen.getByText("Your gym buddies and buddy requests will appear here."),
    ).toBeVisible();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add buddy" }));
    const sheet = await screen.findByRole("dialog", { name: "Add buddy" });
    expect(within(sheet).getByRole("searchbox")).toBeVisible();
    expect(sheet).toHaveTextContent("Rūta Jonaitė");
  });

  it("shows only the buddy list without requests", () => {
    renderContent({ incomingRequests: [] });

    expect(
      screen.queryByRole("list", { name: "Buddy requests" }),
    ).not.toBeInTheDocument();
    expect(getBuddyNames()).toEqual(["Ona Petraitė"]);
  });

  describe("removing a buddy", () => {
    const openRemoveDialog = async (
      user: ReturnType<typeof userEvent.setup>,
    ) => {
      await user.click(
        screen.getByRole("button", { name: "More actions for Ona Petraitė" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Remove buddy" }),
      );
      return screen.findByRole("alertdialog", { name: "Remove buddy?" });
    };

    it("asks for confirmation, then removes the row at once", async () => {
      const remove = deferAction(removeBuddy);
      const { user, container } = renderContent({ incomingRequests: [] });

      const dialog = await openRemoveDialog(user);
      expect(dialog).toHaveTextContent(
        "You and Ona Petraitė will no longer be gym buddies. Your past sessions together and their data stay as they are for both of you.",
      );
      expect(removeBuddy).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole("button", { name: "Remove" }));

      await waitFor(() =>
        expect(removeBuddy).toHaveBeenCalledWith({
          connectionId: ONA_BUDDY.connectionId,
        }),
      );
      expect(
        screen.queryByRole("list", { name: "Your buddies" }),
      ).not.toBeInTheDocument();
      expect(container.firstElementChild).toHaveFocus();
      remove({ ok: true, data: undefined });
      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "Ona Petraitė removed from your buddies",
        ),
      );
    });

    it("keeps the buddy and returns focus to ⋯ when cancelled", async () => {
      const { user } = renderContent({ incomingRequests: [] });

      const dialog = await openRemoveDialog(user);
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "More actions for Ona Petraitė" }),
        ).toHaveFocus(),
      );
      expect(removeBuddy).not.toHaveBeenCalled();
      expect(getBuddyNames()).toEqual(["Ona Petraitė"]);
    });

    it("rolls back with a toast when removing fails", async () => {
      vi.mocked(removeBuddy).mockResolvedValue({
        ok: false,
        error: "UNKNOWN",
      });
      const { user } = renderContent({ incomingRequests: [] });

      const dialog = await openRemoveDialog(user);
      await user.click(within(dialog).getByRole("button", { name: "Remove" }));

      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "Something went wrong. Please try again.",
        ),
      );
      // The revert renders after the transition ends (after the toast).
      await waitFor(() => expect(getBuddyNames()).toEqual(["Ona Petraitė"]));
    });

    it("is translated to Lithuanian", async () => {
      const { user } = renderContent({ incomingRequests: [], locale: "lt" });

      await user.click(
        screen.getByRole("button", { name: "Daugiau veiksmų: Ona Petraitė" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Pašalinti draugą" }),
      );
      const dialog = await screen.findByRole("alertdialog", {
        name: "Pašalinti draugą?",
      });
      expect(
        within(dialog).getByRole("button", { name: "Pašalinti" }),
      ).toBeVisible();
    });
  });
});
