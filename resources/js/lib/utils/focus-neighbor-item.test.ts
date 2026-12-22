import { afterEach, describe, expect, it } from "vitest";

import { focusNeighborItem } from "./focus-neighbor-item";

const renderList = (count: number) => {
  const list = document.createElement("ul");
  for (let i = 0; i < count; i++) {
    const item = document.createElement("li");
    item.append(document.createElement("button"));
    list.append(item);
  }
  const fallback = document.createElement("button");
  document.body.append(list, fallback);
  return { list, fallback, buttons: [...list.querySelectorAll("button")] };
};

afterEach(() => document.body.replaceChildren());

describe("focusNeighborItem", () => {
  it("focuses the next item, else the previous one", () => {
    const { list, fallback, buttons } = renderList(3);

    focusNeighborItem({ list, index: 1, fallback });
    expect(buttons[2]).toHaveFocus();

    focusNeighborItem({ list, index: 2, fallback });
    expect(buttons[1]).toHaveFocus();
  });

  it("focuses the fallback when the only item goes", () => {
    const { list, fallback } = renderList(1);

    focusNeighborItem({ list, index: 0, fallback });

    expect(fallback).toHaveFocus();
  });
});
