import type { preferencesInputSchema } from "./preferences-input-schema";
import type { z } from "zod";

/** The language, the theme or both. */
export type PreferencesInput = z.input<typeof preferencesInputSchema>;
