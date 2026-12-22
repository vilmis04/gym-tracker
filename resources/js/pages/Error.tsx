import { Link, router } from "@inertiajs/react";
import { TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { getLandingPath } from "@/lib/auth/auth-routes";

import type { ErrorPageProps } from "./pages.types";

/**
 * The server's error page (inertia.Middleware's ErrorPage): "Page not found"
 * with a way back for a 404 (an unknown `/lt/…` path or invite record), else
 * "Something went wrong" with **Try again**, saying so when it is a rate
 * limit. The server's message is never
 * shown; server errors are reported on the server.
 */
export default function ErrorPage({ error }: ErrorPageProps) {
  const locale = useLocale();
  const translateErrors = useTranslations("errors");
  const translateCommon = useTranslations("common");
  const isNotFound = error.status === NOT_FOUND_STATUS;

  return (
    <main
      role={isNotFound ? undefined : "alert"}
      className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center"
    >
      {!isNotFound && (
        <span className="flex size-12 items-center justify-center rounded-full bg-surface text-destructive">
          <TriangleAlert aria-hidden="true" size={20} strokeWidth={1.5} />
        </span>
      )}
      <h1 className="text-2xl font-semibold">
        {translateErrors(isNotFound ? "pageNotFoundTitle" : "pageTitle")}
      </h1>
      <p className="max-w-xs text-base text-muted-foreground">
        {translateErrors(
          DESCRIPTION_MESSAGE_KEYS[error.status] ?? "pageDescription",
        )}
      </p>
      {isNotFound ? (
        <Button variant="secondary" asChild>
          <Link href={getLandingPath(locale)}>
            {translateCommon("appName")}
          </Link>
        </Button>
      ) : (
        <Button variant="secondary" onClick={() => router.reload()}>
          {translateCommon("tryAgain")}
        </Button>
      )}
    </main>
  );
}

const NOT_FOUND_STATUS = 404;

const DESCRIPTION_MESSAGE_KEYS: Partial<
  Record<number, "notFound" | "tooManyRequests">
> = {
  404: "notFound",
  429: "tooManyRequests",
};
