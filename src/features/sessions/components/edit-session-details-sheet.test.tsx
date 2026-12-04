import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { EditSessionDetailsSheet } from "./edit-session-details-sheet";
import { updateSessionDetails } from "../actions";
import { toDateTimeLocalValue } from "../date-time-local";

import type { SessionDetails } from "../sessions.types";

vi.mock("../actions", () => ({ updateSessionDetails: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const createSession = (
  overrides: Partial<SessionDetails> = {},
): SessionDetails => ({
  id: SESSION_ID,
  title: "Upper body",
  status: "planned",
  scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  startedAt: null,
  completedAt: null,
  isEditable: true,
  location: null,
  ownerId: "user_alice",
  viewer: {
    userId: "user_alice",
    inviteStatus: "accepted",
    isOwner: true,
    inviterName: null,
  },
  participants: [],
  ...overrides,
});

const renderSheet = (session = createSession(), onOpenChange = vi.fn()) => {
  renderWithIntl(
    <EditSessionDetailsSheet
      session={session}
      recentLocations={["Gym+ Ozas"]}
      isOpen
      onOpenChange={onOpenChange}
      onCloseAutoFocus={vi.fn()}
    />,
    { locale: "en" },
  );
  return onOpenChange;
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("EditSessionDetailsSheet", () => {
  it("saves the title and location without the unchanged time, then closes", async () => {
    const user = userEvent.setup();
    vi.mocked(updateSessionDetails).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    const onOpenChange = renderSheet();

    const titleInput = screen.getByRole("textbox", { name: "Title" });
    expect(titleInput).toHaveValue("Upper body");
    await user.clear(titleInput);
    await user.click(screen.getByRole("button", { name: "Gym+ Ozas" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateSessionDetails).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
      title: "",
      location: "Gym+ Ozas",
      scheduledAt: undefined,
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Session details saved"),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("sends a new time, but not one in the past", async () => {
    const user = userEvent.setup();
    vi.mocked(updateSessionDetails).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    renderSheet();
    const whenInput = screen.getByLabelText("When");

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    fireEvent.change(whenInput, {
      target: { value: toDateTimeLocalValue(yesterday) },
    });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Pick a time in the future.")).toBeInTheDocument();
    expect(updateSessionDetails).not.toHaveBeenCalled();

    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    nextWeek.setSeconds(0, 0);
    fireEvent.change(whenInput, {
      target: { value: toDateTimeLocalValue(nextWeek) },
    });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(updateSessionDetails).toHaveBeenCalledWith(
      expect.objectContaining({ scheduledAt: nextWeek.toISOString() }),
    );
  });

  it("has no time field once the session has started", () => {
    renderSheet(
      createSession({ status: "active", startedAt: new Date().toISOString() }),
    );

    expect(screen.queryByLabelText("When")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Upper body",
    );
  });

  it("says the session is locked when the edit window closed meanwhile, then closes", async () => {
    const user = userEvent.setup();
    vi.mocked(updateSessionDetails).mockResolvedValueOnce({
      ok: false,
      error: "LOCKED",
    });
    const onOpenChange = renderSheet(
      createSession({
        status: "completed",
        startedAt: "2026-11-27T16:00:00Z",
        completedAt: "2026-11-27T17:00:00Z",
      }),
    );

    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
