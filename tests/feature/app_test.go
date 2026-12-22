package feature_test

import (
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/tests"
)

func TestVisitorsGetTheirLanguage(t *testing.T) {
	client := tests.New(t)

	// Lithuanian unless the browser prefers English.
	client.Get("/").AssertRedirect("/lt")
	client.NewBrowser().WithHeader("Accept-Language", "en-GB,en;q=0.9").Get("/").AssertRedirect("/en")
	// Paths without a language keep their path and query.
	client.NewBrowser().Get("/buddies?tab=x").AssertRedirect("/lt/buddies?tab=x")
}

func TestTheLastLanguageVisitedIsRemembered(t *testing.T) {
	client := tests.New(t)

	client.Get("/en").AssertOK().AssertInertia("Landing").AssertProp("locale", "en")

	client.Get("/").AssertRedirect("/en")
}

func TestUnknownPagesInALanguageAreNotFound(t *testing.T) {
	client := tests.New(t)

	client.Get("/lt/nothing-here").AssertNotFound().AssertInertia("Error").AssertProp("locale", "lt")
}

func TestTheLandingPageDescribesItselfForLinkPreviews(t *testing.T) {
	client := tests.New(t)

	// Absolute on the host the page was requested from.
	client.Get("/en").
		AssertOK().
		AssertTitle("Gym Tracker: train together, track together").
		AssertMeta("og:image", "http://example.com/og-image-en.png")
}

func TestBrowsersKeepBuiltAssetsButNotPages(t *testing.T) {
	client := tests.New(t)
	const directory = "../../public/build/assets"
	if err := os.MkdirAll(directory, 0o755); err != nil {
		t.Fatal(err)
	}
	const name = "cache-headers-test-Ab12Cd34.js"
	file := filepath.Join(directory, name)
	if err := os.WriteFile(file, []byte("export {}"), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Remove(file) })

	client.Get("/build/assets/"+name).
		AssertOK().
		AssertHeader("Cache-Control", "public, max-age=31536000, immutable")
	// A file of an older version: gone, and not remembered as such.
	client.Get("/build/assets/gone-Ab12Cd34.js").AssertNotFound().AssertHeaderMissing("Cache-Control")
	client.Get("/en").AssertOK().AssertHeaderMissing("Cache-Control")
}

func TestUsersSaveTheirPreferences(t *testing.T) {
	client := tests.New(t)
	user := createUser(client, "Rūta")
	asUser := client.ActingAs(&user)

	asUser.PatchJSON("/actions/preferences", map[string]any{"locale": "en", "theme": "dark"}).
		AssertExactJSON(map[string]any{"ok": true, "data": nil})
	client.AssertDatabaseHas("users", db.Values{"id": user.ID, "locale": "en", "theme": "dark"})

	for _, body := range []map[string]any{{"theme": "pink"}, {"locale": "de"}, {}} {
		asUser.PatchJSON("/actions/preferences", body).AssertJSONPath("error", "VALIDATION")
	}
}

func TestUsersHearOnlyTheirOwnChannel(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"BROADCAST_CONNECTION": "reverb",
		"REVERB_APP_KEY":       "test-key",
		"REVERB_APP_SECRET":    "test-secret",
		"REVERB_APP_ID":        "test-app",
	}))
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	authorize := func(userID int64) url.Values {
		return url.Values{"socket_id": {"1234.5678"}, "channel_name": {fmt.Sprintf("private-users.%d", userID)}}
	}

	client.ActingAs(&ruta).Post("/broadcasting/auth", authorize(ruta.ID)).AssertOK()
	client.ActingAs(&ruta).Post("/broadcasting/auth", authorize(jonas.ID)).AssertForbidden()
}

func TestTheHealthCheckReportsTheVersion(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_VERSION": "abc1234"}))

	client.GetJSON("/api/health").
		AssertOK().
		AssertExactJSON(map[string]any{"status": "ok", "version": "abc1234"}).
		AssertHeader("Cache-Control", "no-store")
}

func TestDeveloperPagesAreHiddenInProduction(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"ENABLE_DEV_PAGES": "false", "ENABLE_TEST_ERROR_PAGE": "false"}))

	client.Get("/dev/tokens").AssertNotFound()
	client.Get("/dev/sign-in").AssertNotFound()
	client.Get("/debug/error").AssertNotFound()
}

func TestDeveloperPagesRenderWhenEnabled(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"ENABLE_DEV_PAGES": "true"}))

	client.Get("/dev/tokens").AssertOK().AssertInertia("Dev/Tokens")
	client.Get("/dev/og-image/lt").AssertOK().AssertInertia("Dev/OpenGraph").AssertProp("locale", "lt")
	client.Get("/dev/og-image/de").AssertNotFound()
}

func TestLocalSignInCreatesANamedUserForBrowserScripts(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_ENV": "local"}))

	client.Get("/dev/sign-in?email=nobody@example.com").AssertNotFound()
	client.Get("/dev/sign-in?email=e2e-a@example.com&name=Jonas+E2E").AssertRedirect("/lt/dashboard")
	client.AssertDatabaseHas("users", db.Values{"email": "e2e-a@example.com", "name": "Jonas E2E"})

	client.Get("/dev/sign-in?email=e2e-b@example.com&name=Ruta+E2E").AssertRedirect("/lt/dashboard")

	// Once there, the name changes nothing.
	client.Get("/dev/sign-in?email=e2e-a@example.com&name=Someone").AssertRedirect("/lt/dashboard")
	client.AssertDatabaseCount("users", 2)
}
