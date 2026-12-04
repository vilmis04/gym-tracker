import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionStatusLine } from "./session-status-line";

import type { SessionStatusLineProps } from "../sessions.types";

// Times in the provider's zone (Vilnius), whatever the machine's is.
vi.mock("@/lib/i18n/format/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => null,
}));

const NOW = new Date("2026-12-04T17:42:30Z");

const renderLine = (
  session: SessionStatusLineProps["session"],
  locale: Locale = "en",
) => renderWithIntl(<SessionStatusLine session={session} />, { locale });

afterEach(() => {
  vi.useRealTimers();
});

describe("SessionStatusLine", () => {
  it("shows how long an active session has been running", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const session = {
      status: "active" as const,
      scheduledAt: "2026-12-04T17:00:00Z",
      startedAt: "2026-12-04T17:00:00Z",
      completedAt: null,
      isEditable: true,
    };
    const { unmount } = renderLine(session);
    await act(async () => undefined);

    expect(screen.getByText("Active · 42 min")).toHaveClass("text-primary");
    unmount();

    renderLine({ ...session, startedAt: "2026-12-04T16:30:00Z" }, "lt");
    await act(async () => undefined);
    expect(screen.getByText("Vyksta · 1 val. 12 min")).toBeInTheDocument();
  });

  it("shows when a planned session starts", () => {
    renderLine({
      status: "planned",
      scheduledAt: "2026-12-05T08:00:00Z",
      startedAt: null,
      completedAt: null,
      isEditable: true,
    });

    expect(screen.getByText(/^Planned · .*10:00/)).toBeInTheDocument();
  });

  it("says when a session was completed, and that it is locked after the edit window", () => {
    const session = {
      status: "completed" as const,
      scheduledAt: "2026-11-20T16:00:00Z",
      startedAt: "2026-11-20T16:00:00Z",
      completedAt: "2026-11-20T17:00:00Z",
      isEditable: true,
    };
    const { unmount } = renderLine(session);

    expect(screen.getByText(/^Completed · .*19:00/)).toBeInTheDocument();
    unmount();

    const { unmount: unmountLocked } = renderLine({
      ...session,
      isEditable: false,
    });
    expect(screen.getByText(/^Locked · completed .*19:00/)).toBeInTheDocument();
    unmountLocked();

    renderLine({ ...session, isEditable: false }, "lt");
    expect(screen.getByText(/^Užrakinta · baigta .*19:00/)).toBeInTheDocument();
  });
});
