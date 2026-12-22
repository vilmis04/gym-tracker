import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  saveLocaleToProfile,
  saveThemeToProfile,
} from "@/components/common/preferences/preference-saving";
import { ThemeProvider } from "@/components/common/theme/theme-provider";
import { SIGN_OUT_PATH } from "@/lib/auth/auth-routes";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { SharedUser } from "@/lib/inertia/shared-props.types";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import { AccountMenu } from "./account-menu";

vi.mock("@/components/common/preferences/preference-saving", () => ({
  saveLocaleToProfile: vi.fn(),
  saveThemeToProfile: vi.fn(),
}));

const renderMenu = (
  locale: Locale = "en",
  url = `/${locale}/sessions/123`,
  user: SharedUser | null = createTestUser(),
) => {
  const router = stubInertiaPage({ url, user });
  renderWithIntl(
    <ThemeProvider>
      <AccountMenu />
    </ThemeProvider>,
    { locale },
  );
  return router;
};

const VISIT_OPTIONS = { replace: true, preserveScroll: true };

// Plain items and radio items, in document order.
const getMenuItemNames = () =>
  Array.from(
    screen.getByRole("menu").querySelectorAll('[role^="menuitem"]'),
    (item) => item.textContent?.trim() ?? "",
  );

describe("AccountMenu", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("opens with Enter and the arrow keys reach every item in order", async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole("button", {
      name: "Account, language and theme",
    });

    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(getMenuItemNames()).toEqual([
      "Lietuvių",
      "English",
      "Light",
      "Dark",
      "System",
      "Exercises",
      "Settings",
      "Sign out",
    ]);
    const visitedItems: string[] = [];
    for (let i = 0; i < 8; i++) {
      visitedItems.push(document.activeElement?.textContent?.trim() ?? "");
      await user.keyboard("{ArrowDown}");
    }
    expect(visitedItems).toEqual(getMenuItemNames());
    // The last item keeps focus (Radix menus don't wrap by default).
    expect(document.activeElement).toHaveTextContent("Sign out");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Account, language and theme" }),
    ).toHaveFocus();
  });

  it("opens with Space and names the language and theme groups", async () => {
    const user = userEvent.setup();
    renderMenu();
    screen.getByRole("button", { name: "Account, language and theme" }).focus();

    await user.keyboard(" ");

    expect(screen.getByRole("group", { name: "Language" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Theme" })).toBeVisible();
    expect(
      screen.getByRole("menuitemradio", { name: "English" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("menuitemradio", { name: "Lietuvių" }),
    ).toHaveAttribute("lang", "lt");
  });

  it("switches the theme from the keyboard and stays open", async () => {
    const user = userEvent.setup();
    renderMenu();
    screen.getByRole("button", { name: "Account, language and theme" }).focus();
    await user.keyboard("{Enter}");

    // Lietuvių → English → Light → Dark
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toHaveTextContent("Dark");
    await user.keyboard("{Enter}");

    expect(document.documentElement).toHaveClass("dark");
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    expect(
      screen.getByRole("menuitemradio", { name: "System" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("opens the same page and query in the other language and closes", async () => {
    const user = userEvent.setup();
    const { visit } = renderMenu("lt", "/lt/sessions/123?tab=x");
    screen.getByRole("button", { name: "Paskyra, kalba ir tema" }).focus();
    await user.keyboard("{Enter}");

    await user.keyboard("{ArrowDown}{Enter}");

    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/en/sessions/123?tab=x",
      VISIT_OPTIONS,
    );
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("does not navigate when the current language is picked", async () => {
    const user = userEvent.setup();
    const { visit } = renderMenu("lt", "/lt/dashboard");
    await user.click(
      screen.getByRole("button", { name: "Paskyra, kalba ir tema" }),
    );

    await user.click(screen.getByRole("menuitemradio", { name: "Lietuvių" }));

    expect(visit).not.toHaveBeenCalled();
  });

  it("links to the exercise library and settings in the current language", async () => {
    const user = userEvent.setup();
    renderMenu("lt");
    await user.click(
      screen.getByRole("button", { name: "Paskyra, kalba ir tema" }),
    );

    expect(
      screen.getByRole("menuitem", { name: "Nustatymai" }),
    ).toHaveAttribute("href", "/lt/settings");
    expect(screen.getByRole("menuitem", { name: "Pratimai" })).toHaveAttribute(
      "href",
      "/lt/exercises",
    );
    expect(getMenuItemNames()).toEqual([
      "Lietuvių",
      "English",
      "Šviesi",
      "Tamsi",
      "Kaip sistemoje",
      "Pratimai",
      "Nustatymai",
      "Atsijungti",
    ]);
  });

  it("shows the signed-in user on the button and at the top of the menu", async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole("button", {
      name: "Account, language and theme",
    });

    // Initials on a pastel fill (no photo); the button keeps its own name.
    expect(trigger.querySelector("[data-initials='RŽ']")).toBeInTheDocument();
    await user.click(trigger);

    expect(screen.getByRole("menu")).toHaveTextContent(
      /^Rūta Žemaitėruta@example\.com/,
    );
  });

  it("signs out (the server then opens the landing page)", async () => {
    const user = userEvent.setup();
    const { post } = renderMenu("lt", "/lt/sessions");
    await user.click(
      screen.getByRole("button", { name: "Paskyra, kalba ir tema" }),
    );

    await user.click(screen.getByRole("menuitem", { name: "Atsijungti" }));

    expect(post).toHaveBeenCalledExactlyOnceWith(SIGN_OUT_PATH);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("shows the icon and a disabled sign out without a signed-in user", async () => {
    const user = userEvent.setup();
    renderMenu("en", "/en/sessions", null);
    const trigger = screen.getByRole("button", {
      name: "Account, language and theme",
    });

    expect(trigger).toHaveTextContent("");
    await user.click(trigger);

    expect(screen.getByRole("menuitem", { name: "Sign out" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(getMenuItemNames()[0]).toBe("Lietuvių");
  });

  it("saves the picked language and theme to the profile when signed in", async () => {
    const user = userEvent.setup();
    renderMenu("lt", "/lt/dashboard");
    await user.click(
      screen.getByRole("button", { name: "Paskyra, kalba ir tema" }),
    );

    await user.click(screen.getByRole("menuitemradio", { name: "Tamsi" }));
    await user.click(screen.getByRole("menuitemradio", { name: "English" }));

    expect(saveThemeToProfile).toHaveBeenCalledExactlyOnceWith("dark");
    expect(saveLocaleToProfile).toHaveBeenCalledExactlyOnceWith("en");
  });

  it("only applies the choice on this device without a signed-in user", async () => {
    const user = userEvent.setup();
    const { visit } = renderMenu("en", "/en/dashboard", null);
    await user.click(
      screen.getByRole("button", { name: "Account, language and theme" }),
    );

    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Lietuvių" }));

    expect(document.documentElement).toHaveClass("dark");
    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/lt/dashboard",
      VISIT_OPTIONS,
    );
    expect(saveThemeToProfile).not.toHaveBeenCalled();
    expect(saveLocaleToProfile).not.toHaveBeenCalled();
  });
});
