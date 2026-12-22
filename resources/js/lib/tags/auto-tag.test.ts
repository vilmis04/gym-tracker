// @vitest-environment node
// Node, not jsdom: autoTag() must run anywhere JavaScript does, without a
// browser or the network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { AUTO_TAG_LIMIT, autoTag } from "./auto-tag";
import { AUTO_TAG_RULES } from "./rules";
import { TAG_SLUGS, TagSlug } from "./tag-slug";
import catalogJson from "../../../../database/seeders/catalog.json";

const seededNameSchema = z.object({ name: z.string() });

// The seeded catalog is the fixture: every exercise's EN and LT names, its
// machine and the tags picked for it by hand.
const catalog = z
  .object({
    tags: z.array(
      z.object({
        slug: z.enum(TagSlug),
        category: z.enum(["muscle_group", "movement", "equipment"]),
      }),
    ),
    machines: z.array(
      z.object({ key: z.string(), en: z.string(), lt: z.string() }),
    ),
    exercises: z.array(
      z.object({
        key: z.string(),
        machine: z.string().nullable(),
        tags: z.array(z.enum(TagSlug)),
        en: seededNameSchema,
        lt: seededNameSchema,
      }),
    ),
  })
  .parse(catalogJson);

const tagCategories = new Map(
  catalog.tags.map(({ slug, category }) => [slug, category]),
);
const machinesByKey = new Map(
  catalog.machines.map((machine) => [machine.key, machine]),
);

// One case per exercise and language, as the form tags a name in the
// language the user writes in.
const fixtureCases = catalog.exercises.flatMap((exercise) => {
  const machine =
    exercise.machine === null ? undefined : machinesByKey.get(exercise.machine);
  return (["en", "lt"] as const).map((locale) => ({
    label: `${exercise.key} (${locale})`,
    name: exercise[locale].name,
    machineName: machine?.[locale],
    handPickedTags: new Set(exercise.tags),
  }));
});

describe("TAG_SLUGS", () => {
  it("is every seeded tag, muscle groups first", () => {
    expect(TAG_SLUGS).toEqual(catalog.tags.map(({ slug }) => slug));
    expect([
      ...new Set(TAG_SLUGS.map((slug) => tagCategories.get(slug))),
    ]).toEqual(["muscle_group", "movement", "equipment"]);
  });
});

