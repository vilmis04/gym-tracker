import { Plus } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useTranslations } from "use-intl";

import { Combobox } from "@/components/ui/combobox/combobox";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import { getFilterPillClassName } from "./filter-pill";

import type { MachineFilterPickerProps } from "../library.types";
import type { MachineSummary } from "../machines.types";

/**
 * The library's **+ Machine** pill (E06-T07): the Combobox over the
 * machines exercises use (popover on desktop, full-height sheet on a
 * phone), filtered as the user types by name in their language. Picking one
 * filters by it, replacing the machine picked before.
 */
export function MachineFilterPicker({
  machines,
  selectedId,
  onSelect,
}: MachineFilterPickerProps) {
  const translate = useTranslations("exercises");
  const options = useMemo(
    () => machines.filter((machine) => machine.id !== selectedId),
    [machines, selectedId],
  );

  const search = useCallback(
    (query: string) => {
      const normalizedQuery = normalizeSearchText(query);
      return Promise.resolve(
        options.filter((machine) =>
          normalizeSearchText(machine.displayName).includes(normalizedQuery),
        ),
      );
    },
    [options],
  );

  const selectMachine = (machine: MachineSummary | null) => {
    if (machine !== null) onSelect(machine);
  };

  return (
    <Combobox
      label={translate("libraryMachineFilter")}
      searchPlaceholder={translate("machinePickerSearchPlaceholder")}
      emptyText={translate("machinePickerNoResults")}
      onSearch={search}
      getKey={getMachineId}
      getLabel={getMachineName}
      initialItems={options}
      // Always empty: the pill picks, the filter chips hold the machine.
      value={null}
      onChange={selectMachine}
      trigger={
        <button
          type="button"
          className={getFilterPillClassName({ isOn: false })}
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {translate("libraryMachineFilter")}
        </button>
      }
    />
  );
}

const getMachineId = (machine: MachineSummary) => machine.id;
const getMachineName = (machine: MachineSummary) => machine.displayName;
