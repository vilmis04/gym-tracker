package seeders

import (
	"context"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
)

var All = []laravel.Seeder{
	{Name: "catalog", Run: catalog, WithoutEvents: true},
	{Name: "database", Run: database, WithoutEvents: true},
	{Name: "demo", Run: demo, WithoutEvents: true},
	{Name: "demo-load", Run: demoLoad, WithoutEvents: true},
}

// database makes a local user (test@example.com, signed in from /dev/sign-in
// in local development) with a buddy, a request to answer and one sent.
func database(ctx context.Context) error {
	user, err := factories.User.State(factories.Named("Test User"), factories.WithEmail("test@example.com")).Create(ctx)
	if err != nil {
		return err
	}

	others := map[string]models.User{}
	for _, name := range []string{"Jonas Jonaitis", "Ona Onaitė", "Petras Petraitis"} {
		other, err := factories.User.State(factories.Named(name)).Create(ctx)
		if err != nil {
			return err
		}
		others[name] = other
	}

	now := time.Now().UTC()
	connections := []models.BuddyConnection{
		{RequesterID: user.ID, AddresseeID: others["Jonas Jonaitis"].ID, Status: models.BuddyAccepted, RespondedAt: &now},
		{RequesterID: others["Ona Onaitė"].ID, AddresseeID: user.ID, Status: models.BuddyPending},
		{RequesterID: user.ID, AddresseeID: others["Petras Petraitis"].ID, Status: models.BuddyPending},
	}
	for i := range connections {
		if err := model.Create(ctx, &connections[i]); err != nil {
			return err
		}
	}

	return nil
}
