// @vitest-environment node
import { describe, expect, it } from "vitest";

import { sentryOptions } from "./options";
import { scrubBreadcrumb, scrubEvent } from "./scrub";

describe("sentryOptions()", () => {
  it("scrubs events and collects no user data", () => {
    const options = sentryOptions({
      dsn: "http://public@127.0.0.1:1/1",
      environment: "",
      release: "",
    });

    expect(options).toMatchObject({
      dsn: "http://public@127.0.0.1:1/1",
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
      tracesSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpBodies: [],
        urlQueryParams: false,
      },
    });
    expect(options).not.toHaveProperty("release");
    expect(options).not.toHaveProperty("environment");
  });

  it("sets the environment and release when the server gives them", () => {
    const options = sentryOptions({
      dsn: "x",
      environment: "production",
      release: "abc123",
    });

    expect(options).toMatchObject({
      environment: "production",
      release: "abc123",
    });
  });
});
