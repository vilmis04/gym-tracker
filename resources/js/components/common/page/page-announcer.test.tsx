import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { stubInertiaPage } from "@tests/helpers/inertia-page";

import { MAIN_CONTENT_ID } from "./main-content-id";
import { PageAnnouncer } from "./page-announcer";

const renderPage = () => (
  <>
    <a href="/en">Home</a>
    <main id={MAIN_CONTENT_ID} tabIndex={-1} />
    <PageAnnouncer />
  </>
);

const openPage = (url: string, title: string) => {
  stubInertiaPage({ url });
  document.title = title;
};

afterEach(() => {
  document.title = "";
});

describe("PageAnnouncer", () => {
  it("announces the next page, not the first, and gives its content the lost focus", async () => {
    openPage("/en", "Home");
    const { rerender } = render(renderPage());
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    openPage("/en/sessions", "Sessions");
    rerender(renderPage());

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Sessions"),
    );
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("leaves the focus on a link that is still there", async () => {
    openPage("/en", "Home");
    const { rerender } = render(renderPage());
    screen.getByRole("link").focus();

    openPage("/en/sessions", "Sessions");
    rerender(renderPage());

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Sessions"),
    );
    expect(screen.getByRole("link")).toHaveFocus();
  });
});
