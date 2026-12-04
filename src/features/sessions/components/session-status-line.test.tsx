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
    });

    expect(screen.getByText(/^Planned · .*10:00/)).toBeInTheDocument();
  });
});
