import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  saveLocaleToProfile,
  saveThemeToProfile,
} from "@/components/common/preferences/preference-saving";
import { ThemeProvider } from "@/components/common/theme/theme-provider";
import { GOOGLE_ACCOUNT_URL, SIGN_OUT_PATH } from "@/lib/auth/auth-routes";
import type { Locale } from "@/lib/i18n/i18n.types";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { AccountCard } from "./account-card";
import { PreferencesCard } from "./preferences-card";
import { SignOutButton } from "./sign-out-button";
import { YourDataCard } from "./your-data-card";

vi.mock("@/components/common/preferences/preference-saving", () => ({
  saveLocaleToProfile: vi.fn(),
  saveThemeToProfile: vi.fn(),
}));

const renderSettings = (locale: Locale = "en") => {
  const router = stubInertiaPage({ url: `/${locale}/settings` });
  renderWithIntl(
    <ThemeProvider>
      <AccountCard
        name="Rūta Žemaitė"
        email="ruta@example.com"
        avatarUrl={null}
      />
      <PreferencesCard />
      <YourDataCard />
      <SignOutButton />
    </ThemeProvider>,
    { locale },
  );
  return router;
};

describe("settings page sections", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("has one heading per section", () => {
    renderSettings();

    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map(({ textContent }) => textContent?.trim()),
    ).toEqual(["Account", "Preferences", "Your data"]);
  });

  it("shows the name and email as text that can't be edited", () => {
    renderSettings();

    expect(screen.getByText("Rūta Žemaitė")).toBeInTheDocument();
    expect(screen.getByText("ruta@example.com")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Managed by Google: your name, email and photo come from your Google account.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    // The initials avatar is decorative: the name is written next to it.
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("links to the Google account in a new tab", () => {
    renderSettings();

    const link = screen.getByRole("link", { name: "Manage account" });
    expect(link).toHaveAttribute("href", GOOGLE_ACCOUNT_URL);
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("switches and saves the language and the theme", async () => {
    const user = userEvent.setup();
    const { visit } = renderSettings("lt");

    await user.click(screen.getByRole("radio", { name: "Tamsi" }));
    await user.click(screen.getByRole("radio", { name: "English" }));

    expect(document.documentElement).toHaveClass("dark");
    expect(saveThemeToProfile).toHaveBeenCalledExactlyOnceWith("dark");
    expect(visit).toHaveBeenCalledExactlyOnceWith("/en/settings", {
      replace: true,
      preserveScroll: true,
    });
    expect(saveLocaleToProfile).toHaveBeenCalledExactlyOnceWith("en");
  });

  it("names the language and theme groups in Lithuanian", () => {
    renderSettings("lt");

    expect(screen.getByRole("group", { name: "Kalba" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Tema" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Lietuvių" })).toBeChecked();
  });

  it("shows export and deletion as coming soon, not usable yet", () => {
    renderSettings();

    expect(screen.getByText(/^Coming soon:/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export data" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Delete account" }),
    ).toBeDisabled();
  });

  it("signs out (the server then opens the landing page)", async () => {
    const user = userEvent.setup();
    const { post } = renderSettings("lt");

    await user.click(screen.getByRole("button", { name: "Atsijungti" }));

    expect(post).toHaveBeenCalledExactlyOnceWith(SIGN_OUT_PATH);
  });
});
