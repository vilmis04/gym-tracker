import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { deleteAccount } from "../account-actions";
import { DeleteAccountButton } from "./delete-account-button";

vi.mock("../account-actions", () => ({ deleteAccount: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const TEXTS = {
  en: {
    open: "Delete account",
    title: "Delete your account?",
    field: "Type DELETE to confirm",
    confirm: "Delete my account",
    mismatch: "Type DELETE exactly as shown.",
    done: "Your account and its data have been deleted.",
  },
  lt: {
    open: "Ištrinti paskyrą",
    title: "Ištrinti paskyrą?",
    field: "Patvirtinkite įrašydami TRINTI",
    confirm: "Ištrinti mano paskyrą",
    mismatch: "Įrašykite TRINTI taip, kaip parodyta.",
    done: "Jūsų paskyra ir jos duomenys ištrinti.",
  },
};

const openDialog = async (locale: Locale = "en") => {
  const { visit } = stubInertiaPage({ url: `/${locale}/settings` });
  const user = userEvent.setup();
  renderWithIntl(<DeleteAccountButton />, { locale });
  await user.click(screen.getByRole("button", { name: TEXTS[locale].open }));
  await screen.findByRole("alertdialog", { name: TEXTS[locale].title });
  const field = screen.getByRole("textbox", { name: TEXTS[locale].field });
  return { user, visit, field };
};

describe("DeleteAccountButton", () => {
  beforeEach(() => {
    vi.mocked(deleteAccount).mockReset().mockResolvedValue({
      ok: true,
      data: undefined,
    });
    vi.mocked(showToast).mockReset();
  });

  it.each(["en", "lt"] as const)(
    "deletes nothing until the word is typed, then opens the landing page in %s",
    async (locale) => {
      const { user, visit, field } = await openDialog(locale);
      const { confirm, mismatch, done } = TEXTS[locale];

      await user.click(screen.getByRole("button", { name: confirm }));
      expect(screen.getByText(mismatch)).toBeVisible();
      expect(field).toHaveFocus();
      expect(field).toBeInvalid();
      await user.type(field, "nope{Enter}");
      expect(screen.getByText(mismatch)).toBeVisible();
      expect(deleteAccount).not.toHaveBeenCalled();

      await user.clear(field);
      expect(screen.queryByText(mismatch)).toBeNull();
      const word = locale === "en" ? "delete" : "trinti";
      await user.type(field, `${word}{Enter}`);

      await waitFor(() =>
        expect(deleteAccount).toHaveBeenCalledExactlyOnceWith(word),
      );
      expect(visit).toHaveBeenCalledExactlyOnceWith(
        `/${locale}`,
        expect.objectContaining({ replace: true }),
      );
      visit.mock.lastCall?.[1]?.onSuccess?.(createPage());
      expect(showToast).toHaveBeenCalledExactlyOnceWith(done);
    },
  );

  it("deletes nothing when it is cancelled", async () => {
    const { user, field } = await openDialog();
    await user.type(field, "DELETE");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(deleteAccount).not.toHaveBeenCalled();
    // The word isn't kept for the next time.
    await user.click(screen.getByRole("button", { name: "Delete account" }));
    expect(
      await screen.findByRole("textbox", { name: "Type DELETE to confirm" }),
    ).toHaveValue("");
  });

  it.each([
    {
      error: "UNKNOWN",
      message: "Couldn’t delete your account. Please try again.",
    },
    {
      error: "TOO_MANY_REQUESTS",
      message: "Too many requests. Wait a moment and try again.",
    },
  ] as const)("says so when it fails with $error", async (failure) => {
    vi.mocked(deleteAccount).mockResolvedValue({
      ok: false,
      error: failure.error,
    });
    const { user, visit, field } = await openDialog();
    await user.type(field, "DELETE{Enter}");

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledExactlyOnceWith(failure.message),
    );
    expect(visit).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Delete account" }),
    ).toBeEnabled();
  });
});
