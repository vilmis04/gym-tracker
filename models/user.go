package models

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"strconv"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/auth/social"
)

type User struct {
	ID                   int64            `json:"id"`
	Name                 string           `json:"name"`
	Email                string           `json:"email"`
	EmailVerifiedAt      *time.Time       `json:"-"`
	Password             *string          `json:"-"`
	RememberToken        *string          `json:"-"`
	Provider             *social.Provider `json:"-"`
	ProviderID           *string          `json:"-"`
	AvatarURL            *string          `json:"avatarUrl" db:"avatar_url"`
	Locale               string           `json:"locale" db:",default"`
	Theme                string           `json:"theme" db:",default"`
	InviteCode           string           `json:"-"`
	PreferencesUpdatedAt *time.Time       `json:"-"`
	InstallHintShownAt   *time.Time       `json:"-"`
	CreatedAt            time.Time        `json:"-"`
	UpdatedAt            time.Time        `json:"-"`
}

var _ auth.Authenticatable = User{}

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	if u.Password == nil {
		return ""
	}

	return *u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}

func (u User) HasSavedPreferences() bool {
	return u.PreferencesUpdatedAt != nil
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}

// NewInviteCode returns 96 random bits as 16 base64url characters, the code
// of a buddy invite link (/{locale}/buddies/add/{code}). Guessing one is
// hopeless, so the lookup needs no rate limit...
func NewInviteCode() string {
	bytes := make([]byte, 12)
	_, _ = rand.Read(bytes)

	return base64.RawURLEncoding.EncodeToString(bytes)
}
