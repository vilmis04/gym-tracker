import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { Avatar, getAvatarFillClassName, getInitials } from "./avatar";
import { AvatarStack } from "./avatar-stack";

const PEOPLE = [
  { id: "1", name: "Lukas" },
  { id: "2", name: "Jonas" },
  { id: "3", name: "Ona" },
  { id: "4", name: "Rūta" },
  { id: "5", name: "Tomas" },
];

describe("getInitials", () => {
  it("takes the first letters of the first and last word", () => {
    expect(getInitials("Lukas")).toBe("L");
    expect(getInitials("  rūta  žemaitė ")).toBe("RŽ");
    expect(getInitials("Jonas Antanas Petraitis")).toBe("JP");
    expect(getInitials("")).toBe("");
  });
});

describe("getAvatarFillClassName", () => {
  it("gives a name always the same of the five fills", () => {
    expect(getAvatarFillClassName("Lukas")).toBe(
      getAvatarFillClassName("Lukas"),
    );
    const fills = new Set(
      PEOPLE.map((person) => getAvatarFillClassName(person.name)),
    );
    for (const fill of fills) {
      expect(fill).toMatch(/^bg-avatar-[1-5]$/);
    }
  });
});

describe("Avatar", () => {
  it("is an image named after the person, showing the initials", () => {
    renderWithIntl(<Avatar name="Rūta Žemaitė" />, { locale: "en" });

    // Drawn by CSS: a picture, not text.
    const avatar = screen.getByRole("img", { name: "Rūta Žemaitė" });
    expect(avatar.querySelector("[data-initials]")).toHaveAttribute(
      "data-initials",
      "RŽ",
    );
    expect(avatar).toHaveTextContent("");
  });

  it("is hidden from screen readers when decorative", () => {
    renderWithIntl(<Avatar name="Ona" isDecorative />, { locale: "en" });

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

describe("AvatarStack", () => {
  it("lists the first avatars and announces how many are hidden", () => {
    renderWithIntl(
      <AvatarStack people={PEOPLE} label="Participants" maxVisible={3} />,
      { locale: "en" },
    );

    const list = screen.getByRole("list", { name: "Participants" });
    expect(
      within(list)
        .getAllByRole("img")
        .map((avatar) => avatar.getAttribute("aria-label")),
    ).toEqual(["Lukas", "Jonas", "Ona"]);
    expect(within(list).getByText("+2")).toHaveAttribute("aria-hidden", "true");
    expect(within(list).getByText("and 2 more")).toBeInTheDocument();
  });

  it("announces the hidden count in Lithuanian", () => {
    renderWithIntl(
      <AvatarStack people={PEOPLE} label="Dalyviai" maxVisible={3} />,
    );

    expect(screen.getByText("ir dar 2")).toBeInTheDocument();
  });

  it("has no counter when everyone fits", () => {
    renderWithIntl(
      <AvatarStack people={PEOPLE.slice(0, 2)} label="Participants" />,
      { locale: "en" },
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
