import { Link } from "@inertiajs/react";
import { ChartLine, Dumbbell } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

// Placeholder (E02-T06); the section's content comes with its epic (E09).
// Until then it leads to the exercise library (E06-T07), part of Progress.
export default function ProgressPage() {
  const translateNav = useTranslations("nav");
  const translateSection = useTranslations("progress");
  const locale = useLocale();

  return (
    <>
      <PageHeader title={translateNav("progress")} />
      <EmptyState
        icon={<ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
        action={
          <Button variant="secondary" asChild>
            <Link href={getAppPath(locale, "exercises")}>
              <Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />
              {translateSection("libraryLink")}
            </Link>
          </Button>
        }
      />
    </>
  );
}
