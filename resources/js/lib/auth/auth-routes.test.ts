import { describe, expect, it } from "vitest";

import { getHomePath, getLandingPath, getSignInPath } from "./auth-routes";

describe("auth routes", () => {
  it("builds the localized sign-in, Home and landing paths", () => {
    expect(getSignInPath("en")).toBe("/en/sign-in");
    expect(getHomePath("lt")).toBe("/lt/dashboard");
    expect(getLandingPath("en")).toBe("/en");
  });
});
