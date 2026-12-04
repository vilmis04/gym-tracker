import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { StartSessionButton } from "./start-session-button";
import { startSession } from "../actions";

vi.mock("../actions", () => ({ startSession: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

afterEach(() => {
  vi.resetAllMocks();
});

describe("StartSessionButton", () => {
  it("starts the session with a spinner, then a toast", async () => {
    const user = userEvent.setup();
    let finishAction = (): void => undefined;
    vi.mocked(startSession).mockReturnValueOnce(
      new Promise((resolve) => {
        finishAction = () => resolve({ ok: true, data: undefined });
      }),
    );
    renderWithIntl(<StartSessionButton sessionId={SESSION_ID} title="Legs" />, {
      locale: "en",
    });

    await user.click(screen.getByRole("button", { name: "Start session" }));

    expect(startSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    expect(
      screen.getByRole("button", {
        name: "Starting the session Start session",
      }),
    ).toHaveAttribute("aria-busy", "true");
    finishAction();
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Legs started"));
  });

  it("says when someone changed the session first", async () => {
    const user = userEvent.setup();
    vi.mocked(startSession).mockResolvedValueOnce({
      ok: false,
      error: "NOT_FOUND",
    });
    renderWithIntl(<StartSessionButton sessionId={SESSION_ID} title="Legs" />, {
      locale: "lt",
    });

    await user.click(
      screen.getByRole("button", { name: "Pradėti treniruotę" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Ši treniruotė pasikeitė. Puslapis atnaujintas.",
      ),
    );
  });
});
