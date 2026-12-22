import * as z from "zod/mini";

import { ErrorCode } from "@/lib/errors";
import { getErrorCodeOfStatus } from "@/lib/http/error-code-of-status";
import { requestJson } from "@/lib/http/request-json";
import type { Locale } from "@/lib/i18n/i18n.types";
import { fail, ok, type Result } from "@/lib/result";
import { reportError } from "@/lib/sentry/error-reporting";
import { saveFile } from "@/lib/utils/save-file";

/**
 * Downloads everything the app keeps about the signed-in user as a JSON file
 * (actions.ExportAccount in Go). Fetched rather than linked to, so a page
 * offline, signed out or over the limit can say so.
 */
export async function downloadAccountExport(
  locale: Locale,
): Promise<Result<void>> {
  try {
    const response = await fetch(`/actions/account/export?locale=${locale}`, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return fail(getErrorCodeOfStatus(response.status));

    const disposition = response.headers.get("Content-Disposition") ?? "";
    const [, fileName = DEFAULT_FILE_NAME] =
      FILE_NAME_REGEX.exec(disposition) ?? [];
    saveFile(await response.blob(), fileName);
    return ok();
  } catch (error) {
    reportError(error);
    return fail(ErrorCode.UNKNOWN);
  }
}

/** Deletes the account for good and signs out; `confirmation` is the word the user typed. */
export function deleteAccount(confirmation: string): Promise<Result<void>> {
  return requestJson({
    method: "POST",
    url: "/actions/account/delete",
    body: { confirmation },
    schema: z.void(),
  });
}

// The name in `attachment; filename="gym-tracker-export-2026-12-22.json"`,
// quoted or not.
const FILE_NAME_REGEX = /filename="?([\w.-]+)"?/;

const DEFAULT_FILE_NAME = "gym-tracker-export.json";
