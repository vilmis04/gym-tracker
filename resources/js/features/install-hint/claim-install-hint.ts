import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";

/**
 * Asks the server to let this page show the hint, right before it does; the
 * server says yes once per user, whatever tab or phone asks. A failed request
 * is a no: it may have been counted.
 */
export async function claimInstallHint(): Promise<boolean> {
  const result = await requestJson({
    method: "POST",
    url: "/actions/install-hint/claim",
    schema: claimSchema,
  });
  return result.ok && result.data.isClaimed;
}

const claimSchema = z.object({ isClaimed: z.boolean() });
