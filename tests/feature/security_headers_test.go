package feature_test

import (
	"regexp"
	"strings"
	"testing"

	"go.laravel.com/laraveltest"

	"app/tests"
)

// The headers securityheaders.com grades (E10-T04): all six of them, with a
// policy that runs no inline script without the response's nonce.

// e.g. `'nonce-3MZQ2X7KJ4YH5TBN6VWC8RDFGA'`
var nonceRegex = regexp.MustCompile(`'nonce-([A-Z2-7]{26})'`)

// readPolicy splits a Content-Security-Policy into its directives' sources.
func readPolicy(policy string) map[string]string {
	directives := map[string]string{}
	for directive := range strings.SplitSeq(policy, "; ") {
		name, sources, _ := strings.Cut(directive, " ")
		directives[name] = sources
	}

	return directives
}

func TestEveryResponseHasTheSecurityHeaders(t *testing.T) {
	client := tests.New(t)

	for path, status := range map[string]int{
		"/en": 200, "/lt/nothing-here": 404, "/": 302, "/api/health": 200, "/favicon.ico": 200, "/actions/tags": 302,
	} {
		response := client.WithoutRedirects().Get("https://example.com" + path)
		if response.Status != status && (status != 302 || response.Status/100 != 3) {
			t.Errorf("%s answered %d, want %d", path, response.Status, status)
		}
		response.
			AssertHeader("Strict-Transport-Security", "max-age=31536000").
			AssertHeader("X-Frame-Options", "DENY").
			AssertHeader("X-Content-Type-Options", "nosniff").
			AssertHeader("Referrer-Policy", "strict-origin-when-cross-origin").
			AssertHeader("Cross-Origin-Opener-Policy", "same-origin").
			AssertHeaderContains("Permissions-Policy", "camera=()").
			AssertHeaderContains("Content-Security-Policy", "frame-ancestors 'none'")
	}

	// Browsers ignore HSTS over HTTP, and local development has no HTTPS.
	client.Get("/en").AssertHeaderMissing("Strict-Transport-Security")
}

func TestThePolicyRunsOnlyTheAppsOwnScripts(t *testing.T) {
	client := tests.New(t)

	response := client.Get("/en").AssertOK()
	policy := readPolicy(response.Header.Get("Content-Security-Policy"))
	nonce := nonceRegex.FindStringSubmatch(policy["script-src"])
	if nonce == nil || policy["script-src"] != "'self' "+nonce[0] {
		t.Fatalf("script-src is %q, want 'self' and a nonce", policy["script-src"])
	}
	for name, want := range map[string]string{
		"default-src": "'self'", "connect-src": "'self'", "object-src": "'none'", "base-uri": "'none'", "form-action": "'self'",
	} {
		if policy[name] != want {
			t.Errorf("%s is %q, want %q", name, policy[name], want)
		}
	}
	// The theme script of the page runs, and the next page has another nonce.
	response.AssertSeeHTML(`<script nonce="` + nonce[1] + `">`)
	if again := client.Get("/en").Header.Get("Content-Security-Policy"); strings.Contains(again, nonce[1]) {
		t.Error("two responses have the same nonce")
	}
}

func TestThePolicyAllowsTheConfiguredReverbAndSentry(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"BROADCAST_CONNECTION": "reverb",
		"REVERB_APP_ID":        "gym-tracker-test",
		"REVERB_APP_KEY":       "test-key",
		"REVERB_APP_SECRET":    "test-secret",
		"REVERB_HOST":          "reverb",
		"REVERB_CLIENT_HOST":   "ws.gym.example.com",
		"REVERB_CLIENT_PORT":   "443",
		"REVERB_CLIENT_SCHEME": "https",
		"SENTRY_DSN":           "https://public-key@o1.ingest.sentry.io/42",
	}))

	policy := readPolicy(client.Get("/en").Header.Get("Content-Security-Policy"))
	if want := "'self' wss://ws.gym.example.com:443 https://o1.ingest.sentry.io"; policy["connect-src"] != want {
		t.Errorf("connect-src is %q, want %q", policy["connect-src"], want)
	}
}
