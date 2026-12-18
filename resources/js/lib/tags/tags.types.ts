import type { TagSlug } from "./tag-slug";
import type { TagSource } from "./tag-source";

/** One line of the auto-tagging dictionary; see rules.ts for the syntax. */
export interface AutoTagRule {
  keywords: readonly string[];
  tags: readonly TagSlug[];
  /** Keywords that stop the rule, e.g. "reverse" for a fly rule. */
  except?: readonly string[];
  /** Also match the machine's name, not only the exercise's. */
  shouldMatchMachineName?: boolean;
}

/** One word of a compiled keyword: normalized, and whether it's a stem. */
export interface KeywordWord {
  text: string;
  isStem: boolean;
}

export type Keyword = readonly KeywordWord[];

/** A rule with its keywords split and normalized once, at load. */
export interface CompiledAutoTagRule extends Pick<
  AutoTagRule,
  "tags" | "shouldMatchMachineName"
> {
  keywords: readonly Keyword[];
  except: readonly Keyword[];
}

export interface AutoTagInput {
  name: string;
  machineName?: string;
}

/** A tag on an exercise form, as the server saves it in exercise_tags. */
export interface TagChoice {
  slug: TagSlug;
  source: TagSource;
}

/**
 * The tags of an exercise form: the chosen ones, and the slugs the user
 * removed, so suggestions don't bring them back during the same edit.
 */
export interface TagSelection {
  tags: readonly TagChoice[];
  removedSlugs: ReadonlySet<TagSlug>;
}

export interface TagSuggestionsUpdate {
  selection: TagSelection;
  /** autoTag() of the form's current name and machine. */
  suggestedSlugs: readonly TagSlug[];
}

export interface TagSelectionChange {
  selection: TagSelection;
  slug: TagSlug;
}
