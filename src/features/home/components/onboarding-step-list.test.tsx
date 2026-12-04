import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { OnboardingStepList } from "./onboarding-step-list";

import type { OnboardingStep } from "../home.types";

const STEPS: OnboardingStep[] = [
  { key: "addBuddy", state: "done", href: "/en/buddies" },
  { key: "startSession", state: "next", href: "/en/sessions/new" },
  { key: "logSet", state: "upcoming", href: "/en/sessions/new" },
];

describe("OnboardingStepList", () => {
  it("lists the three steps as links, marking the done and the next one", () => {
    renderWithIntl(<OnboardingStepList steps={STEPS} />, { locale: "en" });

    const section = screen.getByRole("region", { name: "Get started" });
    const links = within(section).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/en/buddies",
      "/en/sessions/new",
      "/en/sessions/new",
    ]);
    expect(links[0]).toHaveAccessibleName("Add a gym buddy, Done");
    expect(links[0]).toHaveAccessibleDescription(
      "Find them by name or email, or share your invite link.",
    );
    expect(links[0]).not.toHaveAttribute("aria-current");
    expect(links[1]).toHaveAccessibleName("Start your first session");
    expect(links[1]).toHaveAttribute("aria-current", "step");
    expect(links[2]).toHaveTextContent("Log your first set");
    expect(within(section).getByRole("list").tagName).toBe("OL");
  });

  it("is translated to Lithuanian", () => {
    renderWithIntl(<OnboardingStepList steps={STEPS} />, { locale: "lt" });

    const section = screen.getByRole("region", { name: "Pradėkite" });
    expect(within(section).getAllByRole("link")[0]).toHaveTextContent(
      "Pridėkite treniruočių draugą, Atlikta",
    );
    expect(
      within(section).getByText("Užregistruokite pirmą seriją"),
    ).toBeVisible();
  });
});
