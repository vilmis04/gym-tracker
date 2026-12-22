package feature_test

import (
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/pagination"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The demo data ten times over (E10-T03): every query a page or an endpoint
// reads with stays under the epic's 150 ms, and seeding again changes nothing.

func TestReadsAreFastWithTenTimesTheDemoData(t *testing.T) {
	client := tests.New(t).Seed("demo-load")
	ctx := client.Context()
	countSets := func() int64 { return countRows(t, client, "select count(*) from session_sets") }
	setCount := countSets()
	if lifters := countRows(t, client, "select count(*) from users"); lifters != 30 || setCount < 150_000 {
		t.Fatalf("the load has %d lifters and %d sets, want 30 and over 150 000", lifters, setCount)
	}
	lifter, err := db.SelectOne[models.User](ctx, "select * from users where email = 'demo@example.com'")
	if err != nil {
		t.Fatal(err)
	}
	page, err := actions.ListSessionHistory(ctx, lifter.ID, pagination.Page{Size: actions.SessionHistoryPageSize})
	if err != nil {
		t.Fatal(err)
	}
	history := page.Items()
	exercises, err := actions.ListLoggedExercises(ctx, lifter.ID, "lt")
	if err != nil {
		t.Fatal(err)
	}
	session := createSession(t, client, lifter, models.SessionActive)
	for _, exercise := range exercises[:min(6, len(exercises))] {
		if _, err := actions.AddSessionExercise(ctx, lifter.ID, session.ID, exercise.ID); err != nil {
			t.Fatal(err)
		}
	}
	firstPage := pagination.Page{Size: actions.SessionHistoryPageSize}
	exerciseID := func(round int) uuid.UUID { return exercises[round%len(exercises)].ID }
	sessionID := func(round int) uuid.UUID { return history[round%len(history)].ID }

	for _, read := range []struct {
		what string
		run  func(round int) error
	}{
		{"Home's sessions", func(int) error { _, err := actions.FindHomeSessions(ctx, lifter.ID); return err }},
		{"onboarding", func(int) error { _, err := actions.FindOnboardingProgress(ctx, lifter.ID); return err }},
		{"the upcoming tab", func(int) error { _, err := actions.ListUpcomingSessions(ctx, lifter.ID); return err }},
		{"the invitations tab", func(int) error { _, err := actions.ListSessionInvitations(ctx, lifter.ID); return err }},
		{"the agenda", func(int) error {
			now := time.Now()
			_, err := actions.ListAgenda(ctx, lifter.ID, now, now.AddDate(0, 0, 7))

			return err
		}},
		{"the history tab", func(int) error { _, err := actions.ListSessionHistory(ctx, lifter.ID, firstPage); return err }},
		{"training sessions by tag", func(int) error {
			_, err := actions.ListTrainingSessions(ctx, lifter.ID, []string{"legs", "back"}, firstPage)

			return err
		}},
		{"the training overview", func(int) error {
			_, err := actions.ViewTrainingOverview(ctx, lifter.ID, time.UTC, nil)

			return err
		}},
		{"the training overview by tag", func(int) error {
			_, err := actions.ViewTrainingOverview(ctx, lifter.ID, time.UTC, []string{"legs", "back"})

			return err
		}},
		{"exercise overviews", func(int) error { _, err := actions.ListExerciseOverviews(ctx, lifter.ID, "lt"); return err }},
		{"logged exercises", func(int) error { _, err := actions.ListLoggedExercises(ctx, lifter.ID, "lt"); return err }},
		{"exercise progress", func(round int) error {
			_, err := actions.ViewExerciseProgress(ctx, lifter.ID, lifter.ID, exerciseID(round), actions.ProgressPeriod{})

			return err
		}},
		{"a session", func(round int) error { _, err := actions.FindSession(ctx, lifter.ID, sessionID(round)); return err }},
		{"a session's log", func(round int) error {
			_, err := actions.ViewSessionLog(ctx, lifter.ID, sessionID(round), "lt")

			return err
		}},
		{"a session's summary", func(round int) error {
			_, err := actions.ViewSessionSummary(ctx, lifter.ID, lifter.ID, sessionID(round), "lt")

			return err
		}},
		{"last attempts", func(int) error {
			_, err := actions.ViewSessionLastAttempts(ctx, lifter.ID, session.ID, actions.LastAttemptsFilter{})

			return err
		}},
		{"the exercise search", func(int) error { _, err := actions.SearchExercises(ctx, lifter.ID, "lt", "spaud", 20); return err }},
		{"exercise suggestions", func(int) error { _, err := actions.SuggestExercises(ctx, lifter.ID, "lt", 10); return err }},
		{"recent locations", func(int) error { _, err := actions.ListRecentLocations(ctx, lifter.ID, 5); return err }},
		{"buddies", func(int) error { _, err := actions.LoadBuddiesOverview(ctx, lifter.ID); return err }},
	} {
		assertFast(t, read.what, func(round int) {
			if err := read.run(round); err != nil {
				t.Fatalf("%s: %v", read.what, err)
			}
		})
	}

	client.Seed("demo-load")
	if again := countSets(); again != setCount {
		t.Errorf("seeding again made %d sets of %d", again, setCount)
	}
}
