package feature_test

import (
	"testing"

	"go.laravel.com/laraveltest"

	"app/tests"
)

func TestThePrivacyPolicyIsPublicInBothLanguages(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	client.Get("/lt/privacy").AssertOK().AssertInertia("Privacy").AssertSee("Privatumo politika")
	client.Get("/en/privacy").AssertOK().AssertInertia("Privacy").AssertSee("Privacy policy").
		AssertProp("contact", map[string]any{"controllerName": "", "contactEmail": "", "hosting": ""}).
		AssertProp("hasErrorTracking", false)
	client.ActingAs(&ruta).Get("/en/privacy").AssertOK().AssertInertia("Privacy")
}

func TestThePrivacyPolicySaysWhoRunsTheApp(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"PRIVACY_CONTROLLER_NAME": "Example Gym",
		"PRIVACY_CONTACT_EMAIL":   "privacy@example.com",
		"PRIVACY_HOSTING":         "Example Hosting, Finland",
		"SENTRY_DSN":              "https://key@sentry.example.com/1",
	}))

	client.Get("/en/privacy").
		AssertProp("contact", map[string]any{
			"controllerName": "Example Gym", "contactEmail": "privacy@example.com", "hosting": "Example Hosting, Finland",
		}).
		AssertProp("hasErrorTracking", true)
}
