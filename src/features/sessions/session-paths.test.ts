import { describe, expect, it } from "vitest";

import {
  getNewSessionPath,
  getSessionPath,
  getSessionsPath,
} from "./session-paths";

describe("session paths", () => {
  it("builds the Sessions page path with the open tab (none for Upcoming)", () => {
    expect(getSessionsPath("lt")).toBe("/lt/sessions");
    expect(getSessionsPath("en", "upcoming")).toBe("/en/sessions");
    expect(getSessionsPath("en", "invitations")).toBe(
      "/en/sessions?tab=invitations",
    );
    expect(getSessionsPath("lt", "history")).toBe("/lt/sessions?tab=history");
  });

  it("builds the New session form and session page paths", () => {
    expect(getNewSessionPath("en")).toBe("/en/sessions/new");
    expect(getNewSessionPath("lt", "user_1")).toBe(
      "/lt/sessions/new?buddy=user_1",
    );
    expect(getSessionPath("en", "abc")).toBe("/en/sessions/abc");
  });
});
