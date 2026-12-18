import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  machineChoiceSchema,
  machineIdSchema,
  machineNameSchema,
  machineSummarySchema,
} from "./schemas";

import type {
  CreateMachineInput,
  MachineChoice,
  MachineSummary,
  RenameMachineInput,
} from "./machines.types";

// The machine endpoints (routes/web.go → handlers/machines). The signed-in
// user always comes from the session, never from the input.

/**
 * "Create “{name}”" in the machine picker: adds a machine with just a name,
 * or, when a machine already has that name in any language (ignoring case,
 * accents and spacing: "smith machine", "Hanteliai"), returns that one with
 * `isCreated: false` instead of failing.
 *
 * - Not 2–60 characters once trimmed → `VALIDATION` (checked before sending)
 */
export async function createMachine({
  name,
  locale,
}: CreateMachineInput): Promise<Result<MachineChoice>> {
  const parsedName = machineNameSchema.safeParse(name);
  if (!parsedName.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "POST",
    url: `/actions/machines?${new URLSearchParams({ locale })}`,
    body: { name: parsedName.data },
    schema: machineChoiceSchema,
  });
}

/**
 * Renames a machine the user created, returning it with its new name.
 *
 * - Not 2–60 characters once trimmed, or not a machine id → `VALIDATION`
 * - Someone else's or a seeded machine → `FORBIDDEN`
 * - Another machine has the name in any language → `CONFLICT`
 * - No such machine → `NOT_FOUND`
 */
export async function renameMachine({
  machineId,
  name,
  locale,
}: RenameMachineInput): Promise<Result<MachineSummary>> {
  const parsedName = machineNameSchema.safeParse(name);
  const parsedId = machineIdSchema.safeParse(machineId);
  if (!parsedName.success || !parsedId.success) {
    return { ok: false, error: "VALIDATION" };
  }
  return requestJson({
    method: "PATCH",
    url: `/actions/machines/${parsedId.data}?${new URLSearchParams({ locale })}`,
    body: { name: parsedName.data },
    schema: machineSummarySchema,
  });
}
