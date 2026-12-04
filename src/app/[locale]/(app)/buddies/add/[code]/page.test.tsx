import { screen } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { describe, expect, it, vi } from "vitest";

import type { BuddyInvite } from "@/features/buddies/buddies.types";
import { getBuddyInvite } from "@/features/buddies/queries";
import type { Locale } from "@/lib/i18n/i18n.types";
import { MESSAGES } from "@/lib/i18n/messages";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import BuddyInvitePage, { generateMetadata } from "./page";

vi.mock("@/features/buddies/queries", () => ({ getBuddyInvite: vi.fn() }));
vi.mock("@/features/buddies/actions", () => ({
  sendBuddyRequest: vi.fn(),
  acceptBuddyRequest: vi.fn(),
  cancelBuddyRequest: vi.fn(),
}));
vi.mock("@/components/common/app-shell/account-menu", () => ({
  AccountMenu: () => null,
}));
// Vitest resolves `next-intl/server` to next-intl's throwing client stub (no
// `react-server` condition); stand in for the request's locale and messages.
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(),
  getTranslations: vi.fn(),
}));

const INVITE_CODE = "BH_3QjV5ihkxm2r5";

const renderPage = async (invite: BuddyInvite, locale: Locale = "en") => {
  vi.mocked(getLocale).mockResolvedValue(locale);
  vi.mocked(getTranslations).mockImplementation((async (namespace: "buddies") =>
    createTranslator({
      locale,
      messages: MESSAGES[locale],
      namespace,
    })) as unknown as typeof getTranslations);
  vi.mocked(getBuddyInvite).mockResolvedValue(invite);
  const page = await BuddyInvitePage({
    params: Promise.resolve({ locale, code: INVITE_CODE }),
    searchParams: Promise.resolve({}),
  });
  return renderWithIntl(page, { locale });
};

describe("BuddyInvitePage", () => {
  it("shows the inviter with Send request", async () => {
    await renderPage({
      status: "found",
      inviter: {
        id: "user_tomas",
        displayName: "Tomas Žukauskas",
        avatarUrl: null,
        relation: "none",
      },
    });

    expect(getBuddyInvite).toHaveBeenCalledWith(INVITE_CODE);
    expect(
      screen.getByRole("heading", { level: 1, name: "Buddy invite" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/en/buddies",
    );
    expect(
      screen.getByRole("button", { name: "Send request to Tomas Žukauskas" }),
    ).toBeVisible();
  });

  it.each([
    [
      "en",
      "Link no longer valid",
      "This invite link was replaced or doesn’t exist. Ask your friend for a new one, or find them by email or name.",
      "Go to Buddies",
    ],
    [
      "lt",
      "Nuoroda nebegalioja",
      "Ši kvietimo nuoroda pakeista arba neegzistuoja. Paprašykite draugo naujos arba raskite jį pagal el. paštą ar vardą.",
      "Eiti į draugų sąrašą",
    ],
  ] as const)(
    "says an unknown or regenerated link is no longer valid (%s)",
    async (locale, title, description, linkName) => {
      await renderPage({ status: "invalid" }, locale);

      expect(
        screen.getByRole("heading", { level: 2, name: title }),
      ).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(screen.getByRole("link", { name: linkName })).toHaveAttribute(
        "href",
        `/${locale}/buddies`,
      );
      expect(screen.queryByRole("button", { name: /request/i })).toBeNull();
    },
  );

  it("says when it is your own link", async () => {
    await renderPage({ status: "own" });

    expect(
      screen.getByRole("heading", { level: 2, name: "This is your link" }),
    ).toBeVisible();
    expect(
      screen.getByText(
        "Share it with friends: when they open it, they can send you a buddy request.",
      ),
    ).toBeVisible();
  });

  it("is titled Buddy invite", async () => {
    vi.mocked(getTranslations).mockImplementation((async () =>
      createTranslator({
        locale: "lt",
        messages: MESSAGES.lt,
        namespace: "buddies",
      })) as unknown as typeof getTranslations);

    expect(await generateMetadata()).toEqual({
      title: "Kvietimas tapti draugais",
    });
  });
});
