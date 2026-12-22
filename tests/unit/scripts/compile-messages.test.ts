import compile from "@eloqnt/icu-minify/compile";
import {
  _createCache,
  _createIntlFormatters,
  createTranslator,
} from "use-intl";
import formatCompiledMessage from "use-intl/format-message/format-only";
import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/locales";
import { MESSAGES } from "@/lib/i18n/messages";

import { compileMessages } from "../../../scripts/i18n/compile-messages.mts";

// An argument or a tag: "{count, plural, …}", "{name}", "<unit>"
const ARGUMENT_REGEX = /\{(\w+)\s*[,}]|<(\w+)>/g;
// One, few, many and other in Lithuanian; zero is a common "nothing yet".
const COUNTS = [0, 1, 2, 11, 21, 1.5];

const createValues = (message: string, count: number) =>
  Object.fromEntries(
    [...message.matchAll(ARGUMENT_REGEX)].map(([, argument, tag]) =>
      tag === undefined
        ? [argument, count]
        : [tag, (chunks: unknown) => `[${String(chunks)}]`],
    ),
  );

describe("compileMessages", () => {
  // The build ships the compiled form (vite.config.ts), these tests and the
  // translators read the ICU text: both have to say the same.
  it.each(LOCALES)("says what every %s message says", (locale) => {
    const messages = MESSAGES[locale];
    const cache = _createCache();
    const formatters = _createIntlFormatters(cache);

    const mismatches = Object.entries(messages).flatMap(
      ([namespace, namespaceMessages]) =>
        Object.entries(namespaceMessages).flatMap(([key, message]) => {
          const translate = createTranslator({ locale, messages: { message } });
          return COUNTS.flatMap((count) => {
            const values = createValues(message, count);
            const path = `${namespace}.${key}`;
            const expected = String(translate.rich("message", values));
            const actual = String(
              formatCompiledMessage(path, compile(message), values, {
                cache,
                formatters,
                locale,
              }),
            );
            return actual === expected ? [] : [{ path, actual, expected }];
          });
        }),
    );

    expect(mismatches).toEqual([]);
  });

  it("compiles every message of the tree; plain text stays text", () => {
    expect(
      compileMessages({ ui: { close: "Close", remove: "Remove {item}" } }),
    ).toEqual({ ui: { close: "Close", remove: compile("Remove {item}") } });
  });
});
