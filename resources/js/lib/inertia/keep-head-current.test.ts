import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { stubInertiaPage } from "@tests/helpers/inertia-page";

import { keepHeadCurrent } from "./keep-head-current";

const fireInertiaEvent = (
  name: "navigate" | "clientVisit" | "success",
  title: string,
) => {
  document.dispatchEvent(
    new CustomEvent(`inertia:${name}`, {
      detail: { page: { props: { head: [`<title>${title}</title>`] } } },
    }),
  );
};

describe("keepHeadCurrent()", () => {
  let replace: ReturnType<typeof stubInertiaPage>["replace"];
  let stop: () => void;

  beforeEach(() => {
    ({ replace } = stubInertiaPage());
    replace.mockClear();
    stop = keepHeadCurrent();
    fireInertiaEvent("navigate", "Pradžia");
  });

  afterEach(() => stop());

  it("has Inertia show the head of a visit that replaced the page", () => {
    fireInertiaEvent("success", "Home");

    expect(replace).toHaveBeenCalledExactlyOnceWith({
      preserveScroll: true,
      preserveState: true,
      preserveFlash: true,
    });

    fireInertiaEvent("clientVisit", "Home");
    fireInertiaEvent("success", "Home");
    expect(replace).toHaveBeenCalledOnce();
  });

  it("leaves visits alone whose head Inertia has shown", () => {
    fireInertiaEvent("navigate", "Sessions");
    fireInertiaEvent("success", "Sessions");

    expect(replace).not.toHaveBeenCalled();
  });
});
