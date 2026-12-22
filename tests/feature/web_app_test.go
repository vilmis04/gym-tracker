package feature_test

import (
	"strings"
	"testing"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/models"
	"app/tests"
)

// The installable app (E10-T06): the files a browser installs it from, and
// the hint on Home that suggests it once.

func TestAPageNamesTheManifestOfItsLanguage(t *testing.T) {
	client := tests.New(t)

	for _, locale := range []string{"lt", "en"} {
		client.Get("/" + locale).AssertOK().
			AssertSeeHTML(`rel="manifest" href="/app-` + locale + `.webmanifest"`).
			AssertSeeHTML(`<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"`).
			AssertSeeHTML(`rel="apple-touch-startup-image"`)
		client.Get("/app-"+locale+".webmanifest").AssertOK().
			AssertHeader("Content-Type", "application/manifest+json").
			AssertHeader("Cache-Control", "no-cache").
			AssertSee(`"lang": "` + locale + `"`)
	}
	client.Get("/app-de.webmanifest").AssertNotFound()
}

func TestBrowsersAlwaysAskForTheCurrentServiceWorker(t *testing.T) {
	client := tests.New(t)

	worker := client.Get("/service-worker.js?version=1").AssertOK().AssertHeader("Cache-Control", "no-cache")
	if contentType := worker.Header.Get("Content-Type"); !strings.HasPrefix(contentType, "text/javascript") {
		t.Errorf("the worker is %q, which browsers refuse to run", contentType)
	}
}

func completeSessions(t *testing.T, client *laraveltest.Client, user models.User, count int) {
	t.Helper()

	for range count {
		changeStatus(t, client, user, createSession(t, client, user, models.SessionActive), models.SessionCompleted)
	}
}

func TestTheInstallHintIsDueFromTheSecondCompletedSession(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	makeBuddies(t, client, ruta, jonas)
	assertDue := func(want bool) {
		t.Helper()
		homePage(client, ruta).AssertProp("isInstallHintDue", want)
	}

	assertDue(false)
	completeSessions(t, client, ruta, 1)
	// None of these is a session she completed.
	createSession(t, client, ruta, models.SessionActive)
	changeStatus(t, client, ruta, createSession(t, client, ruta, models.SessionActive), models.SessionCancelled)
	invite(t, client, createSession(t, client, jonas, models.SessionActive), ruta)
	completeSessions(t, client, jonas, 2)
	assertDue(false)

	// A buddy's session she joined counts, whoever ended it.
	shared := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, shared, ruta)
	changeStatus(t, client, jonas, shared, models.SessionCompleted)
	assertDue(true)
	completeSessions(t, client, ruta, 1)
	assertDue(true)
}

func TestTheInstallHintIsClaimedOnce(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	completeSessions(t, client, ruta, 2)
	completeSessions(t, client, jonas, 2)

	claim := func() string {
		return client.ActingAs(&ruta).PostJSON("/actions/install-hint/claim", nil).AssertOK().Body
	}
	if first := claim(); !strings.Contains(first, `"isClaimed":true`) {
		t.Errorf("the first claim answered %s", first)
	}
	if second := claim(); !strings.Contains(second, `"isClaimed":false`) {
		t.Errorf("the second claim answered %s", second)
	}
	shown, err := db.SelectOne[models.User](client.Context(), "select * from users where id = ?", ruta.ID)
	if err != nil {
		t.Fatal(err)
	}
	homePage(client, shown).AssertProp("isInstallHintDue", false)
	homePage(client, jonas).AssertProp("isInstallHintDue", true)
}

func TestTheExportSaysWhenTheInstallHintWasShown(t *testing.T) {
	client := tests.New(t)
	client.FreezeSecond()
	ruta := createUser(client, "Rūta")
	client.ActingAs(&ruta).PostJSON("/actions/install-hint/claim", nil).AssertOK()
	shown, err := db.SelectOne[models.User](client.Context(), "select * from users where id = ?", ruta.ID)
	if err != nil {
		t.Fatal(err)
	}

	export := client.ActingAs(&shown).Get("/actions/account/export").AssertOK().Body
	if want := `"installHintShownAt": "` + date.Now(client.Context()).UTC().Format(time.RFC3339) + `"`; !strings.Contains(export, want) {
		t.Errorf("the export doesn't hold %s", want)
	}
}
