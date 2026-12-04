import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionParticipantList } from "./session-participant-list";

import type { SessionParticipant } from "../sessions.types";

const createParticipant = (
  displayName: string,
  inviteStatus: SessionParticipant["inviteStatus"],
  role: SessionParticipant["role"] = "participant",
): SessionParticipant => ({
  role,
  inviteStatus,
  user: { id: `user_${displayName}`, displayName, avatarUrl: null },
});

// What the owner sees (`getSession()`).
const PARTICIPANTS = [
  createParticipant("Alice", "accepted", "owner"),
  createParticipant("Jonas", "accepted"),
  createParticipant("Ona", "invited"),
  createParticipant("Rūta", "declined"),
  createParticipant("Tomas", "left"),
  createParticipant("Eglė", "removed"),
];

const renderList = (locale: Locale = "en") =>
  renderWithIntl(<SessionParticipantList participants={PARTICIPANTS} />, {
    locale,
  });

const getRowTexts = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

describe("SessionParticipantList", () => {
  it("shows each participant's status, those not coming muted", () => {
    renderList();

    expect(getRowTexts()).toEqual([
      "AAliceOrganizer",
      "JJonasGoing",
      "OOnaInvited",
      "RRūtaDeclined",
      "TTomasLeft",
      "EEglėRemoved",
    ]);
    expect(screen.getByText("Jonas")).not.toHaveClass("text-muted-foreground");
    expect(screen.getByText("Ona")).not.toHaveClass("text-muted-foreground");
    expect(screen.getByText("Rūta")).toHaveClass("text-muted-foreground");
    expect(screen.getByText("Tomas")).toHaveClass("text-muted-foreground");
  });

  it("is translated to Lithuanian", () => {
    renderList("lt");

    expect(getRowTexts()).toEqual([
      "AAliceOrganizuoja",
      "JJonasDalyvauja",
      "OOnaPakviesta",
      "RRūtaAtsisakė",
      "TTomasIšėjo",
      "EEglėPašalinta",
    ]);
  });
});
