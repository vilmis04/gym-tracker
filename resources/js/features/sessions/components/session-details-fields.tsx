import { useId } from "react";
import { useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

import {
  SESSION_LOCATION_MAX_LENGTH,
  SESSION_TITLE_MAX_LENGTH,
} from "../schemas";

import type { SessionDetailsFieldsProps } from "../sessions.types";

/**
 * **Title** (optional; the placeholder is the generated title the session
 * gets without one) and **Location** (optional free text, with the user's
 * recent locations as one-tap suggestions). The browser stops typing past
 * the limits, so they need no error message.
 */
export function SessionDetailsFields({
  title,
  onTitleChange,
  defaultTitle,
  location,
  onLocationChange,
  recentLocations,
}: SessionDetailsFieldsProps) {
  const translate = useTranslations("newSession");
  const suggestionsLabelId = useId();
  const suggestions = recentLocations.filter(
    (recent) => recent !== location.trim(),
  );

  return (
    <>
      <FormField label={translate("title")}>
        <Input
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={defaultTitle}
          maxLength={SESSION_TITLE_MAX_LENGTH}
          autoComplete="off"
        />
      </FormField>
      <div className="flex flex-col gap-3">
        <FormField label={translate("location")}>
          <Input
            value={location}
            onChange={(event) => onLocationChange(event.target.value)}
            maxLength={SESSION_LOCATION_MAX_LENGTH}
            autoComplete="off"
          />
        </FormField>
        {suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <span
              id={suggestionsLabelId}
              className="text-sm text-muted-foreground"
            >
              {translate("recentLocations")}
            </span>
            <ul
              aria-labelledby={suggestionsLabelId}
              className="flex flex-wrap gap-2"
            >
              {suggestions.map((recent) => (
                <li key={recent} className="max-w-full">
                  <button
                    type="button"
                    onClick={() => onLocationChange(recent)}
                    className={cn(
                      "flex h-11 max-w-full cursor-pointer items-center rounded-full border border-border px-3.5 text-sm text-foreground transition-colors duration-150 ease-out hover:bg-surface",
                      FOCUS_RING_CLASS_NAME,
                    )}
                  >
                    <span className="truncate">{recent}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
