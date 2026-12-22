import * as z from "zod/mini";

import { ErrorCode } from "@/lib/errors";
import { getSocketId } from "@/lib/realtime/echo";
import { fail, type Result } from "@/lib/result";
import { reportError, reportMessage } from "@/lib/sentry/error-reporting";

import { getErrorCodeOfStatus } from "./error-code-of-status";
import { readCookie } from "./read-cookie";

import type { JsonRequest } from "./http.types";

/**
 * Calls one of the server's JSON endpoints (`/actions/…`, support/result in
 * Go) and returns its `Result`: `{ ok: true, data }` with `data` checked
 * against `schema`, or `{ ok: false, error }`. A response that isn't a
 * result (signed out, an expired page, a proxy error) becomes the code for
 * its HTTP status; network errors and unexpected answers are reported and
 * become `UNKNOWN`, so callers never see a thrown error.
 *
 * The session cookie identifies the user; the `XSRF-TOKEN` cookie goes back
 * as `X-XSRF-TOKEN` for the server's CSRF check. A kept-alive request
 * (`isKeptAlive`) carries both too, so it passes the check even when sent
 * as the page goes away (which `navigator.sendBeacon`, without headers,
 * would not). Once the page is connected to Reverb, its socket id goes as
 * `X-Socket-ID`, so the server's broadcast of the change leaves this tab
 * out (`broadcast.ToOthers`): it shows its own change already.
 */
export async function requestJson<Schema extends z.ZodMiniType>({
  method,
  url,
  body,
  schema,
  signal,
  isKeptAlive = false,
}: JsonRequest<Schema>): Promise<Result<z.output<Schema>>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: buildHeaders(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      keepalive: isKeptAlive,
    });
  } catch (error) {
    // A caller that aborted no longer waits for the answer.
    if (!signal?.aborted) reportError(error);
    return fail(ErrorCode.UNKNOWN);
  }

  const parsedBody = resultSchema.safeParse(await readJson(response));
  if (!parsedBody.success) {
    const code = getErrorCodeOfStatus(response.status);
    if (code === ErrorCode.UNKNOWN) {
      // Without the query, which holds what the user searched for.
      const [path] = url.split("?");
      reportMessage(`Unexpected ${response.status} from ${path}`);
    }
    return fail(code);
  }
  if (!parsedBody.data.ok) return fail(parsedBody.data.error);

  // Go sends `null` for no data.
  const data = schema.safeParse(parsedBody.data.data ?? undefined);
  if (!data.success) {
    reportError(data.error);
    return fail(ErrorCode.UNKNOWN);
  }
  return { ok: true, data: data.data };
}

const resultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.enum(ErrorCode) }),
]);

const buildHeaders = (hasBody: boolean): HeadersInit => {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (hasBody) headers["Content-Type"] = "application/json";
  const csrfToken = readCookie("XSRF-TOKEN");
  if (csrfToken !== undefined) headers["X-XSRF-TOKEN"] = csrfToken;
  const socketId = getSocketId();
  if (socketId !== undefined && socketId !== "") {
    headers["X-Socket-ID"] = socketId;
  }
  return headers;
};

const readJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};
