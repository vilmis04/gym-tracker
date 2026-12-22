import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ThemeProvider } from "@/components/common/theme/theme-provider";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { SharedUser } from "@/lib/inertia/shared-props.types";
import PrivacyPage from "@/pages/Privacy";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import type { PrivacyPageProps } from "./privacy.types";

const UNSET: PrivacyPageProps = {
  contact: { controllerName: "", contactEmail: "", hosting: "" },
  hasErrorTracking: false,
};

const renderPrivacy = ({
  props = UNSET,
  locale = "en",
  user = null,
}: {
  props?: PrivacyPageProps;
  locale?: Locale;
  user?: SharedUser | null;
} = {}) => {
  stubInertiaPage({ url: `/${locale}/privacy`, user });
  renderWithIntl(
    <ThemeProvider>
      <PrivacyPage {...props} />
    </ThemeProvider>,
    { locale },
  );
};

describe("PrivacyPage", () => {
  it.each([
    { locale: "en", title: "Privacy policy", sectionCount: 9 },
    { locale: "lt", title: "Privatumo politika", sectionCount: 9 },
  ] as const)(
    "has a title and its sections in $locale",
    ({ locale, title, sectionCount }) => {
      renderPrivacy({ locale });

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        title,
      );
      expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(
        sectionCount,
      );
    },
  );

  it("names who runs the app, their address and services when they are set", () => {
    renderPrivacy({
      props: {
        contact: {
          controllerName: "Example Gym",
          contactEmail: "privacy@example.com",
          hosting: "Example Hosting, Finland",
        },
        hasErrorTracking: true,
      },
    });

    expect(screen.getByText(/^Example Gym runs this service/)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "privacy@example.com" }),
    ).toHaveAttribute("href", "mailto:privacy@example.com");
    expect(screen.getByText(/Example Hosting, Finland/)).toBeVisible();
    expect(screen.getByText(/Sentry/)).toBeVisible();
  });

  it("stays readable when nobody set them", () => {
    renderPrivacy();

    expect(screen.getByText(/^Whoever runs this/)).toBeVisible();
    expect(screen.getByText(/^No contact address/)).toBeVisible();
    expect(screen.queryByText(/Sentry/)).toBeNull();
  });

  it.each([
    { user: null, path: "/en" },
    { user: createTestUser(), path: "/en/settings" },
  ])("goes back to $path", ({ user, path }) => {
    renderPrivacy({ user });

    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      path,
    );
  });
});
