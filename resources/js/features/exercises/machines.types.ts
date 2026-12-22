import type { Locale } from "@/lib/i18n/i18n.types";

import type {
  machineChoiceSchema,
  machineMatchSchema,
  machineSummarySchema,
} from "./schemas";
import type * as z from "zod/mini";

/**
 * A machine with its name in the reader's language (`displayName`, else the
 * `name` it was created with): "Hanteliai" in Lithuanian, "Dumbbells" in
 * English.
 */
export type MachineSummary = z.infer<typeof machineSummarySchema>;

/**
 * A machine search result. `isExactMatch`: a name in any language equals
 * the query ignoring case, accents and spacing (the picker then offers no
 * "Create").
 */
export type MachineMatch = z.infer<typeof machineMatchSchema>;

/** What "Create" picked: a new machine, or the existing one of that name. */
export type MachineChoice = z.infer<typeof machineChoiceSchema>;

export interface CreateMachineInput {
  name: string;
  /** The language of the answer's `displayName`. */
  locale: Locale;
}

export interface RenameMachineInput {
  machineId: string;
  name: string;
  locale: Locale;
}
