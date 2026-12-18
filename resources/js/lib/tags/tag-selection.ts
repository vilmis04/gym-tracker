import { TagSource } from "./tag-source";

import type {
  TagSelection,
  TagSelectionChange,
  TagSuggestionsUpdate,
} from "./tags.types";

/**
 * Brings a form's auto tags in line with fresh suggestions (from autoTag()
 * after the name or machine changed): auto tags no longer suggested go,
 * new suggestions are appended as auto, and the user's own tags stay. A slug
 * the user removed is never suggested again during the same edit.
 */
export function applyTagSuggestions({
  selection,
  suggestedSlugs,
}: TagSuggestionsUpdate): TagSelection {
  const { tags, removedSlugs } = selection;
  const suggestions = new Set(
    suggestedSlugs.filter((slug) => !removedSlugs.has(slug)),
  );

  const keptTags = tags.filter(
    ({ slug, source }) => source === TagSource.MANUAL || suggestions.has(slug),
  );
  const keptSlugs = new Set(keptTags.map(({ slug }) => slug));
  const addedTags = [...suggestions]
    .filter((slug) => !keptSlugs.has(slug))
    .map((slug) => ({ slug, source: TagSource.AUTO }));

  return { tags: [...keptTags, ...addedTags], removedSlugs };
}

/** The user adds a tag (or confirms a suggested one): it's theirs now. */
export function addTag({ selection, slug }: TagSelectionChange): TagSelection {
  const removedSlugs = new Set(selection.removedSlugs);
  removedSlugs.delete(slug);
  const manualTag = { slug, source: TagSource.MANUAL };
  const isSelected = selection.tags.some((tag) => tag.slug === slug);
  const tags = isSelected
    ? selection.tags.map((tag) => (tag.slug === slug ? manualTag : tag))
    : [...selection.tags, manualTag];

  return { tags, removedSlugs };
}

/** The user removes a tag; suggestions won't bring it back in this edit. */
export function removeTag({
  selection,
  slug,
}: TagSelectionChange): TagSelection {
  return {
    tags: selection.tags.filter((tag) => tag.slug !== slug),
    removedSlugs: new Set(selection.removedSlugs).add(slug),
  };
}
