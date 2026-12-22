import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRetryWhenOnline } from "./use-retry-when-online";

describe("useRetryWhenOnline()", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tries again a few times after the browser is back online", () => {
    const retryFailed = vi.fn();
    renderHook(() => useRetryWhenOnline(retryFailed));

    window.dispatchEvent(new Event("online"));
    expect(retryFailed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(retryFailed).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60_000);
    expect(retryFailed).toHaveBeenCalledTimes(4);
  });

  it("stops while offline again and once unmounted", () => {
    const retryFailed = vi.fn();
    const { unmount } = renderHook(() => useRetryWhenOnline(retryFailed));

    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("offline"));
    vi.advanceTimersByTime(60_000);
    expect(retryFailed).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("online"));
    unmount();
    vi.advanceTimersByTime(60_000);
    window.dispatchEvent(new Event("online"));
    expect(retryFailed).toHaveBeenCalledTimes(2);
  });
});
