import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMachine, renameMachine } from "./machine-actions";

const SMITH_MACHINE = {
  id: "7c8a3c55-5f3e-5d0e-8a0e-1f3b2e4d5c6b",
  name: "Smith machine",
  displayName: "Smith machine",
};

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

const sentBody = () => {
  const [, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
};

describe("createMachine", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the trimmed name and returns the machine it picked", async () => {
    const choice = { machine: SMITH_MACHINE, isCreated: false };
    respondWith({ ok: true, data: choice });

    await expect(
      createMachine({ name: "  smith machine ", locale: "en" }),
    ).resolves.toEqual({ ok: true, data: choice });
    expect(fetch).toHaveBeenCalledWith(
      "/actions/machines?locale=en",
      expect.objectContaining({ method: "POST" }),
    );
    expect(sentBody()).toEqual({ name: "smith machine" });
  });

  it.each([" a ", "", "a".repeat(61)])(
    "refuses %j without asking the server",
    async (name) => {
      await expect(createMachine({ name, locale: "en" })).resolves.toEqual({
        ok: false,
        error: "VALIDATION",
      });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("counts characters, not UTF-16 units, like the server", async () => {
    respondWith({
      ok: true,
      data: { machine: SMITH_MACHINE, isCreated: true },
    });

    await createMachine({ name: "🏋".repeat(60), locale: "en" });

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("renameMachine", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("patches the machine's name", async () => {
    const renamed = { ...SMITH_MACHINE, name: "Smith", displayName: "Smith" };
    respondWith({ ok: true, data: renamed });

    await expect(
      renameMachine({
        machineId: SMITH_MACHINE.id,
        name: "Smith ",
        locale: "lt",
      }),
    ).resolves.toEqual({ ok: true, data: renamed });
    expect(fetch).toHaveBeenCalledWith(
      `/actions/machines/${SMITH_MACHINE.id}?locale=lt`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(sentBody()).toEqual({ name: "Smith" });
  });

  it("passes on the server's refusal", async () => {
    respondWith({ ok: false, error: "FORBIDDEN" }, 403);

    await expect(
      renameMachine({
        machineId: SMITH_MACHINE.id,
        name: "Mine",
        locale: "en",
      }),
    ).resolves.toEqual({ ok: false, error: "FORBIDDEN" });
  });

  it("refuses a malformed id without asking the server", async () => {
    await expect(
      renameMachine({ machineId: "../users", name: "Mine", locale: "en" }),
    ).resolves.toEqual({ ok: false, error: "VALIDATION" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