describe("autoTag", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("gives at least 90% of the seeded exercises a correct tag", () => {
    const untagged = fixtureCases.filter(
      ({ name, machineName, handPickedTags }) =>
        !autoTag({ name, machineName }).some((slug) =>
          handPickedTags.has(slug),
        ),
    );

    expect(untagged.length / fixtureCases.length).toBeLessThanOrEqual(0.1);
    // Today every one of them gets one; keep it that way when editing rules.
    expect(untagged.map(({ label }) => label)).toEqual([]);
  });

  it("never gives a seeded exercise a muscle group it doesn't train", () => {
    // "Clearly wrong": a muscle group that isn't among the hand-picked tags.
    const wrongMuscleGroups = fixtureCases.flatMap(
      ({ label, name, machineName, handPickedTags }) =>
        autoTag({ name, machineName })
          .filter(
            (slug) =>
              tagCategories.get(slug) === "muscle_group" &&
              !handPickedTags.has(slug),
          )
          .map((slug) => `${label}: ${slug}`),
    );

    expect(wrongMuscleGroups).toEqual([]);
  });

  it("tags bench press as chest and push in both languages", () => {
    for (const name of ["Spaudimas gulint", "Bench press"]) {
      expect(autoTag({ name })).toEqual(
        expect.arrayContaining([TagSlug.CHEST, TagSlug.PUSH]),
      );
    }
  });

  it("matches whole words and stems only from a word's start", () => {
    expect(autoTag({ name: "Squash" })).toEqual([]);
    expect(autoTag({ name: "Lateral raise" })).not.toContain(TagSlug.LATS);
    expect(autoTag({ name: "Lat pulldown" })).toContain(TagSlug.LATS);
    expect(autoTag({ name: "Sumo squats" })).toContain(TagSlug.LEGS);
    expect(autoTag({ name: "Pritūpimai" })).toContain(TagSlug.QUADS);
    expect(autoTag({ name: "Atitraukimas" })).not.toContain(TagSlug.BACK);
  });

  it("ignores case, accents and punctuation", () => {
    const expected = autoTag({ name: "Spaudimas gulint" });

    expect(autoTag({ name: "  SPAUDIMAS   GULINT " })).toEqual(expected);
    expect(autoTag({ name: "spaudimas, gulint!" })).toEqual(expected);
    expect(autoTag({ name: "Krutines spaudimas" })).toContain(TagSlug.CHEST);
    expect(autoTag({ name: "Pritupimai" })).toContain(TagSlug.SQUAT);
    expect(autoTag({ name: "PULL UP" })).toEqual(autoTag({ name: "Pull-up" }));
  });

  it("takes equipment from the machine's name, muscles from the exercise's", () => {
    expect(autoTag({ name: "Curl", machineName: "Dumbbells" })).toEqual([
      TagSlug.BICEPS,
      TagSlug.DUMBBELL,
    ]);
    expect(autoTag({ name: "Lenkimas", machineName: "Lyninis" })).toEqual([
      TagSlug.CABLE,
    ]);
    expect(
      autoTag({ name: "Hanging leg raise", machineName: "Pull-up bar" }),
    ).toEqual([TagSlug.CORE, TagSlug.ABS, TagSlug.PULL_UP_BAR]);
  });

  it("returns unique tags, at most five, in rule order", () => {
    const tags = autoTag({
      name: "Barbell bench press, chest fly and lunge",
      machineName: "Barbell",
    });

    expect(tags).toHaveLength(AUTO_TAG_LIMIT);
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags.slice(0, 2)).toEqual([TagSlug.CHEST, TagSlug.PUSH]);
  });

  it("suggests nothing for names it has no rule for", () => {
    expect(autoTag({ name: "" })).toEqual([]);
    expect(autoTag({ name: "Mystery move", machineName: "" })).toEqual([]);
  });

  it("tags new names the seed doesn't have", () => {
    expect(autoTag({ name: "Incline dumbbell fly" })).toEqual(
      expect.arrayContaining([TagSlug.CHEST, TagSlug.DUMBBELL]),
    );
    expect(autoTag({ name: "Hantelių trauka gulint" })).toEqual(
      expect.arrayContaining([TagSlug.BACK, TagSlug.DUMBBELL]),
    );
    expect(autoTag({ name: "Sumo deadlift" })).toContain(TagSlug.HINGE);
    expect(autoTag({ name: "Kojų kėlimas gulint" })).toEqual([
      TagSlug.CORE,
      TagSlug.ABS,
    ]);
  });
});

// A rule keyword: words of letters (accents allowed) or digits, each with an
// optional final "*", separated by single spaces, e.g. "spaudim* gulint" or
// "pull up*"; not "*", "bench  press" or "pull-up".
const KEYWORD_REGEX =
  /^[\p{Letter}\p{Number}]+\*?( [\p{Letter}\p{Number}]+\*?)*$/u;

describe("AUTO_TAG_RULES", () => {
  it("only use the seeded tags", () => {
    expect(Object.values(TagSlug).toSorted()).toEqual(
      catalog.tags.map(({ slug }) => slug).toSorted(),
    );
  });

  it("have keywords that are words or stems", () => {
    const keywords = AUTO_TAG_RULES.flatMap((rule) => [
      ...rule.keywords,
      ...(rule.except ?? []),
    ]);
    expect(keywords.filter((keyword) => !KEYWORD_REGEX.test(keyword))).toEqual(
      [],
    );
    expect(AUTO_TAG_RULES.every((rule) => rule.tags.length > 0)).toBe(true);
  });
});
