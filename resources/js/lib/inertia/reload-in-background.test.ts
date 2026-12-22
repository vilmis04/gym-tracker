import { describe, expect, it, vi } from "vitest";

import { stubInertiaPage } from "@tests/helpers/inertia-page";

import { reloadInBackground } from "./reload-in-background";

describe("reloadInBackground()", () => {
  it("reloads what was asked and drops a network error", () => {
    const { reload } = stubInertiaPage();
    const onSuccess = vi.fn();

    reloadInBackground({ only: ["loggedExercises"], onSuccess });

    const [options] = reload.mock.calls[0] ?? [];
    expect(options).toMatchObject({ only: ["loggedExercises"], onSuccess });
    // `false` tells Inertia the error is handled.
    expect(options?.onNetworkError?.(new Error("offline"))).toBe(false);
  });
});
