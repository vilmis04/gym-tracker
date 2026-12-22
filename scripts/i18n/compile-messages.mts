import compile from "@eloqnt/icu-minify/compile";

import type {
  CompiledMessages,
  MessageTree,
} from "./compile-messages.types.mts";
import type { Plugin } from "vite";

/**
 * Vite plugin: compiles the ICU messages of `messages/*.json` at build
 * time, so the browser gets `use-intl`'s formatter without the ICU parser
 * (8 kB gzipped, E10-T03). Components see no difference; the messages in
 * the repo stay plain text, and unit tests read those.
 */
export function compileMessagesPlugin(): Plugin {
  return {
    name: "gym-tracker:compile-messages",
    enforce: "pre",
    config: () => ({
      resolve: {
        alias: [
          {
            find: FORMAT_MESSAGE_IMPORT_REGEX,
            replacement: "use-intl/format-message/format-only",
          },
        ],
      },
      // Pre-bundling in dev would keep the import above out of reach.
      optimizeDeps: { exclude: ["use-intl"] },
    }),
    transform: {
      filter: { id: MESSAGES_FILE_REGEX },
      handler: (source) => ({
        code: JSON.stringify(compileMessages(JSON.parse(source))),
        map: null,
      }),
    },
  };
}

/** Every message of the tree in the compiled form `format-only` reads. */
export function compileMessages(messages: MessageTree): CompiledMessages {
  return Object.fromEntries(
    Object.entries(messages).map(([key, message]) => [
      key,
      typeof message === "string" ? compile(message) : compileMessages(message),
    ]),
  );
}

// The bare import only, not the one it is replaced with:
// "use-intl/format-message"
const FORMAT_MESSAGE_IMPORT_REGEX = /^use-intl\/format-message$/;

// ".../gym-tracker/messages/lt.json"
const MESSAGES_FILE_REGEX = /\/messages\/[a-z]{2}\.json$/;
