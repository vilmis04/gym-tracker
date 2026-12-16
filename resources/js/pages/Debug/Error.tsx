import { useState } from "react";

/**
 * Error tracking check (E01-T07), served only with ENABLE_TEST_ERROR_PAGE
 * set. `/debug/error?throw=server` fails on the server; the button throws
 * while rendering here. Both messages contain a fake email address, so the
 * event shows that scrubbing works (it must arrive as `[email]`).
 * Developer-only, so not translated.
 */
export default function DebugErrorPage() {
  const [shouldThrow, setShouldThrow] = useState(false);
  if (shouldThrow) {
    throw new Error(
      "Test client component error for test-user@example.com (E01-T07)",
    );
  }

  return (
    <main className="p-8">
      <h1>Error tracking test</h1>
      <button type="button" onClick={() => setShouldThrow(true)}>
        Throw in a client component
      </button>
    </main>
  );
}
