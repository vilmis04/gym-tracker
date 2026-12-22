package feature_test

import (
	"slices"
	"strconv"
	"testing"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/database/seeders"
	"app/models"
	"app/tests"
)

// The demo seed (E09-T01). What it logs is checked against the shared
// fixture in exercise_progress_test.go.

func TestTheDemoSeedCanRunAgain(t *testing.T) {
	client := tests.New(t).Seed("demo")
	type demoCounts struct{ Users, Buddies, Sessions, Participants, Sets, Notes int64 }
	count := func() demoCounts {
		return demoCounts{
			Users:        countRows(t, client, "select count(*) from users"),
			Buddies:      countRows(t, client, "select count(*) from buddy_connections"),
			Sessions:     countRows(t, client, "select count(*) from gym_sessions"),
			Participants: countRows(t, client, "select count(*) from session_participants"),
			Sets:         countRows(t, client, "select count(*) from session_sets"),
			Notes:        countRows(t, client, "select count(*) from session_exercise_notes"),
		}
	}
	first := count()
	if first.Users != 3 || first.Buddies != 3 || first.Sessions < 100 || first.Sets < 1500 {
		t.Fatalf("the demo seed is smaller than planned: %+v", first)
	}
	// What someone logged since stays.
	demoUserID, err := db.SelectOne[int64](client.Context(), "select id from users where email = 'demo@example.com'")
	if err != nil {
		t.Fatal(err)
	}
	createSession(t, client, models.User{ID: demoUserID}, models.SessionActive)

	client.Travel(21 * 24 * time.Hour)
	client.Seed("demo")
	second := count()
	first.Sessions++
	first.Participants++
	if second != first {
		t.Errorf("seeding again has %+v, want %+v", second, first)
	}
	// Dated anew: the last training is last week's.
	daysAgo, err := db.SelectOne[float64](client.Context(), `
		select extract(epoch from ?::timestamp - max(started_at)) / 86400 from gym_sessions where status = 'completed'`,
		time.Now().UTC().Add(21*24*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if daysAgo < 0 || daysAgo > 14 {
		t.Errorf("the last demo session was %s days ago, want within the last two weeks", strconv.FormatFloat(daysAgo, 'f', 1, 64))
	}
}

func TestTheDemoSeedRefusesToRunInProduction(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_ENV": "production"}))
	index := slices.IndexFunc(seeders.All, func(seeder laravel.Seeder) bool { return seeder.Name == "demo" })
	if err := seeders.All[index].Run(client.Context()); err == nil {
		t.Error("the demo seed ran in production")
	}
	if users := countRows(t, client, "select count(*) from users"); users != 0 {
		t.Errorf("it left %d users", users)
	}
}
