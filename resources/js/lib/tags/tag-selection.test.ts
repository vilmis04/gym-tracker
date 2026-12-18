import { describe, expect, it } from "vitest";

import { autoTag } from "./auto-tag";
import { addTag, applyTagSuggestions, removeTag } from "./tag-selection";
import { TagSlug } from "./tag-slug";
import { TagSource } from "./tag-source";

import type { TagSelection } from "./tags.types";

const EMPTY_SELECTION: TagSelection = { tags: [], removedSlugs: new Set() };

const auto = (slug: TagSlug) => ({ slug, source: TagSource.AUTO });
const manual = (slug: TagSlug) => ({ slug, source: TagSource.MANUAL });

describe("applyTagSuggestions", () => {
  it("adds the suggestions as auto tags", () => {
    const selection = applyTagSuggestions({
      selection: EMPTY_SELECTION,
      suggestedSlugs: autoTag({ name: "Bench press" }),
    });

    expect(selection.tags).toEqual([
      auto(TagSlug.CHEST),
      auto(TagSlug.PUSH),
      auto(TagSlug.BENCH),
    ]);
  });

  it("drops auto tags no longer suggested and keeps the user's own", () => {
    const typed = applyTagSuggestions({
      selection: addTag({ selection: EMPTY_SELECTION, slug: TagSlug.CORE }),
      suggestedSlugs: [TagSlug.CHEST, TagSlug.PUSH],
    });

    const retyped = applyTagSuggestions({
      selection: typed,
      suggestedSlugs: [TagSlug.PUSH, TagSlug.TRICEPS],
    });

    expect(retyped.tags).toEqual([
      manual(TagSlug.CORE),
      auto(TagSlug.PUSH),
      auto(TagSlug.TRICEPS),
    ]);
  });

  it("doesn't turn a manual tag into an auto one", () => {
    const selection = applyTagSuggestions({
      selection: addTag({ selection: EMPTY_SELECTION, slug: TagSlug.CHEST }),
      suggestedSlugs: [TagSlug.CHEST],
    });

    expect(selection.tags).toEqual([manual(TagSlug.CHEST)]);
  });

  it("never brings back a tag the user removed during this edit", () => {
    const suggested = applyTagSuggestions({
      selection: EMPTY_SELECTION,
      suggestedSlugs: [TagSlug.CHEST, TagSlug.PUSH],
    });
    const removed = removeTag({ selection: suggested, slug: TagSlug.PUSH });

    const retyped = applyTagSuggestions({
      selection: removed,
      suggestedSlugs: [TagSlug.CHEST, TagSlug.PUSH, TagSlug.TRICEPS],
    });

    expect(retyped.tags).toEqual([auto(TagSlug.CHEST), auto(TagSlug.TRICEPS)]);
    expect(retyped.removedSlugs).toEqual(new Set([TagSlug.PUSH]));
  });
});

describe("addTag", () => {
  it("adds a manual tag and forgets that it was removed", () => {
    const removed = removeTag({
      selection: { tags: [auto(TagSlug.CHEST)], removedSlugs: new Set() },
      slug: TagSlug.CHEST,
    });

    const added = addTag({ selection: removed, slug: TagSlug.CHEST });

    expect(added).toEqual({
      tags: [manual(TagSlug.CHEST)],
      removedSlugs: new Set(),
    });
  });

  it("makes a suggested tag the user's own, in place", () => {
    const selection: TagSelection = {
      tags: [auto(TagSlug.CHEST), auto(TagSlug.PUSH)],
      removedSlugs: new Set(),
    };

    expect(addTag({ selection, slug: TagSlug.CHEST }).tags).toEqual([
      manual(TagSlug.CHEST),
      auto(TagSlug.PUSH),
    ]);
  });
});

describe("removeTag", () => {
  it("removes a tag of either source and remembers it", () => {
    const selection: TagSelection = {
      tags: [auto(TagSlug.CHEST), manual(TagSlug.CORE)],
      removedSlugs: new Set([TagSlug.PUSH]),
    };

    expect(removeTag({ selection, slug: TagSlug.CORE })).toEqual({
      tags: [auto(TagSlug.CHEST)],
      removedSlugs: new Set([TagSlug.PUSH, TagSlug.CORE]),
    });
    // The selection it was given is left as it was (React state).
    expect(selection.removedSlugs).toEqual(new Set([TagSlug.PUSH]));
  });
});
