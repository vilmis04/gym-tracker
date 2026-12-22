// Package sociallogin signs users in with Google: the redirect to Google's
// consent screen and the callback that finds or creates the user.
package sociallogin

import (
	"errors"
	"net/url"
	"strings"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/auth/social"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/support/localization"
)

// SignedInFlash tells the first page after signing in which saved
// preferences to bring to this device: the saved theme, and the saved
// language when it differs from the page's. Without saved preferences (a
// new user) the server saved this device's language, and the page saves
// this device's theme.
type SignedInFlash struct {
	SavedLocale *string `json:"savedLocale"`
	SavedTheme  *string `json:"savedTheme"`
}

const (
	maxNameLength = 255
	// FlashKey is the flash field of the first page after signing in.
	FlashKey = "signedIn"
	// FailedFlashKey marks a sign-in that did not complete.
	FailedFlashKey = "signInFailed"
)

// errEmailTaken is a Google account whose email belongs to a user with
// another Google account.
var errEmailTaken = errors.New("the email belongs to another Google account")

func Redirect(r *web.Request) *web.Response {
	return social.Redirect(r, social.Google)
}

func Callback(r *web.Request) *web.Response {
	profile, err := social.User(r, social.Google)
	if errors.Is(err, social.ErrDenied) || errors.Is(err, social.ErrInvalidState) {
		return signInFailed(r)
	}
	if err != nil {
		return web.Fail(err)
	}

	email := canonicalEmail(profile.VerifiedEmail())
	if email == "" {
		return signInFailed(r)
	}

	user, isNew, err := findOrCreateUser(r, profile, email)
	if errors.Is(err, errEmailTaken) {
		return signInFailed(r)
	}
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Login(r, &user, true); err != nil {
		return web.Fail(err)
	}

	flash := SignedInFlash{}
	switch {
	case isNew:
		// Created with this device's language; the page saves its theme.
	case user.HasSavedPreferences():
		flash.SavedLocale, flash.SavedTheme = &user.Locale, &user.Theme
	default:
		if err := model.Update(r, &user, db.Values{"locale": localization.Preferred(r), "preferences_updated_at": time.Now().UTC()}); err != nil {
			return web.Fail(err)
		}
	}
	inertia.Flash(r, FlashKey, flash)

	return auth.RedirectIntended("/" + localization.Preferred(r) + "/dashboard")
}

// findOrCreateUser returns the user Google's account belongs to: by the
// Google account ID, else by the verified email of a user who has no Google
// ID yet, else a new user. An address can pass to another person (a company
// reuses it), so an email never moves a user from one Google account to
// another: that is errEmailTaken. The name, email and picture follow the
// Google account on every sign-in.
func findOrCreateUser(r *web.Request, profile *social.Profile, email string) (models.User, bool, error) {
	values := db.Values{
		"name":              displayName(profile, email),
		"email":             email,
		"email_verified_at": time.Now().UTC(),
		"provider":          string(social.Google),
		"provider_id":       profile.ID,
		"avatar_url":        avatarURL(profile.Avatar),
	}

	user, err := model.Query[models.User]().
		WhereEq("provider", string(social.Google)).
		WhereEq("provider_id", profile.ID).
		First(r)
	if db.IsNotFound(err) {
		user, err = model.Query[models.User]().WhereEq("email", email).First(r)
		if err == nil && user.ProviderID != nil {
			return models.User{}, false, errEmailTaken
		}
	}
	if err == nil {
		err = model.Update(r, &user, values)
		if db.IsUniqueViolation(err) {
			return models.User{}, false, errEmailTaken
		}

		return user, false, err
	}
	if !db.IsNotFound(err) {
		return models.User{}, false, err
	}

	name, _ := values["name"].(string)
	verifiedAt := time.Now().UTC()
	provider := social.Google
	created := models.User{
		Name:            name,
		Email:           email,
		EmailVerifiedAt: &verifiedAt,
		Provider:        &provider,
		ProviderID:      &profile.ID,
		AvatarURL:       avatarURL(profile.Avatar),
		Locale:          localization.Preferred(r),
		Theme:           "system",
		InviteCode:      models.NewInviteCode(),
		// The language this device uses now is the user's first saved choice.
		PreferencesUpdatedAt: &verifiedAt,
	}

	return created, true, model.Create(r, &created)
}

func signInFailed(r *web.Request) *web.Response {
	inertia.Flash(r, FailedFlashKey, true)

	return web.Redirect("/" + localization.Preferred(r) + "/sign-in")
}

func canonicalEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

// displayName is the Google name, else the email's local part, so a name is
// never blank (users_name_not_blank).
func displayName(profile *social.Profile, email string) string {
	name := strings.TrimSpace(profile.Name)
	if name == "" {
		name, _, _ = strings.Cut(email, "@")
	}
	if runes := []rune(name); len(runes) > maxNameLength {
		name = string(runes[:maxNameLength])
	}

	return name
}

// avatarURL keeps only an https picture (users_avatar_url_https).
func avatarURL(raw string) *string {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return nil
	}

	return &raw
}
