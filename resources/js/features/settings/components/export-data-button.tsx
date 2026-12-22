import { Download } from "lucide-react";
import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";

import { downloadAccountExport } from "../account-actions";
import { getAccountErrorKey } from "./account-error-key";

/** Downloads everything the user logged as a JSON file (E10-T05). */
export function ExportDataButton() {
  const translate = useTranslations("settings");
  const translateMessage = useTranslations();
  const locale = useLocale();
  const [isExporting, setIsExporting] = useState(false);

  const exportData = async () => {
    setIsExporting(true);
    const result = await downloadAccountExport(locale);
    setIsExporting(false);
    if (!result.ok) {
      showToast(
        translateMessage(
          getAccountErrorKey(result.error, "settings.exportFailed"),
        ),
      );
    }
  };

  return (
    <Button
      variant="secondary"
      isLoading={isExporting}
      loadingLabel={translate("exportingData")}
      onClick={() => void exportData()}
    >
      <Download aria-hidden="true" size={20} strokeWidth={1.5} />
      {translate("exportData")}
    </Button>
  );
}
