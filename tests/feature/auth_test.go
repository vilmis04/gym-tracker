package feature_test

import (
	"testing"

	"go.laravel.com/auth/social"
	"go.laravel.com/db"

	"app/database/factories"
	"app/models"
	"app/tests"
)

func googleProfile(email string) *social.Profile {
	return &social.Profile{
		ID:            "google-123",
		Name:          "Rūta Žemaitė",
		Email:         email,
		EmailVerified: true,
		Avatar:        "https://lh3.googleusercontent.com/a/photo",
	}
}

func TestSignInRedirectsToGoogle(t *testing.T) {
	client := tests.New(t)

	client.FakeSocial(social.Google, googleProfile("ruta@example.com")).
		Get("/auth/google/redirect").
		AssertRedirect("https://social.fake/google/authorize")
}

func TestANewUserSignsUpInTheLanguageTheyChose(t *testing.T) {
	client := tests.New(t)
	google := client.FakeSocial(social.Google, googleProfile("Ruta@Example.com"))

	client.Get("/en").AssertOK()
	google.Get("/auth/google/callback").
		AssertRedirect("/en/dashboard").
		AssertFlash("signedIn", map[string]any{"savedLocale": nil, "savedTheme": nil})

	client.AssertDatabaseHas("users", db.Values{
		"email":       "ruta@example.com",
		"name":        "Rūta Žemaitė",
		"provider_id": "google-123",
		"avatar_url":  "https://lh3.googleusercontent.com/a/photo",
		"locale":      "en",
	})
	client.Get("/en/dashboard").
		AssertOK().
		AssertInertia("Home").
		AssertProp("auth.user.email", "ruta@example.com")
}

func TestAReturningUserGetsTheirSavedPreferences(t *testing.T) {
	client := tests.New(t)
	client.Create(factories.User, func(u *models.User) {
		u.Email = "ruta@example.com"
		u.ProviderID = new("google-123")
		u.Locale = "en"
		u.Theme = "dark"
		u.PreferencesUpdatedAt = new(client.Now())
	})

	client.FakeSocial(social.Google, googleProfile("ruta@example.com")).
		Get("/auth/google/callback").
		AssertRedirect("/lt/dashboard").
		AssertFlash("signedIn", map[string]any{"savedLocale": "en", "savedTheme": "dark"})
	client.AssertDatabaseCount("users", 1)
}

func TestAnAccountIsLinkedByItsVerifiedEmail(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User, func(u *models.User) {
		u.Email = "ruta@example.com"
		u.ProviderID = new("old-id")
	})

	client.FakeSocial(social.Google, googleProfile("ruta@example.com")).
		Get("/auth/google/callback").
		AssertRedirect("/lt/dashboard")

	client.AssertDatabaseCount("users", 1)
	client.AssertDatabaseHas("users", db.Values{"id": user.ID, "provider_id": "google-123"})
}

func TestAnUnverifiedEmailCannotSignIn(t *testing.T) {
	client := tests.New(t)
	profile := googleProfile("ruta@example.com")
	profile.EmailVerified = false

	client.FakeSocial(social.Google, profile).
		Get("/auth/google/callback").
		AssertRedirect("/lt/sign-in").
		AssertFlash("signInFailed", true)

	client.AssertDatabaseEmpty("users")
}

func TestCancellingAtGoogleReturnsToSignIn(t *testing.T) {
	client := tests.New(t)

	client.FakeSocialDenied(social.Google).
		Get("/auth/google/callback").
		AssertRedirect("/lt/sign-in").
		AssertInertia("SignIn").
		AssertFlash("signInFailed", true)
}

func TestGuestsAreSentToSignInInThePagesLanguage(t *testing.T) {
	client := tests.New(t)

	client.Get("/en/buddies").AssertRedirect("/sign-in").AssertInertia("SignIn").AssertProp("locale", "en")
	client.NewBrowser().Get("/lt/buddies").AssertInertia("SignIn").AssertProp("locale", "lt")
}

func TestSignedInUsersSkipTheLandingPage(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.ActingAs(&user).Get("/en").AssertRedirect("/dashboard")
}

func TestSigningOutEndsTheSession(t *testing.T) {
	client := tests.New(t)
	client.FakeSocial(social.Google, googleProfile("ruta@example.com")).Get("/auth/google/callback")
	client.Get("/lt/dashboard").AssertOK()

	client.Post("/sign-out", nil).AssertRedirect("/lt").AssertGuest()
	client.Get("/lt/dashboard").AssertRedirect("/sign-in")
}
