import { useTranslations } from "use-intl";

import { PrivacyPolicyLink } from "@/components/common/privacy/privacy-policy-link";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { DeleteAccountButton } from "./delete-account-button";
import { ExportDataButton } from "./export-data-button";

/**
 * The settings page's Your data section (E10-T05): download everything,
 * delete the account, and the privacy policy that says what both cover.
 */
export function YourDataCard() {
  const translate = useTranslations("settings");

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{translate("dataTitle")}</CardTitle>
        <CardDescription>{translate("dataDescription")}</CardDescription>
      </CardHeader>
      <PrivacyPolicyLink className="self-start" />
      <CardFooter>
        <ExportDataButton />
        <DeleteAccountButton />
      </CardFooter>
    </Card>
  );
}
