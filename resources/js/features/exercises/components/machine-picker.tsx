import { useCallback, useRef } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Combobox } from "@/components/ui/combobox/combobox";
import type { ComboboxSearchOptions } from "@/components/ui/combobox/combobox.types";
import { showToast } from "@/components/ui/toast";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";

import { CATALOG_SEARCH_MIN_QUERY_LENGTH } from "../catalog-query";
import { createMachine } from "../machine-actions";
import { fetchMachineSuggestions, searchMachines } from "../search-machines";
import { useCatalogSuggestions } from "./use-catalog-suggestions";

import type { MachinePickerProps, PickerMachine } from "./machine-picker.types";

/**
 * The exercise form's **Machine** field (E06-T06): the Combobox over the
 * machines. Before typing it lists the common machines (those most
 * exercises use); from two characters it shows the ranked search in both
 * languages, each machine named in the reader's language. "Create
 * “{query}”" (while no machine's name in any language equals the query)
 * adds a machine with just that name in one tap and selects it; if one
 * already has the name ("smith machine" for "Smith machine", "Hanteliai"
 * in English) that one is selected instead, with a toast saying so.
 */
export function MachinePicker({
  value,
  onChange,
  disabled,
  className,
  id,
  "aria-describedby": describedBy,
  "aria-invalid": isInvalid,
}: MachinePickerProps) {
  const translate = useTranslations("exercises");
  const translateError = useTranslations();
  const locale = useLocale();
  const { suggestions, refresh } = useCatalogSuggestions(
    fetchMachineSuggestions,
  );
  // Counts the user's picks, so a slow "Create" doesn't override a machine
  // picked after it.
  const pickCountRef = useRef(0);

  const search = useCallback(
    (query: string, { signal }: ComboboxSearchOptions) =>
      searchMachines(query, { locale, signal }),
    [locale],
  );

  const selectMachine = (machine: PickerMachine | null) => {
    if (machine === null) return;
    pickCountRef.current += 1;
    onChange(machine);
  };

  const createAndSelectMachine = async (name: string) => {
    pickCountRef.current += 1;
    const pickCount = pickCountRef.current;
    const result = await createMachine({ name, locale });
    if (pickCount !== pickCountRef.current) return;
    if (!result.ok) {
      showToast(
        translateError(
          CREATE_ERROR_MESSAGE_KEYS[result.error] ??
            "exercises.machineCreateFailed",
        ),
      );
      return;
    }
    const { machine, isCreated } = result.data;
    onChange(machine);
    if (!isCreated) {
      showToast(
        translate("machineSelectedExisting", { name: machine.displayName }),
      );
    }
  };

  const refreshWhenOpened = (isOpen: boolean) => {
    if (isOpen) refresh();
  };

  return (
    <Combobox
      label={translate("machinePickerLabel")}
      placeholder={translate("machinePickerPlaceholder")}
      searchPlaceholder={translate("machinePickerSearchPlaceholder")}
      emptyText={translate("machinePickerNoResults")}
      onSearch={search}
      minQueryLength={CATALOG_SEARCH_MIN_QUERY_LENGTH}
      getKey={getMachineId}
      getLabel={getMachineName}
      initialItems={suggestions ?? NO_MACHINES}
      initialItemsHeading={translate("machinePickerCommon")}
      value={value}
      onChange={selectMachine}
      onOpenChange={refreshWhenOpened}
      allowCreate
      onCreate={(name) => void createAndSelectMachine(name)}
      isExactMatch={isExactMatch}
      disabled={disabled}
      className={className}
      id={id}
      aria-describedby={describedBy}
      aria-invalid={isInvalid}
    />
  );
}

const CREATE_ERROR_MESSAGE_KEYS: Partial<
  Record<ErrorCode, "exercises.machineNameLength" | "errors.tooManyRequests">
> = {
  VALIDATION: "exercises.machineNameLength",
  TOO_MANY_REQUESTS: errorMessageKey.TOO_MANY_REQUESTS,
};

const NO_MACHINES: readonly PickerMachine[] = [];

const getMachineId = (machine: PickerMachine) => machine.id;
const getMachineName = (machine: PickerMachine) => machine.displayName;

// The server compares every language's name ("hanteliai" is exact for
// Dumbbells in English); suggestions show only before typing.
const isExactMatch = (machine: PickerMachine) =>
  "isExactMatch" in machine && machine.isExactMatch;
