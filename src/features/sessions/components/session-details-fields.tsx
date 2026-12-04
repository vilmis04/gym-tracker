"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

import { SESSION_TEXT_MAX_LENGTH } from "../schemas";

import type { SessionDetailsFieldsProps } from "../sessions.types";

/**
 * The New session form's optional details (E07-T02): collapsed into an
 * **Add title or location** row, as on the mock-up, so the form stays one
 * tap away from **Start now**. Opened, it shows **Title** (the generated
 * default as the placeholder; left empty, the session keeps that default)
 * and **Location** with the user's recent locations as one-tap suggestions.
 * Opening moves focus to the title.
 */
export function SessionDetailsFields({
  title,
  onTitleChange,
  defaultTitle,
  location,
  onLocationChange,
  recentLocations,
}: SessionDetailsFieldsProps) {
  const translate = useTranslations("sessions");
  const [isExpanded, setIsExpanded] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const recentLocationsLabelId = useId();

  useEffect(() => {
    if (isExpanded) titleInputRef.current?.focus();
  }, [isExpanded]);

  if (!isExpanded) {
    return (
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setIsExpanded(true)}
        className="-ml-4 self-start text-muted-foreground"
      >
        <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
        {translate("addTitleOrLocation")}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <FormField label={translate("title")}>
        <Input
          ref={titleInputRef}
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={defaultTitle}
          maxLength={SESSION_TEXT_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="next"
        />
      </FormField>
      <div className="flex flex-col gap-2.5">
        <FormField label={translate("location")}>
          <Input
            value={location}
            onChange={(event) => onLocationChange(event.target.value)}
            placeholder={translate("locationPlaceholder")}
            maxLength={SESSION_TEXT_MAX_LENGTH}
            autoComplete="off"
            enterKeyHint="done"
          />
        </FormField>
        {recentLocations.length > 0 && (
          <div
            role="group"
            aria-labelledby={recentLocationsLabelId}
            className="flex flex-col gap-2"
          >
            <span
              id={recentLocationsLabelId}
              className="text-sm text-muted-foreground"
            >
              {translate("recentLocations")}
            </span>
            <div className="flex flex-wrap gap-2">
              {recentLocations.map((recentLocation) => (
                <Button
                  key={recentLocation}
                  variant="secondary"
                  size="sm"
                  onClick={() => onLocationChange(recentLocation)}
                  className="max-w-full"
                >
                  <span className="truncate">{recentLocation}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
