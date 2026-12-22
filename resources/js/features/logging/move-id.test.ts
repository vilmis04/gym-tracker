import { describe, expect, it } from "vitest";

import { moveId } from "./move-id";

const IDS = ["squat", "press", "row"];

describe("moveId", () => {
  it.each([
    { id: "row", position: 1, expected: ["row", "squat", "press"] },
    { id: "squat", position: 2, expected: ["press", "squat", "row"] },
    { id: "squat", position: 3, expected: ["press", "row", "squat"] },
    { id: "press", position: 99, expected: ["squat", "row", "press"] },
    { id: "press", position: 0, expected: ["press", "squat", "row"] },
  ])("moves $id to position $position", ({ id, position, expected }) => {
    expect(moveId(IDS, id, position)).toEqual(expected);
  });

  it("returns the same list when nothing moves", () => {
    expect(moveId(IDS, "press", 2)).toBe(IDS);
    expect(moveId(IDS, "row", 5)).toBe(IDS);
  });
});
