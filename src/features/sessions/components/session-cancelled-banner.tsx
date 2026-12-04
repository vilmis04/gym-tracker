import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * The top of a cancelled session's page (E07-T05): "This session was
 * cancelled. It can't be changed." on the surface color, like the
 * invitation banner's block; the page offers no edit controls under it.
 */
export function SessionCancelledBanner() {
  const translate = useTranslations("sessions");

  return (
    <p className="flex items-start gap-3 rounded-xl bg-surface p-4.5">
      <Ban
        aria-hidden="true"
        size={20}
        strokeWidth={1.5}
        className="mt-0.5 shrink-0 text-muted-foreground"
      />
      {translate("cancelledBanner")}
    </p>
  );
}
