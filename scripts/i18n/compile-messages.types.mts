import type compile from "@eloqnt/icu-minify/compile";

/** `messages/*.json`: namespaces of `key → ICU text`. */
export interface MessageTree {
  [key: string]: string | MessageTree;
}

/** The same tree with every message as `use-intl/format-message/format-only` reads it. */
export interface CompiledMessages {
  [key: string]: ReturnType<typeof compile> | CompiledMessages;
}
