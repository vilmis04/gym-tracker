import { useTranslations } from "use-intl";

import type { TrainingNumbersProps } from "../progress.types";

/**
 * Sessions this month, the weekly streak and this month's records (E09-T05),
 * on the progress overview and desktop Home: three columns on phones, a row
 * of large numbers from 1024 px.
 */
export function TrainingNumbers({
  overview: { sessionsThisMonth, weeklyStreak, recordsThisMonth },
}: TrainingNumbersProps) {
  const translate = useTranslations("progress");
  const items = [
    { label: translate("sessionsThisMonth"), value: sessionsThisMonth },
    {
      label: translate("weeklyStreak"),
      value: translate.rich("streakWeeks", {
        count: weeklyStreak,
        // Beside the number in full size it wouldn't fit a phone's column.
        unit: (chunks) => <span className="text-sm lg:text-3xl">{chunks}</span>,
      }),
    },
    { label: translate("recordsThisMonth"), value: recordsThisMonth },
  ];

  return (
    <section aria-label={translate("trainingNumbers")}>
      <dl className="grid grid-cols-3 gap-4 lg:flex lg:gap-14">
        {items.map(({ label, value }) => (
          <div
            key={label}
            className="flex min-w-0 flex-col justify-between gap-1"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold tracking-tight lg:text-3xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
