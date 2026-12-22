import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAIN_CONTENT_ID } from "@/components/common/page/main-content-id";
import type { Locale } from "@/lib/i18n/i18n.types";
import {
  forgetInstallPrompt,
  watchForInstallPrompt,
} from "@/lib/web-app/install-prompt";
import { createInstallPromptEvent } from "@tests/helpers/install-prompt";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { InstallHint } from "./install-hint";

const PHONE_QUERY = "(hover: none) and (pointer: coarse)";
const INSTALLED_QUERY = "(display-mode: standalone)";
const IPHONE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15";
const ANDROID_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0";

let scrollCardIntoView: (() => void) | null = null;

const stubDevice = ({
  userAgent,
  queries = [PHONE_QUERY],
  maxTouchPoints = 5,
}: {
  userAgent: string;
  queries?: readonly string[];
  maxTouchPoints?: number;
}) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  Object.defineProperty(navigator, "maxTouchPoints", {
    value: maxTouchPoints,
    configurable: true,
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: queries.includes(query),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

const stubClaim = (isClaimed: boolean) => {
  const fetchClaim = vi.fn(() =>
    Promise.resolve(Response.json({ ok: true, data: { isClaimed } })),
  );
  vi.stubGlobal("fetch", fetchClaim);
  return fetchClaim;
};

const renderHint = async ({
  isDue = true,
  locale = "en",
}: { isDue?: boolean; locale?: Locale } = {}) => {
  const view = renderWithIntl(
    <main id={MAIN_CONTENT_ID} tabIndex={-1}>
      <InstallHint isDue={isDue} />
    </main>,
    { locale },
  );
  await act(() => vi.dynamicImportSettled());
  return view;
};

const seeCard = async () => {
  await waitFor(() => expect(scrollCardIntoView).not.toBeNull());
  await act(async () => scrollCardIntoView?.());
};

describe("InstallHint", () => {
  beforeEach(() => {
    scrollCardIntoView = null;
    // The page rests at once, so the card's chunk loads.
    vi.stubGlobal("requestIdleCallback", (task: () => void) => task());
    vi.stubGlobal("cancelIdleCallback", () => {});
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        #onChange: IntersectionObserverCallback;
        constructor(onChange: IntersectionObserverCallback) {
          this.#onChange = onChange;
        }
        observe() {
          scrollCardIntoView = () =>
            this.#onChange(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
        disconnect() {
          scrollCardIntoView = null;
        }
      },
    );
  });

  afterEach(() => {
    act(forgetInstallPrompt);
    vi.unstubAllGlobals();
  });

  it("tells iPhone users where the button is, once the card is on the screen", async () => {
    stubDevice({ userAgent: IPHONE_USER_AGENT });
    const fetchClaim = stubClaim(true);
    await renderHint();

    await waitFor(() => expect(scrollCardIntoView).not.toBeNull());
    expect(
      screen.getByText("Open it like an app").closest("section"),
    ).toHaveClass("invisible");
    expect(fetchClaim).not.toHaveBeenCalled();

    await seeCard();

    const card = await screen.findByRole("region", {
      name: "Open it like an app",
    });
    await waitFor(() => expect(card).not.toHaveClass("invisible"));
    expect(card).toHaveTextContent("Choose “Add to Home Screen”.");
    expect(
      screen.queryByRole("button", { name: "Install" }),
    ).not.toBeInTheDocument();
    expect(fetchClaim).toHaveBeenCalledExactlyOnceWith(
      "/actions/install-hint/claim",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("goes away with Close and gives the focus to the page", async () => {
    stubDevice({ userAgent: IPHONE_USER_AGENT });
    stubClaim(true);
    await renderHint({ locale: "lt" });
    await seeCard();

    await userEvent.click(
      await screen.findByRole("button", { name: "Uždaryti" }),
    );

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("stays while Home's props say it isn't due any more", async () => {
    stubDevice({ userAgent: IPHONE_USER_AGENT });
    stubClaim(true);
    const { rerender } = await renderHint();
    await seeCard();
    await screen.findByRole("button", { name: "Close" });

    rerender(
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        <InstallHint isDue={false} />
      </main>,
    );

    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("doesn't show when another tab or phone was first", async () => {
    stubDevice({ userAgent: IPHONE_USER_AGENT });
    stubClaim(false);
    await renderHint();
    await seeCard();

    await waitFor(() =>
      expect(screen.queryByText("Open it like an app")).not.toBeInTheDocument(),
    );
  });

  it("opens Android's install dialog and goes away when it is answered", async () => {
    stubDevice({ userAgent: ANDROID_USER_AGENT });
    stubClaim(true);
    watchForInstallPrompt();
    const { event, answer } = createInstallPromptEvent();
    const prompt = vi.spyOn(event, "prompt");
    // Chrome makes its offer after the page has loaded.
    await renderHint();
    expect(scrollCardIntoView).toBeNull();
    act(() => void window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    await seeCard();

    await userEvent.click(
      await screen.findByRole("button", { name: "Install" }),
    );
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: /Install/ })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await act(async () => answer());

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it.each([
    {
      device: "the installed app",
      userAgent: IPHONE_USER_AGENT,
      queries: [PHONE_QUERY, INSTALLED_QUERY],
    },
    {
      device: "a computer",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      queries: [],
      maxTouchPoints: 0,
    },
    {
      device: "a phone whose browser can't install it",
      userAgent: "Mozilla/5.0 (Android 16; Mobile; rv:146.0) Firefox/146.0",
    },
  ])("isn't used up on $device", async ({ device: _device, ...device }) => {
    stubDevice(device);
    const fetchClaim = stubClaim(true);
    await renderHint();

    expect(screen.queryByText("Open it like an app")).not.toBeInTheDocument();
    expect(scrollCardIntoView).toBeNull();
    expect(fetchClaim).not.toHaveBeenCalled();
  });

  it("knows an iPad, which says it is a Mac", async () => {
    stubDevice({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    });
    stubClaim(true);
    await renderHint();
    await seeCard();

    expect(await screen.findByRole("region")).toBeInTheDocument();
  });

  it("shows nothing while it isn't due", async () => {
    stubDevice({ userAgent: IPHONE_USER_AGENT });
    await renderHint({ isDue: false });

    expect(screen.queryByText("Open it like an app")).not.toBeInTheDocument();
  });
});
