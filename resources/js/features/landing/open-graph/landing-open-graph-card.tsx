import { Dumbbell } from "lucide-react";
import { useTranslations } from "use-intl";

/** The size link previews expect (1.91:1); handlers/landing uses the same. */
export const LANDING_OPEN_GRAPH_IMAGE_SIZE = { width: 1200, height: 630 };

/**
 * The landing page's Open Graph image (E04-T05), shown in link previews
 * (messengers, social networks): the landing page's dumbbell mark, the app
 * name, the tagline and the three benefits on the light theme's earth
 * tones, in the page's language. Rendered by the developer page
 * `/dev/og-image/{locale}`, which `npm run og:images` screenshots into
 * `public/og-image-{locale}.png`.
 */
export function LandingOpenGraphCard() {
  const translateCommon = useTranslations("common");
  const translateLanding = useTranslations("landing");

  return (
    <div
      data-og-card=""
      className="flex flex-col justify-between bg-background p-16 text-foreground"
      style={LANDING_OPEN_GRAPH_IMAGE_SIZE}
    >
      <div className="flex flex-col gap-5">
        <span className="flex size-20 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Dumbbell aria-hidden="true" size={40} strokeWidth={1.5} />
        </span>
        <p className="text-[88px] leading-tight tracking-[-2px]">
          {translateCommon("appName")}
        </p>
        <p className="text-[40px] text-muted-foreground">
          {translateLanding("ogTagline")}
        </p>
      </div>
      <ul className="flex flex-wrap gap-3">
        {BENEFIT_TITLE_KEYS.map((titleKey) => (
          <li
            key={titleKey}
            className="rounded-full bg-surface px-6 py-3 text-[26px]"
          >
            {translateLanding(titleKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}

const BENEFIT_TITLE_KEYS = [
  "benefitBuddiesTitle",
  "benefitLastAttemptTitle",
  "benefitProgressTitle",
] as const;
