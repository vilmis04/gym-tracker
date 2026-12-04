import type { Buddy } from "./buddies.types";

/**
 * The buddy list's order (E05-T04): whoever you trained with most recently
 * first, then those you haven't trained with yet; ties by name in the
 * user's language (`collator`), then by connection so the order is stable.
 */
export function sortBuddies(
  buddies: readonly Buddy[],
  collator: Intl.Collator,
): Buddy[] {
  return [...buddies].sort(
    (first, second) =>
      compareLastTrainedTogether(first, second) ||
      collator.compare(first.user.displayName, second.user.displayName) ||
      first.connectionId.localeCompare(second.connectionId),
  );
}

// Most recent first; never trained together (`null`) last.
const compareLastTrainedTogether = (first: Buddy, second: Buddy) => {
  const firstDate = first.lastTrainedTogetherAt;
  const secondDate = second.lastTrainedTogetherAt;
  if (firstDate === secondDate) return 0;
  if (firstDate === null) return 1;
  if (secondDate === null) return -1;
  return Date.parse(secondDate) - Date.parse(firstDate);
};
