import { describe, expect, it, vi } from "vitest";

import { createLazyModule } from "./create-lazy-module";

describe("createLazyModule", () => {
  it("imports once, however many wait for it, and answers at once afterwards", async () => {
    const importModule = vi.fn(() => Promise.resolve({ name: "menu" }));
    const lazyModule = createLazyModule(importModule);
    const onLoaded = vi.fn();
    lazyModule.subscribe(onLoaded);
    const stop = lazyModule.subscribe(() => {
      throw new Error("no longer subscribed");
    });
    stop();

    expect(lazyModule.get()).toBeUndefined();
    const loads = await Promise.all([lazyModule.load(), lazyModule.load()]);

    expect(loads).toEqual([{ name: "menu" }, { name: "menu" }]);
    expect(importModule).toHaveBeenCalledOnce();
    expect(onLoaded).toHaveBeenCalledOnce();
    expect(lazyModule.get()).toEqual({ name: "menu" });
  });

  it("tries again after a failure", async () => {
    const importModule = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce("menu");
    const lazyModule = createLazyModule(importModule);

    await expect(lazyModule.load()).rejects.toThrow("offline");
    expect(lazyModule.get()).toBeUndefined();
    await expect(lazyModule.load()).resolves.toBe("menu");
  });
});
