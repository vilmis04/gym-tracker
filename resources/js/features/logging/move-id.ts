/**
 * `ids` with `id` taken out and put back at `position` (1-based, clamped to
 * the list), as the server's MoveSessionExercise orders a session's
 * exercises; the same array when nothing moves.
 */
export const moveId = (
  ids: readonly string[],
  id: string,
  position: number,
): readonly string[] => {
  const others = ids.filter((candidate) => candidate !== id);
  const index = Math.min(Math.max(position - 1, 0), others.length);
  if (ids.indexOf(id) === index) return ids;
  return [...others.slice(0, index), id, ...others.slice(index)];
};
