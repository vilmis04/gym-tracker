package feature_test

import (
	"strconv"
	"testing"
	"time"

	"go.laravel.com/auth/social"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/models"
	"app/tests"
)

// The rate limits of routes/throttles.go (E10-T04).

func assertTooManyRequests(response *webtest.Response) {
	response.
		AssertTooManyRequests().
		AssertExactJSON(map[string]any{"ok": false, "error": "TOO_MANY_REQUESTS"}).
		AssertHeaderPresent("Retry-After")
}

func TestScriptedUseIsRateLimited(t *testing.T) {
	limits := []struct {
		name      string
		perMinute int
		send      func(client *laraveltest.Client, attempt int) *webtest.Response
	}{
		{"searching people", 60, func(client *laraveltest.Client, _ int) *webtest.Response {
			return client.GetJSON("/actions/buddies/search?q=jonas")
		}},
		{"asking people to be buddies", 10, func(client *laraveltest.Client, _ int) *webtest.Response {
			return client.PostJSON("/actions/buddies/requests/999999", nil)
		}},
		// Exercises and machines share a limit.
		{"adding to the catalog", 20, func(client *laraveltest.Client, attempt int) *webtest.Response {
			if attempt%2 == 0 {
				return client.PostJSON("/actions/machines", map[string]any{"name": "Machine " + strconv.Itoa(attempt), "locale": "en"})
			}

			return client.PostJSON("/actions/exercises", map[string]any{"name": "Exercise " + strconv.Itoa(attempt)})
		}},
		{"creating sessions", 30, func(client *laraveltest.Client, _ int) *webtest.Response {
			return client.PostJSON("/actions/sessions", map[string]any{})
		}},
		{"exporting the account", 5, func(client *laraveltest.Client, _ int) *webtest.Response {
			return client.GetJSON("/actions/account/export")
		}},
		{"deleting the account", 5, func(client *laraveltest.Client, _ int) *webtest.Response {
			return client.PostJSON("/actions/account/delete", map[string]any{"confirmation": "no"})
		}},
	}

	for _, limit := range limits {
		t.Run(limit.name, func(t *testing.T) {
			client := tests.New(t).FreezeSecond()
			ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

			for attempt := range limit.perMinute {
				if response := limit.send(client.ActingAs(&ruta), attempt); response.Status == 429 {
					t.Fatalf("attempt %d of %d was refused", attempt+1, limit.perMinute)
				}
			}
			assertTooManyRequests(limit.send(client.ActingAs(&ruta), limit.perMinute))

			// Everyone has their own limit, and it lifts by itself.
			if response := limit.send(client.ActingAs(&jonas), 0); response.Status == 429 {
				t.Error("someone else was refused too")
			}
			client.Travel(time.Minute)
			if response := limit.send(client.ActingAs(&ruta), limit.perMinute+1); response.Status == 429 {
				t.Error("still refused a minute later")
			}
		})
	}
}

func TestARefusedRequestDoesNothing(t *testing.T) {
	client := tests.New(t).FreezeSecond()
	ruta := createUser(client, "Rūta")
	for range 10 {
		client.ActingAs(&ruta).PostJSON("/actions/buddies/requests/999999", nil).AssertNotFound()
	}

	assertTooManyRequests(client.ActingAs(&ruta).PostJSON(requestPath(createUser(client, "Jonas")), nil))

	client.AssertDatabaseEmpty("buddy_connections")
}

func TestPatientScriptsMeetTheDailyLimit(t *testing.T) {
	client := tests.New(t).FreezeSecond()
	ruta := createUser(client, "Rūta")
	send := func(user models.User) *webtest.Response {
		return client.ActingAs(&user).PostJSON("/actions/buddies/requests/999999", nil)
	}

	for range 5 {
		for range 10 {
			send(ruta).AssertNotFound()
		}
		client.Travel(time.Minute)
	}

	assertTooManyRequests(send(ruta))
}

func TestSignInIsLimitedPerAddress(t *testing.T) {
	client := tests.New(t).FreezeSecond()
	google := client.FakeSocial(social.Google, googleProfile("ruta@example.com"))

	for range 60 {
		google.WithoutRedirects().Get("/auth/google/redirect").AssertRedirectContains("social.fake")
	}
	// A page, not JSON: the visitor followed a link.
	google.Get("/auth/google/redirect").AssertTooManyRequests().AssertInertia("Error").AssertProp("error.status", 429)

	client.NewBrowser().WithIP("203.0.113.7").FakeSocial(social.Google, googleProfile("jonas@example.com")).
		WithoutRedirects().Get("/auth/google/redirect").AssertRedirectContains("social.fake")
}
