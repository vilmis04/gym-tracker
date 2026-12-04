"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { AccountMenu } from "@/components/common/app-shell/account-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

import type { PageHeaderProps } from "./page-header.types";

/**
 * The header of every app page (E02-T06): the title as `<h1>` (with an
 * optional muted line under it, E07-T05: a session's status), a back button
 * on detail pages, an optional page action (E05-T02) and the avatar menu
 * (user, language, theme, settings, sign out) on the right.
 */
export function PageHeader({
  title,
  subtitle,
  backHref,
  action,
}: PageHeaderProps) {
  const translate = useTranslations("common");
  const isDetailPage = backHref !== undefined;

  return (
    <header className="flex min-h-11 items-center gap-2">
      {isDetailPage && (
        <Button variant="ghost" size="icon" asChild className="-ml-3">
          <Link href={backHref} aria-label={translate("back")}>
            <ChevronLeft aria-hidden="true" size={24} strokeWidth={1.5} />
          </Link>
        </Button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 lg:gap-1.5">
        <h1
          className={cn(
            "font-semibold tracking-tight break-words",
            isDetailPage ? "text-lg lg:text-2xl" : "text-2xl lg:text-3xl",
          )}
        >
          {title}
        </h1>
        {subtitle !== undefined && (
          <p className="text-sm break-words text-muted-foreground lg:text-base">
            {subtitle}
          </p>
        )}
      </div>
      {action}
      <AccountMenu />
    </header>
  );
}
