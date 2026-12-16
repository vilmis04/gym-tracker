package factories

import (
	"go.laravel.com/auth/social"
	"go.laravel.com/factory"

	"app/models"
)

// User makes a user who signed up with Google.
var User = factory.New(func(fake *factory.Faker) models.User {
	provider := social.Google

	return models.User{
		Name:            fake.Name(),
		Email:           fake.Unique().Email(),
		EmailVerifiedAt: new(fake.Now()),
		Provider:        &provider,
		ProviderID:      new(fake.UUID()),
		InviteCode:      models.NewInviteCode(),
	}
})

// Named gives the user a display name.
func Named(name string) func(*factory.Faker, *models.User) {
	return func(_ *factory.Faker, user *models.User) {
		user.Name = name
	}
}

// WithEmail gives the user an email address.
func WithEmail(email string) func(*factory.Faker, *models.User) {
	return func(_ *factory.Faker, user *models.User) {
		user.Email = email
	}
}
