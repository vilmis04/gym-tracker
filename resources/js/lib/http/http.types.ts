import type { z } from "zod";

export interface JsonRequest<Schema extends z.ZodType> {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;
  /** Sent as JSON; leave out for none. */
  body?: unknown;
  /** Checks the result's `data`; `z.undefined()` for none. */
  schema: Schema;
  /** Aborts the request (an aborted request isn't reported). */
  signal?: AbortSignal;
  /**
   * Lets the request outlive the page (`fetch`'s `keepalive`): a save sent
   * while the user leaves still reaches the server. Bodies up to 64 KB.
   */
  isKeptAlive?: boolean;
}
