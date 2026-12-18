import { type ReactElement, type ReactNode } from "react";

export interface ComboboxSearchOptions {
  /** Aborted when a newer query replaces this one or the list closes. */
  signal: AbortSignal;
}

/** Called 200 ms after the last keystroke with the trimmed, non-empty query. */
export type ComboboxSearch<T> = (
  query: string,
  options: ComboboxSearchOptions,
) => Promise<readonly T[]>;

export interface ComboboxItemRenderContext {
  /** The item's label as a `<span>`, the query's matches marked (accent-insensitive). */
  highlightedLabel: ReactNode;
  /** Whether the item is the current value (or one of them). */
  isSelected: boolean;
}

interface ComboboxBaseProps<T> {
  /**
   * What is picked ("Exercise", "Tags"): names the trigger, the search input
   * and the results list, and titles the full-height sheet on a phone.
   */
  label: string;
  onSearch: ComboboxSearch<T>;
  /** Stable, unique id of an item (e.g. its database id). */
  getKey: (item: T) => string;
  /** Text shown for an item; also what the query is matched against. */
  getLabel: (item: T) => string;
  /** Option content; defaults to the highlighted label. */
  renderItem?: (item: T, context: ComboboxItemRenderContext) => ReactNode;
  /** Shown before anything is typed (e.g. recently used). */
  initialItems?: readonly T[];
  /** Heading of `initialItems` in the list (e.g. "Recently used"). */
  initialItemsHeading?: string;
  /**
   * Trimmed queries shorter than this aren't searched: `initialItems` stay
   * in the list, nothing is highlighted and no create option is offered.
   * Defaults to 1.
   */
  minQueryLength?: number;
  /** Trigger text while nothing is selected. */
  placeholder?: string;
  /** Placeholder of the search input. */
  searchPlaceholder?: string;
  /** Shown (and announced) when a search returns nothing. */
  emptyText?: string;
  /** Shown (and announced) when `onSearch` rejects. */
  errorText?: string;
  disabled?: boolean;
  /** Called when the popover or sheet opens or closes. */
  onOpenChange?: (isOpen: boolean) => void;
  /**
   * Opens or closes it from outside (controlled), e.g. to return to the
   * search from a form it led to; keep it in step with `onOpenChange`.
   * Without it the Combobox keeps its own state.
   */
  isOpen?: boolean;
  /** The search text each opening starts with; defaults to empty. */
  initialQuery?: string;
  /**
   * Where focus goes once it closes (Radix's `onCloseAutoFocus`; call
   * `preventDefault()` to keep it off the trigger, e.g. when "Create" opened
   * a form that has taken focus). Defaults to the trigger.
   */
  onCloseAutoFocus?: (event: Event) => void;
  className?: string;
  /** Set by FormField: the trigger button's id, description and error state. */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

interface ComboboxSingleProps<T> {
  multiple?: false;
  value: T | null;
  onChange: (value: T | null) => void;
  /**
   * Replaces the field-like trigger, e.g. an "Add exercise" button that
   * picks without holding a value. A single element that takes a ref and
   * props (it is rendered `asChild`); it names itself.
   */
  trigger?: ReactElement;
}

interface ComboboxMultipleProps<T> {
  /** Picks several items, shown as removable chips; the list stays open. */
  multiple: true;
  value: readonly T[];
  onChange: (value: readonly T[]) => void;
  trigger?: never;
}

interface ComboboxWithCreateProps<T> {
  /**
   * Adds a "Create “{query}”" option at the bottom while no result's
   * normalized label equals the normalized query.
   */
  allowCreate: true;
  /** Called with the trimmed query; adding the new item is up to the owner. */
  onCreate: (query: string) => void;
  /** Text of the create option; defaults to `Create “{query}”`. */
  createLabel?: (query: string) => string;
  /**
   * Whether a result already is the query, which hides the create option.
   * Defaults to comparing `normalizeSearchText(getLabel(item))`; override it
   * when items match by more than their label (e.g. another language's name).
   */
  isExactMatch?: (item: T, normalizedQuery: string) => boolean;
}

interface ComboboxWithoutCreateProps {
  allowCreate?: false;
  onCreate?: never;
  createLabel?: never;
  isExactMatch?: never;
}

export type ComboboxProps<T> = ComboboxBaseProps<T> &
  (ComboboxSingleProps<T> | ComboboxMultipleProps<T>) &
  (ComboboxWithCreateProps<T> | ComboboxWithoutCreateProps);

export interface ComboboxPanelProps<T> {
  label: string;
  onSearch: ComboboxSearch<T>;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  renderItem: (item: T, context: ComboboxItemRenderContext) => ReactNode;
  initialItems: readonly T[];
  initialItemsHeading?: string;
  minQueryLength: number;
  selectedKeys: ReadonlySet<string>;
  searchPlaceholder?: string;
  emptyText: string;
  errorText: string;
  /** Present when creating is allowed. */
  onCreate: ((query: string) => void) | null;
  createLabel: (query: string) => string;
  isExactMatch: (item: T, normalizedQuery: string) => boolean;
  onSelect: (item: T) => void;
  initialQuery: string;
  className?: string;
}

export type ComboboxSearchStatus = "idle" | "loading" | "success" | "error";

export interface ComboboxSearchState<T> {
  items: readonly T[];
  status: ComboboxSearchStatus;
}

/** The latest settled search, kept with the query it answers. */
export interface ComboboxSearchResponse<T> {
  query: string;
  items: readonly T[];
  isError: boolean;
}

export interface UseComboboxSearchOptions<T> {
  /** Trimmed; empty while too short to search. */
  query: string;
  onSearch: ComboboxSearch<T>;
  initialItems: readonly T[];
}

export interface HighlightedTextProps {
  text: string;
  /** The query after `normalizeSearchText` (normalized once per list). */
  normalizedQuery: string;
}
