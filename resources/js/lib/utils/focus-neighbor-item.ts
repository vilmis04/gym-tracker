/**
 * Before a list item is removed: moves focus to the first button of the
 * next item, else of the previous one, else to `fallback`. Without it the
 * focus goes with the pressed button, and a keyboard or screen reader starts
 * again at the top of the page.
 */
export const focusNeighborItem = ({
  list,
  index,
  fallback,
}: {
  list: HTMLElement | null;
  /** Of the item that goes away. */
  index: number;
  fallback: HTMLElement | null | undefined;
}) => {
  const getButton = (itemIndex: number) =>
    list?.children[itemIndex]?.querySelector("button");
  const target = getButton(index + 1) ?? getButton(index - 1) ?? fallback;
  target?.focus();
};
