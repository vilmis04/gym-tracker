import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import { AUTO_TAG_RULES } from "./rules";

import type { TagSlug } from "./tag-slug";
import type {
  AutoTagInput,
  CompiledAutoTagRule,
  Keyword,
  KeywordWord,
} from "./tags.types";

export const AUTO_TAG_LIMIT = 5;

/**
 * The tags suggested for an exercise by its name and machine's name, from
 * the rules in rules.ts: unique, at most AUTO_TAG_LIMIT, in rule order. Pure
 * and offline, so the form can call it on every keystroke.
 */
export function autoTag({ name, machineName }: AutoTagInput): TagSlug[] {
  const nameWords = splitWords(name);
  const machineWords = machineName === undefined ? [] : splitWords(machineName);

  const slugs = new Set<TagSlug>();
  for (const rule of COMPILED_RULES) {
    const texts = rule.shouldMatchMachineName
      ? [nameWords, machineWords]
      : [nameWords];
    const isMatch =
      texts.some((words) => containsAnyKeyword(words, rule.keywords)) &&
      !texts.some((words) => containsAnyKeyword(words, rule.except));
    if (!isMatch) continue;

    for (const slug of rule.tags) {
      slugs.add(slug);
      if (slugs.size === AUTO_TAG_LIMIT) return [...slugs];
    }
  }
  return [...slugs];
}

// What separates words: anything but a letter or digit, e.g. the space and
// hyphen in "close-grip bench", the apostrophe in "Farmer's walk".
const WORD_SEPARATOR_REGEX = /[^\p{Letter}\p{Number}]+/u;

const STEM_MARKER = "*";

// What separates the words of a rule's keyword: like WORD_SEPARATOR_REGEX
// but keeping the stem marker, e.g. "pull-up*" → "pull", "up*".
const KEYWORD_SEPARATOR_REGEX = /[^\p{Letter}\p{Number}*]+/u;

const splitWords = (text: string): string[] =>
  normalizeSearchText(text)
    .split(WORD_SEPARATOR_REGEX)
    .filter((word) => word !== "");

const compileKeyword = (keyword: string): Keyword =>
  normalizeSearchText(keyword)
    .split(KEYWORD_SEPARATOR_REGEX)
    .filter((word) => word !== "")
    .map((word) => ({
      text: word.replaceAll(STEM_MARKER, ""),
      isStem: word.endsWith(STEM_MARKER),
    }));

const COMPILED_RULES: readonly CompiledAutoTagRule[] = AUTO_TAG_RULES.map(
  (rule) => ({
    tags: rule.tags,
    shouldMatchMachineName: rule.shouldMatchMachineName,
    keywords: rule.keywords.map(compileKeyword),
    except: (rule.except ?? []).map(compileKeyword),
  }),
);

const matchesWord = (word: string, { text, isStem }: KeywordWord) =>
  isStem ? word.startsWith(text) : word === text;

const containsKeyword = (words: readonly string[], keyword: Keyword) => {
  for (let start = 0; start + keyword.length <= words.length; start++) {
    const isMatch = keyword.every((keywordWord, offset) => {
      const word = words[start + offset];
      return word !== undefined && matchesWord(word, keywordWord);
    });
    if (isMatch) return true;
  }
  return false;
};

const containsAnyKeyword = (
  words: readonly string[],
  keywords: readonly Keyword[],
) => keywords.some((keyword) => containsKeyword(words, keyword));
