import type { SharedUser } from "@/lib/inertia/shared-props.types";

/** A signed-in user as the server shares it, for `stubInertiaPage`. */
export function createTestUser(
  overrides: Partial<SharedUser> = {},
): SharedUser {
  return {
    id: "1",
    displayName: "Rūta Žemaitė",
    email: "ruta@example.com",
    avatarUrl: null,
    locale: "lt",
    theme: "system",
    ...overrides,
  };
}
