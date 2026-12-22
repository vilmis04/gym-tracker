import type { AppRequest, AppResponse } from "./load.types.mts";

/** One browser as far as the server can tell: cookies and the CSRF header. */
export class AppClient {
  readonly #baseUrl: string;
  readonly #cookies = new Map<string, string>();

  constructor(baseUrl: string) {
    this.#baseUrl = baseUrl;
  }

  setCookie(name: string, value: string) {
    this.#cookies.set(name, value);
  }

  async send({ method, path, body }: AppRequest): Promise<AppResponse> {
    const startedAt = performance.now();
    const response = await fetch(new URL(path, this.#baseUrl), {
      method,
      redirect: "manual",
      headers: this.#buildHeaders(path.startsWith("/actions/")),
      body: body === undefined ? null : JSON.stringify(body),
    });
    const text = await response.text();
    const durationMs = performance.now() - startedAt;
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = COOKIE_REGEX.exec(cookie) ?? [];
      if (name !== undefined && value !== undefined) {
        this.#cookies.set(name, value);
      }
    }
    return { status: response.status, text, durationMs };
  }

  #buildHeaders(isAction: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: isAction ? "application/json" : "text/html",
      Cookie: [...this.#cookies]
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    };
    if (isAction) {
      headers["Content-Type"] = "application/json";
      headers["X-Requested-With"] = "XMLHttpRequest";
    }
    const csrfToken = this.#cookies.get("XSRF-TOKEN");
    if (csrfToken !== undefined) {
      headers["X-XSRF-TOKEN"] = decodeURIComponent(csrfToken);
    }
    return headers;
  }
}

// "XSRF-TOKEN=eyJpdiI6…; Path=/; Secure"
const COOKIE_REGEX = /^([^=;]+)=([^;]*)/;
