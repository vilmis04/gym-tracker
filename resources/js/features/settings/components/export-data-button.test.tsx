import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { reportError } from "@/lib/sentry/error-reporting";
import { saveFile } from "@/lib/utils/save-file";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { ExportDataButton } from "./export-data-button";

vi.mock("@/lib/utils/save-file", () => ({ saveFile: vi.fn() }));
vi.mock("@/lib/sentry/error-reporting", () => ({ reportError: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const fetchExport = vi.fn<typeof fetch>();

const exportData = async () => {
  renderWithIntl(<ExportDataButton />, { locale: "lt" });
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Eksportuoti duomenis" }));
};

describe("ExportDataButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchExport);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("saves the file under the server's name", async () => {
    fetchExport.mockResolvedValue(
      new Response("{}", {
        headers: {
          "Content-Disposition":
            'attachment; filename="gym-tracker-export-2026-12-22.json"',
        },
      }),
    );
    await exportData();

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe(
      "gym-tracker-export-2026-12-22.json",
    );
    expect(fetchExport.mock.lastCall?.[0]).toBe(
      "/actions/account/export?locale=lt",
    );
    expect(showToast).not.toHaveBeenCalled();
  });

  it("says so when the server refuses", async () => {
    fetchExport.mockResolvedValue(new Response("{}", { status: 500 }));
    await exportData();

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledExactlyOnceWith(
        "Nepavyko eksportuoti duomenų. Bandykite dar kartą.",
      ),
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("says so and reports it when the request fails", async () => {
    fetchExport.mockRejectedValue(new TypeError("Failed to fetch"));
    await exportData();

    await waitFor(() => expect(showToast).toHaveBeenCalledOnce());
    expect(reportError).toHaveBeenCalledOnce();
  });
});
