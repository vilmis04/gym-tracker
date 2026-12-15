import { beforeEach, describe, expect, it, vi } from "vitest";

import { THEME_STORAGE_KEY } from "@/components/common/theme/theme-preferences";
import { ThemeProvider } from "@/components/common/theme/theme-provider";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { SignedInFlash } from "@/lib/inertia/shared-props.types";
import { savePreferences } from "@/lib/profiles/save-preferences";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { ApplySavedPreferences } from "./apply-saved-preferences";

vi.mock("@/lib/profiles/save-preferences", () => ({
  savePreferences: vi.fn(async () => ({ ok: true, data: undefined })),
}));

const VISIT_OPTIONS = { replace: true, preserveScroll: true };

const renderAt = (
  url: string,
  locale: Locale,
  // `null`: a page without the flash.
  signedIn: SignedInFlash | null = { savedLocale: "en", savedTheme: "dark" },
) => {
  const router = stubInertiaPage({
    url,
    flash: signedIn === null ? {} : { signedIn },
  });
  const view = renderWithIntl(
    <ThemeProvider>
      <ApplySavedPreferences />
    </ThemeProvider>,
    { locale },
  );
  return { ...router, ...view };
};

describe("ApplySavedPreferences", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("applies the saved language and theme after signing in on a new device", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "light");

    const { visit } = renderAt("/lt/dashboard?tab=x", "lt");

    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/en/dashboard?tab=x",
      VISIT_OPTIONS,
    );
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    // Applying is not a new choice: nothing is saved back.
    expect(savePreferences).not.toHaveBeenCalled();
  });

  it("leaves this device's choice alone on later pages (no flash)", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "light");

    const { visit } = renderAt("/lt/settings", "lt", null);

    expect(visit).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveClass("light");
  });

  it("applies a flash once, also when the page re-renders", () => {
    const { visit, rerender } = renderAt("/lt/dashboard", "lt");

    rerender(
      <ThemeProvider>
        <ApplySavedPreferences />
      </ThemeProvider>,
    );

    expect(visit).toHaveBeenCalledOnce();
  });

  it("does nothing when this device already matches", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");

    const { visit } = renderAt("/en/sessions", "en");

    expect(visit).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveClass("dark");
  });

  it("saves this device's theme for a user without saved preferences", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");

    const { visit } = renderAt("/en/dashboard", "en", {
      savedLocale: null,
      savedTheme: null,
    });

    expect(visit).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveClass("dark");
    expect(savePreferences).toHaveBeenCalledExactlyOnceWith({ theme: "dark" });
  });

  it("doesn't save an unknown stored theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "neon");

    renderAt("/lt/dashboard", "lt", { savedLocale: null, savedTheme: null });

    expect(savePreferences).not.toHaveBeenCalled();
  });
});
