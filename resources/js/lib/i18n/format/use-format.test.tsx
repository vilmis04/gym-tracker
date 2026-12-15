import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { useFormat } from "./use-format";

const NOW = new Date("2026-11-19T12:00:00Z");
// 07:30 in Vilnius, 00:30 in New York.
const SESSION_START = new Date("2026-11-17T05:30:00Z");

const SessionSummary = () => {
  const format = useFormat();
  return (
    <p>
      {[
        format.weight(57.5),
        format.date(SESSION_START),
        format.dateTime(SESSION_START),
        format.relative(SESSION_START),
        format.duration(75),
      ].join(" | ")}
    </p>
  );
};

const stubBrowserTimeZone = (timeZone: string) => {
  const resolveOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...resolveOptions.call(this), timeZone };
    },
  );
};

describe("useFormat", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    {
      locale: "lt",
      text: "57,5 kg | 2026 m. lapkričio 17 d. | 2026 m. lapkričio 17 d. 07:30 | prieš 2 dienas | 1 val. 15 min.",
    },
    {
      locale: "en",
      text: "57.5 kg | November 17, 2026 | November 17, 2026 at 07:30 | 2 days ago | 1 h 15 min",
    },
  ] as const)("formats with the $locale presets", ({ locale, text }) => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    stubBrowserTimeZone("Europe/Vilnius");

    renderWithIntl(<SessionSummary />, { locale });

    expect(screen.getByRole("paragraph")).toHaveTextContent(text);
  });

  it("shows times in the browser's time zone, not the provider's", () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    stubBrowserTimeZone("America/New_York");

    renderWithIntl(<SessionSummary />, { locale: "en" });

    expect(screen.getByRole("paragraph")).toHaveTextContent(
      "November 17, 2026 at 00:30",
    );
  });
});
