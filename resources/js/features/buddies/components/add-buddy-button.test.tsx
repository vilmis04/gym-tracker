import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountContext } from "@/components/common/auth/account-context";
import type { Account } from "@/components/common/auth/auth.types";
import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestAccount } from "@tests/helpers/test-account";

import { AddBuddyButton } from "./add-buddy-button";
import { BuddyConnectionsVersionContext } from "./buddy-connections-version";
import {
  acceptBuddyRequest,
  cancelBuddyRequest,
  regenerateInviteCode,
  sendBuddyRequest,
} from "../actions";
import { searchUsers } from "../search-users";

import type {
  BuddyRelation,
  BuddyRequest,
  UserSearchResult,
} from "../buddies.types";

vi.mock("../actions", () => ({
  sendBuddyRequest: vi.fn(),
  acceptBuddyRequest: vi.fn(),
  cancelBuddyRequest: vi.fn(),
  regenerateInviteCode: vi.fn(),
}));
vi.mock(import("../search-users"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchUsers: vi.fn(),
}));
vi.mock("@/components/common/auth/use-supabase-browser-client", () => ({
  useSupabaseBrowserClient: () => SUPABASE_CLIENT,
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SUPABASE_CLIENT = {};

const createResult = (relation: BuddyRelation): UserSearchResult => ({
  id: "user_tomas",
  displayName: "Tomas Žukauskas",
  avatarUrl: null,
  relation,
});

const RUTA_REQUEST: BuddyRequest = {
  connectionId: "8a6f9a3e-1d2b-4c5d-9e8f-0a1b2c3d4e5f",
  user: { id: "user_ruta", displayName: "Rūta Jonaitė", avatarUrl: null },
  sentAt: "2026-12-01T10:00:00Z",
};

const openSheet = async ({
  locale = "en",
  account = createTestAccount(),
  outgoingRequests = [],
  inviteCode = null,
}: {
  locale?: Locale;
  account?: Account | null;
  outgoingRequests?: readonly BuddyRequest[];
  inviteCode?: string | null;
} = {}) => {
  const user = userEvent.setup();
  renderWithIntl(
    <AccountContext value={account}>
      <AddBuddyButton
        outgoingRequests={outgoingRequests}
        inviteCode={inviteCode}
      />
    </AccountContext>,
    { locale },
  );
  const addBuddy = { en: "Add buddy", lt: "Pridėti draugą" }[locale];
  await user.click(screen.getByRole("button", { name: addBuddy }));
  return user;
};

/** Opens the sheet and searches for Tomas, who has `relation` to the user. */
const findTomas = async (relation: BuddyRelation) => {
  vi.mocked(searchUsers).mockResolvedValue([createResult(relation)]);
  const user = await openSheet();
  await user.type(screen.getByRole("searchbox"), "tomas");
  const results = await screen.findByRole("list", { name: "People found" });
  return { user, row: within(results).getByRole("listitem") };
};

describe("AddBuddyButton", () => {
  beforeEach(() => {
    vi.mocked(searchUsers).mockResolvedValue([]);
  });

  it("opens the sheet with the focused search field, its hint and a calm idle state", async () => {
    await openSheet({ locale: "lt" });

    const dialog = screen.getByRole("dialog", { name: "Pridėti draugą" });
    const field = within(dialog).getByRole("searchbox", {
      name: "El. paštas arba vardas",
    });
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(
      "Ieškokite pagal visą el. pašto adresą arba vardą",
    );
    expect(
      within(dialog).getByText(
        "Raskite draugus, kurie jau naudojasi Gym Tracker.",
      ),
    ).toBeVisible();
  });

  it("doesn't search fewer than 3 characters or before the user is loaded", async () => {
    const user = await openSheet({ account: null });

    await user.type(screen.getByRole("searchbox"), "tomas");
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "to");
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("searches the trimmed query once typing pauses, showing loading meanwhile", async () => {
    let resolveSearch = (_users: UserSearchResult[]) => {};
    vi.mocked(searchUsers).mockReturnValue(
      new Promise((resolve) => {
        resolveSearch = resolve;
      }),
    );
    const user = await openSheet();

    await user.type(screen.getByRole("searchbox"), " ruta@example.com ");

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    await waitFor(() => expect(searchUsers).toHaveBeenCalledOnce());
    expect(searchUsers).toHaveBeenCalledWith(
      SUPABASE_CLIENT,
      "ruta@example.com",
      { signal: expect.any(AbortSignal) },
    );
    resolveSearch([createResult("none")]);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "1 person found",
    );
  });

  it("shows a translated no-result state", async () => {
    const user = await openSheet();

    await user.type(screen.getByRole("searchbox"), "nobody");

    const noResults = "No one found. Check the email or try another name.";
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(noResults),
    );
    // Shown as an empty state; the status repeats it for screen readers.
    expect(
      screen.getByText(noResults, { selector: "p:not([role=status])" }),
    ).toBeVisible();
  });

  it("searches again, keeping the results, when buddy connections change elsewhere", async () => {
    vi.mocked(searchUsers)
      .mockResolvedValueOnce([createResult("none")])
      .mockResolvedValue([createResult("pending_in")]);
    const account = createTestAccount();
    const renderSheet = (version: number) => (
      <BuddyConnectionsVersionContext value={version}>
        <AccountContext value={account}>
          <AddBuddyButton outgoingRequests={[]} inviteCode={null} />
        </AccountContext>
      </BuddyConnectionsVersionContext>
    );
    const user = userEvent.setup();
    const { rerender } = renderWithIntl(renderSheet(0), { locale: "en" });
    await user.click(screen.getByRole("button", { name: "Add buddy" }));
    await user.type(screen.getByRole("searchbox"), "tomas");
    expect(
      await screen.findByRole("button", {
        name: "Send request to Tomas Žukauskas",
      }),
    ).toBeVisible();

    // E05-T06: Tomas sent a request meanwhile (realtime refresh).
    rerender(renderSheet(1));

    expect(
      screen.getByRole("list", { name: "People found" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: "Accept request from Tomas Žukauskas",
      }),
    ).toBeVisible();
    expect(searchUsers).toHaveBeenCalledTimes(2);
  });

  it("shows an error with Try again, which searches again", async () => {
    vi.mocked(searchUsers)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue([createResult("none")]);
    const user = await openSheet();
    await user.type(screen.getByRole("searchbox"), "tomas");

    await user.click(await screen.findByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("list", { name: "People found" }),
    ).toBeVisible();
    expect(searchUsers).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["none", "Send request to Tomas Žukauskas"],
    ["pending_in", "Accept request from Tomas Žukauskas"],
    ["pending_out", "Cancel request to Tomas Žukauskas"],
  ] as const)(
    "shows the action for the relation %s",
    async (relation, actionName) => {
      const { row } = await findTomas(relation);

      expect(within(row).getByRole("button")).toHaveAccessibleName(actionName);
    },
  );

  it("shows buddies and requested as status text", async () => {
    const { row } = await findTomas("buddy");

    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row).getByText("Buddies")).toBeVisible();
  });

  it("sends a request, then shows Requested with cancel at once", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "requested" },
    });
    const { user, row } = await findTomas("none");

    await user.click(within(row).getByRole("button", { name: /Send request/ }));

    expect(sendBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    expect(within(row).getByText("Requested")).toBeVisible();
    expect(
      within(row).getByRole("button", {
        name: "Cancel request to Tomas Žukauskas",
      }),
    ).toHaveFocus();
    expect(showToast).toHaveBeenCalledWith("Request sent to Tomas Žukauskas");
  });

  it("becomes buddies at once when Tomas had already asked", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "became_buddies" },
    });
    const { user, row } = await findTomas("none");

    await user.click(within(row).getByRole("button", { name: /Send request/ }));

    expect(within(row).getByText("Buddies")).toHaveFocus();
    expect(showToast).toHaveBeenCalledWith(
      "You and Tomas Žukauskas are now gym buddies",
    );
  });

  it("says when a declined request can be sent again", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "cooldown", allowedAt: "2026-12-24T08:00:00Z" },
    });
    const { user, row } = await findTomas("none");

    await user.click(within(row).getByRole("button", { name: /Send request/ }));

    expect(showToast).toHaveBeenCalledWith(
      "You can’t send Tomas Žukauskas a request yet",
      { description: "You can send a new one from December 24, 2026." },
    );
    expect(
      within(row).getByRole("button", { name: /Send request/ }),
    ).toBeVisible();
  });

  it("accepts Tomas's request", async () => {
    vi.mocked(acceptBuddyRequest).mockResolvedValue({
      ok: true,
      data: undefined,
    });
    const { user, row } = await findTomas("pending_in");

    await user.click(within(row).getByRole("button", { name: /Accept/ }));

    expect(acceptBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    expect(within(row).getByText("Buddies")).toBeVisible();
    expect(within(row).queryByText("Wants to be your gym buddy")).toBeNull();
  });

  it("cancels a sent request", async () => {
    vi.mocked(cancelBuddyRequest).mockResolvedValue({
      ok: true,
      data: undefined,
    });
    const { user, row } = await findTomas("pending_out");

    await user.click(within(row).getByRole("button", { name: /Cancel/ }));

    expect(cancelBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    expect(
      within(row).getByRole("button", { name: /Send request/ }),
    ).toHaveFocus();
    expect(showToast).toHaveBeenCalledWith(
      "Request to Tomas Žukauskas cancelled",
    );
  });

  it("reloads the results when the request changed meanwhile", async () => {
    vi.mocked(acceptBuddyRequest).mockResolvedValue({
      ok: false,
      error: "NOT_FOUND",
    });
    const { user, row } = await findTomas("pending_in");
    vi.mocked(searchUsers).mockResolvedValue([createResult("none")]);

    await user.click(within(row).getByRole("button", { name: /Accept/ }));

    expect(showToast).toHaveBeenCalledWith(
      "This request has changed. The list is up to date now.",
    );
    expect(
      await within(row).findByRole("button", { name: /Send request/ }),
    ).toBeVisible();
  });

  it.each([
    ["a failed action", { ok: false, error: "UNKNOWN" } as const],
    ["an action that throws", new Error("offline")],
  ])("shows a translated error for %s", async (_case, outcome) => {
    if (outcome instanceof Error)
      vi.mocked(sendBuddyRequest).mockRejectedValue(outcome);
    else vi.mocked(sendBuddyRequest).mockResolvedValue(outcome);
    const { user, row } = await findTomas("none");

    await user.click(within(row).getByRole("button", { name: /Send request/ }));

    expect(showToast).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
    expect(
      within(row).getByRole("button", { name: /Send request/ }),
    ).toBeVisible();
  });

  describe("sent requests", () => {
    const findRutaRow = () =>
      within(screen.getByRole("region", { name: "Sent requests" })).queryByRole(
        "listitem",
      );

    it("lists them with name, sent date and Cancel while the search is idle", async () => {
      const user = await openSheet({ outgoingRequests: [RUTA_REQUEST] });

      const row = findRutaRow();
      expect(row).toHaveTextContent("Rūta Jonaitė");
      expect(row).toHaveTextContent("Sent December 1, 2026");
      expect(
        within(row as HTMLElement).getByRole("button", {
          name: "Cancel request to Rūta Jonaitė",
        }),
      ).toHaveTextContent("Cancel");

      await user.type(screen.getByRole("searchbox"), "tomas");
      expect(
        screen.queryByRole("region", { name: "Sent requests" }),
      ).not.toBeInTheDocument();
    });

    it("shows an empty state in both languages", async () => {
      await openSheet({ locale: "lt" });

      const section = screen.getByRole("region", {
        name: "Išsiųsti kvietimai",
      });
      expect(section).toHaveTextContent("Čia matysite išsiųstus kvietimus.");
    });

    it("removes a cancelled request at once, then confirms it", async () => {
      let resolveCancel = (_result: { ok: true; data: undefined }) => {};
      vi.mocked(cancelBuddyRequest).mockReturnValue(
        new Promise((resolve) => {
          resolveCancel = resolve;
        }),
      );
      const user = await openSheet({ outgoingRequests: [RUTA_REQUEST] });

      await user.click(screen.getByRole("button", { name: /^Cancel request/ }));

      expect(cancelBuddyRequest).toHaveBeenCalledWith({ userId: "user_ruta" });
      expect(findRutaRow()).toBeNull();
      expect(
        screen.getByText("Requests you send will appear here."),
      ).toBeVisible();
      expect(
        screen.getByRole("heading", { name: "Sent requests" }),
      ).toHaveFocus();
      resolveCancel({ ok: true, data: undefined });
      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "Request to Rūta Jonaitė cancelled",
        ),
      );
    });

    it.each([
      ["UNKNOWN", "Something went wrong. Please try again."],
      ["NOT_FOUND", "This request has changed. The list is up to date now."],
    ] as const)(
      "rolls the row back and says why when cancelling fails (%s)",
      async (error, message) => {
        vi.mocked(cancelBuddyRequest).mockResolvedValue({ ok: false, error });
        const user = await openSheet({ outgoingRequests: [RUTA_REQUEST] });

        await user.click(
          screen.getByRole("button", { name: /^Cancel request/ }),
        );

        await waitFor(() => expect(showToast).toHaveBeenCalledWith(message));
        expect(findRutaRow()).toHaveTextContent("Rūta Jonaitė");
      },
    );
  });
  describe("share my invite", () => {
    const INVITE_CODE = "BH_3QjV5ihkxm2r5";
    const INVITE_URL = `http://localhost:3000/en/buddies/add/${INVITE_CODE}`;

    const findShareSection = () =>
      screen.getByRole("region", { name: "Share my invite" });

    const stubWebShare = (share: (data: ShareData) => Promise<void>) => {
      Object.defineProperty(navigator, "share", {
        value: vi.fn(share),
        configurable: true,
      });
      return navigator.share;
    };

    afterEach(() => {
      Reflect.deleteProperty(navigator, "share");
    });

    it("shows the QR code and the link above the sent requests while the search is idle", async () => {
      const user = await openSheet({ inviteCode: INVITE_CODE });

      const section = findShareSection();
      expect(
        within(section).getByRole("img", {
          name: "QR code of your invite link",
        }),
      ).toBeVisible();
      expect(section).toHaveTextContent(INVITE_URL);
      expect(
        section.compareDocumentPosition(
          screen.getByRole("region", { name: "Sent requests" }),
        ),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      await user.type(screen.getByRole("searchbox"), "tomas");
      expect(
        screen.queryByRole("region", { name: "Share my invite" }),
      ).not.toBeInTheDocument();
    });

    it("isn't shown without an invite code", async () => {
      await openSheet();

      expect(
        screen.queryByRole("region", { name: "Share my invite" }),
      ).not.toBeInTheDocument();
    });

    it("links to the configured site in the user's language", async () => {
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gymtracker.app");
      await openSheet({ locale: "lt", inviteCode: INVITE_CODE });

      expect(
        screen.getByRole("region", { name: "Pasidalinti kvietimu" }),
      ).toHaveTextContent(
        `https://gymtracker.app/lt/buddies/add/${INVITE_CODE}`,
      );
      vi.unstubAllEnvs();
    });

    it("copies the link where the browser can't share (desktop)", async () => {
      const user = await openSheet({ inviteCode: INVITE_CODE });

      expect(
        within(findShareSection()).queryByRole("button", { name: "Share" }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Copy link" }));

      expect(await navigator.clipboard.readText()).toBe(INVITE_URL);
      expect(showToast).toHaveBeenCalledWith("Link copied");
    });

    it("says so when copying fails", async () => {
      const user = await openSheet({ inviteCode: INVITE_CODE });
      vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
        new DOMException("Denied", "NotAllowedError"),
      );

      await user.click(screen.getByRole("button", { name: "Copy link" }));

      expect(showToast).toHaveBeenCalledWith(
        "Couldn’t copy the link. Select it and copy it yourself.",
      );
    });

    it("opens the system share sheet where the browser has one (mobile)", async () => {
      const share = stubWebShare(async () => {});
      const user = await openSheet({ inviteCode: INVITE_CODE });

      await user.click(screen.getByRole("button", { name: "Share" }));

      expect(share).toHaveBeenCalledWith({
        text: "Be my gym buddy on Gym Tracker",
        url: INVITE_URL,
      });
      expect(showToast).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible();
    });

    it("does nothing when the share sheet is closed, and copies when sharing fails", async () => {
      const share = stubWebShare(async () => {
        throw new DOMException("Cancelled", "AbortError");
      });
      const user = await openSheet({ inviteCode: INVITE_CODE });

      await user.click(screen.getByRole("button", { name: "Share" }));
      expect(showToast).not.toHaveBeenCalled();

      vi.mocked(share).mockRejectedValue(
        new DOMException("Not allowed", "NotAllowedError"),
      );
      await user.click(screen.getByRole("button", { name: "Share" }));
      expect(await navigator.clipboard.readText()).toBe(INVITE_URL);
      expect(showToast).toHaveBeenCalledWith("Link copied");
    });

    it("regenerates the link only after confirming", async () => {
      vi.mocked(regenerateInviteCode).mockResolvedValue({
        ok: true,
        data: "Xk-9aQ_0pLmN2bZr",
      });
      const user = await openSheet({ inviteCode: INVITE_CODE });

      await user.click(screen.getByRole("button", { name: "Regenerate link" }));
      const confirmation = screen.getByRole("alertdialog", {
        name: "Regenerate link?",
      });
      expect(confirmation).toHaveAccessibleDescription(
        "Your current link and QR code will stop working. Anyone you’ve shared them with will need the new one.",
      );
      await user.click(
        within(confirmation).getByRole("button", { name: "Cancel" }),
      );
      expect(regenerateInviteCode).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Regenerate link" }));
      await user.click(screen.getByRole("button", { name: "Regenerate" }));

      expect(regenerateInviteCode).toHaveBeenCalledOnce();
      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "New link ready. The old one no longer works.",
        ),
      );
    });

    it("says why regenerating failed", async () => {
      vi.mocked(regenerateInviteCode).mockResolvedValue({
        ok: false,
        error: "UNKNOWN",
      });
      const user = await openSheet({ locale: "lt", inviteCode: INVITE_CODE });

      await user.click(
        screen.getByRole("button", { name: "Sukurti naują nuorodą" }),
      );
      await user.click(screen.getByRole("button", { name: "Sukurti naują" }));

      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "Kažkas nepavyko. Bandykite dar kartą.",
        ),
      );
    });
  });
});
