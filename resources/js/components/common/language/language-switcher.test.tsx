import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Locale } from "@/lib/i18n/i18n.types";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { LanguageSwitcher } from "./language-switcher";

import type { OnLocaleChange } from "./language.types";

const renderSwitcher = ({
  locale,
  url,
  onLocaleChange,
}: {
  locale: Locale;
  url: string;
  onLocaleChange?: OnLocaleChange;
}) => {
  const { visit } = stubInertiaPage({ url });
  renderWithIntl(<LanguageSwitcher onLocaleChange={onLocaleChange} />, {
    locale,
  });
  return { visit };
};

// The server remembers the language of the page it serves, so the switch
// only has to open it.
const VISIT_OPTIONS = { replace: true, preserveScroll: true };

describe("LanguageSwitcher", () => {
  it("is a labelled radio group of native names with the current language checked", () => {
    renderSwitcher({ locale: "lt", url: "/lt" });

    expect(screen.getByRole("group", { name: "Kalba" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Lietuvių" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "English" })).not.toBeChecked();
    expect(screen.getByText("Lietuvių").closest("label")).toHaveAttribute(
      "lang",
      "lt",
    );
    expect(screen.getByText("English").closest("label")).toHaveAttribute(
      "lang",
      "en",
    );
  });

  it("opens the same path and query in the picked language, and calls the save hook", async () => {
    const onLocaleChange = vi.fn<OnLocaleChange>();
    const user = userEvent.setup();
    const { visit } = renderSwitcher({
      locale: "lt",
      url: "/lt/sessions/123?tab=x",
      onLocaleChange,
    });

    await user.click(screen.getByRole("radio", { name: "English" }));

    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/en/sessions/123?tab=x",
      VISIT_OPTIONS,
    );
    expect(onLocaleChange).toHaveBeenCalledExactlyOnceWith("en");
  });

  it("is operable with the keyboard: Tab focuses the current language, arrows switch", async () => {
    const user = userEvent.setup();
    const { visit } = renderSwitcher({ locale: "en", url: "/en" });

    await user.tab();
    expect(screen.getByRole("radio", { name: "English" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");

    expect(visit).toHaveBeenCalledExactlyOnceWith("/lt", VISIT_OPTIONS);
  });

  it("keeps the query on the landing page", async () => {
    const user = userEvent.setup();
    const { visit } = renderSwitcher({ locale: "lt", url: "/lt?ref=mail" });

    await user.click(screen.getByRole("radio", { name: "English" }));

    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/en?ref=mail",
      VISIT_OPTIONS,
    );
  });

  it("does nothing for the current language", async () => {
    const onLocaleChange = vi.fn<OnLocaleChange>();
    const user = userEvent.setup();
    const { visit } = renderSwitcher({
      locale: "en",
      url: "/en/dashboard",
      onLocaleChange,
    });

    await user.click(screen.getByRole("radio", { name: "English" }));

    expect(visit).not.toHaveBeenCalled();
    expect(onLocaleChange).not.toHaveBeenCalled();
  });
});
