import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionSummary } from "./session-summary";

import type { SessionSummaryProps } from "../sessions.types";

const SESSION: SessionSummaryProps["session"] = {
  startedAt: "2026-11-20T16:00:00Z",
  completedAt: "2026-11-20T17:05:00Z",
  isEditable: true,
  participants: [
    {
      role: "owner",
      inviteStatus: "accepted",
      user: { id: "user_alice", displayName: "Alice Owner", avatarUrl: null },
    },
  ],
};

describe("SessionSummary", () => {
  it("shows the duration and people, and says why a locked session can't change", () => {
    const { unmount } = renderWithIntl(<SessionSummary session={SESSION} />, {
      locale: "en",
    });

    expect(screen.getByText("1 h 5 min")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Sessions can be changed for 7 days after they’re completed.",
      ),
    ).not.toBeInTheDocument();
    unmount();

    renderWithIntl(
      <SessionSummary session={{ ...SESSION, isEditable: false }} />,
      { locale: "lt" },
    );
    expect(
      screen.getByText("Treniruotę galima keisti 7 dienas po jos pabaigos."),
    ).toBeInTheDocument();
  });
});
