import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createThrottle } from "./create-throttle";

describe("createThrottle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the first request at once", () => {
    const callback = vi.fn();
    createThrottle(callback, 1000).request();

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("turns requests during the interval into one run at its end", () => {
    const callback = vi.fn();
    const throttle = createThrottle(callback, 1000);

    throttle.request();
    vi.advanceTimersByTime(300);
    throttle.request();
    throttle.request();
    vi.advanceTimersByTime(699);
    expect(callback).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5000);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("runs at once again after a quiet interval", () => {
    const callback = vi.fn();
    const throttle = createThrottle(callback, 1000);

    throttle.request();
    vi.advanceTimersByTime(1000);
    throttle.request();

    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("drops a waiting run when cancelled", () => {
    const callback = vi.fn();
    const throttle = createThrottle(callback, 1000);

    throttle.request();
    throttle.request();
    throttle.cancel();
    vi.advanceTimersByTime(5000);

    expect(callback).toHaveBeenCalledTimes(1);
  });
});
