import type { preferencesInputSchema } from "./preferences-input-schema";
import type * as z from "zod/mini";

/** The language, the theme or both. */
export type PreferencesInput = z.input<typeof preferencesInputSchema>;
