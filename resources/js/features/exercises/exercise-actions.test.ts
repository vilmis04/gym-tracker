import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TagSlug } from "@/lib/tags/tag-slug";
import { TagSource } from "@/lib/tags/tag-source";

import { createExercise, updateExercise } from "./exercise-actions";
import { exerciseFormSchema } from "./schemas";

const CREATED = {
  id: "9d0c3c5e-1a2b-5c3d-8e4f-5a6b7c8d9e0f",
  name: "Floor press",
  displayName: "Floor press",
  machineId: null,
  machineName: null,
  tags: [{ slug: "chest", label: "Chest" }],
};

const VALUES = {
  name: "  Floor press ",
  description: "   ",
  machineId: null,
  tags: [{ slug: TagSlug.CHEST, source: TagSource.AUTO }],
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

const sentBody = () => {
  const [, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
};

describe("exerciseFormSchema", () => {
  // Mirrors exerciseInput in handlers/exercises (Go): lengths in code points.
  it.each([
    ["", false],
    [" a ", false],
    ["ab", true],
    ["ė".repeat(80), true],
    ["ė".repeat(81), false],
  ])("checks the name %j: %s", (name, isValid) => {
    expect(exerciseFormSchema.safeParse({ ...VALUES, name }).success).toBe(
      isValid,
    );
  });

  it("allows 500 characters of description and makes a blank one null", () => {
    const parse = (description: string) =>
      exerciseFormSchema.safeParse({ ...VALUES, description });
    expect(parse("ė".repeat(500)).success).toBe(true);
    expect(parse("ė".repeat(501)).success).toBe(false);
    expect(parse("  ").data?.description).toBeNull();
  });

  it("takes up to 12 known tags with a valid source", () => {
    const tags = Object.values(TagSlug).map((slug) => ({
      slug,
      source: TagSource.MANUAL,
    }));
    const parse = (nextTags: unknown) =>
      exerciseFormSchema.safeParse({ ...VALUES, tags: nextTags }).success;
    expect(parse(tags.slice(0, 12))).toBe(true);
    expect(parse(tags.slice(0, 13))).toBe(false);
    expect(parse([{ slug: "sled", source: "manual" }])).toBe(false);
    expect(parse([{ slug: "legs", source: "robot" }])).toBe(false);
  });
});

describe("createExercise and updateExercise", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the trimmed fields and returns the exercise as lists show it", async () => {
    respondWith({ ok: true, data: CREATED });

    await expect(
      createExercise({ values: VALUES, locale: "lt" }),
    ).resolves.toEqual({ ok: true, data: CREATED });
    expect(fetch).toHaveBeenCalledWith(
      "/actions/exercises?locale=lt",
      expect.objectContaining({ method: "POST" }),
    );
    expect(sentBody()).toEqual({
      name: "Floor press",
      description: null,
      machineId: null,
      tags: [{ slug: "chest", source: "auto" }],
    });
  });

  it("sends nothing for an invalid name", async () => {
    await expect(
      createExercise({ values: { ...VALUES, name: "a" }, locale: "en" }),
    ).resolves.toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("patches the exercise and passes the server's codes on", async () => {
    respondWith({ ok: false, error: "FORBIDDEN" }, 403);

    await expect(
      updateExercise({
        exerciseId: CREATED.id,
        values: VALUES,
        locale: "en",
      }),
    ).resolves.toEqual({ ok: false, error: "FORBIDDEN" });
    expect(fetch).toHaveBeenCalledWith(
      `/actions/exercises/${CREATED.id}?locale=en`,
      expect.objectContaining({ method: "PATCH" }),
    );
  });
});
