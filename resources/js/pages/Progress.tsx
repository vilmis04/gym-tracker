import { ChartLine } from "lucide-react";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { EmptyState } from "@/components/ui/empty-state";

// Placeholder (E02-T06); the section's content comes with its epic.
export default function ProgressPage() {
  const translateNav = useTranslations("nav");
  const translateSection = useTranslations("progress");

  return (
    <>
      <PageHeader title={translateNav("progress")} />
      <EmptyState
        icon={<ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
    </>
  );
}
