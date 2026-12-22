import { TAG_SLUGS, type TagSlug } from "@/lib/tags/tag-slug";

import type {
  ExerciseOverview,
  ListTagChoicesInput,
  TagChoice,
} from "./progress.types";

/** The exercises with at least one of `tags`; without tags, all of them. */
export function filterByTags(
  exercises: readonly ExerciseOverview[],
  tags: readonly TagSlug[],
): readonly ExerciseOverview[] {
  if (tags.length === 0) return exercises;

  const chosenSlugs = new Set<string>(tags);
  return exercises.filter((exercise) =>
    exercise.tags.some(({ slug }) => chosenSlugs.has(slug)),
  );
}

/**
 * The tags the overview offers: those of the reader's exercises, any other
 * would find nothing. A chosen one is always among them (a shared link can ask
 * for a tag the reader never trained), or it couldn't be taken off. In
 * `TagSlug`'s order: muscle groups first.
 */
export function listTagChoices({
  tags,
  exercises,
  selected,
}: ListTagChoicesInput): readonly TagChoice[] {
  const offeredSlugs = new Set<string>([
    ...exercises.flatMap((exercise) => exercise.tags.map(({ slug }) => slug)),
    ...selected,
  ]);
  const labels = new Map(tags.map(({ slug, label }) => [slug, label]));

  return TAG_SLUGS.filter((slug) => offeredSlugs.has(slug)).map((slug) => ({
    slug,
    label: labels.get(slug) ?? slug,
  }));
}
