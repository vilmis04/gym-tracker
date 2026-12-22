import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createLazyModule } from "./create-lazy-module";
import { useLazyModule } from "./use-lazy-module";
import { useModuleOnceOpened } from "./use-module-once-opened";

describe("useLazyModule", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("loads once the page rests", async () => {
    const importModule = vi.fn(() => Promise.resolve("menu"));
    const lazyModule = createLazyModule(importModule);
    const { result } = renderHook(() =>
      useLazyModule(lazyModule, { isNeeded: false }),
    );

    expect(importModule).not.toHaveBeenCalled();
    await act(() => vi.runAllTimersAsync());

    expect(result.current).toBe("menu");
  });

  it("loads at once when needed and says when it couldn't, each time", async () => {
    const lazyModule = createLazyModule(() =>
      Promise.reject<string>(new Error("offline")),
    );
    const onFailure = vi.fn();
    const { rerender } = renderHook(
      ({ isNeeded }) => useLazyModule(lazyModule, { isNeeded, onFailure }),
      { initialProps: { isNeeded: true } },
    );

    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(onFailure).toHaveBeenCalledTimes(1);
    rerender({ isNeeded: false });
    rerender({ isNeeded: true });
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(onFailure).toHaveBeenCalledTimes(2);
  });

  it("stays quiet when nobody waits for it any more", async () => {
    const lazyModule = createLazyModule(() =>
      Promise.reject<string>(new Error("offline")),
    );
    const onFailure = vi.fn();
    const { unmount } = renderHook(() =>
      useLazyModule(lazyModule, { isNeeded: true, onFailure }),
    );

    unmount();
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(onFailure).not.toHaveBeenCalled();
  });
});

describe("useModuleOnceOpened", () => {
  it("keeps the plain button until it is first pressed, though loaded", async () => {
    const lazyModule = createLazyModule(() => Promise.resolve("menu"));
    const { result, rerender } = renderHook(
      ({ isNeeded }) => useModuleOnceOpened(lazyModule, { isNeeded }),
      { initialProps: { isNeeded: false } },
    );

    await act(() => lazyModule.load());
    expect(result.current).toBeUndefined();
    rerender({ isNeeded: true });
    expect(result.current).toBe("menu");
    rerender({ isNeeded: false });

    expect(result.current).toBe("menu");
  });
});
