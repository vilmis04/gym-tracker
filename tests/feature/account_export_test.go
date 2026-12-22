package feature_test

import (
	"encoding/json/v2"
	"strings"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestTheExportHoldsEverythingOfTheUserAndNothingOfOthers(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona := logging.jonas, logging.ruta, logging.ona
	ctx := client.Context()
	title := "Secret gym"
	if _, err := actions.UpdateSessionDetails(ctx, jonas.ID, logging.session.ID, actions.SessionFields{Title: &title, Location: &title}); err != nil {
		t.Fatal(err)
	}
	machine := createMachine(t, client, ruta, "Hack squat machine")
	hackSquat := createExercise(t, client, ruta, "Hack squat", &machine)
	noteOnly := addSessionExercise(t, client, ruta, logging.session, hackSquat.ID)
	logSet(t, client, ruta, logging.exercise, ruta, "62.5", 8)
	logSet(t, client, jonas, logging.exercise, ruta, "65", 6)
	logSet(t, client, jonas, logging.exercise, jonas, "123.25", 3)
	saveNote(t, client, ruta, noteOnly, ruta, "Pristabdyk apačioje")
	saveNote(t, client, jonas, noteOnly, jonas, "Jonas’s own note")
	// Left with sets in it: they stay hers, the title isn't any more.
	changeStatus(t, client, jonas, logging.session, models.SessionCompleted)
	changeParticipation(client, ruta, logging.session, "leave").AssertOK()
	// Hers without anything logged, and an invitation, which isn't hers yet.
	planned := createSession(t, client, ruta, models.SessionPlanned)
	makeBuddies(t, client, ruta, ona)
	invite(t, client, createSession(t, client, ona, models.SessionPlanned), ruta)

	response := client.ActingAs(&ruta).Get("/actions/account/export?locale=en").AssertOK().
		AssertHeader("Cache-Control", "no-store").
		AssertHeader("Content-Type", "application/json").
		AssertHeader("Content-Disposition", `attachment; filename="gym-tracker-export-`+date.Now(ctx).Format("2006-01-02")+`.json"`)
	var export actions.AccountExport
	if err := json.Unmarshal([]byte(response.Body), &export); err != nil {
		t.Fatalf("not valid JSON: %v", err)
	}

	if export.Profile.Name != "Rūta" || export.Profile.Email != ruta.Email || export.FormatVersion != 1 {
		t.Errorf("profile = %+v, version %d", export.Profile, export.FormatVersion)
	}
	if got := toJSON(t, export.Buddies); got != `[{"name":"Jonas"},{"name":"Ona"}]` {
		t.Errorf("buddies = %s", got)
	}
	if len(export.Exercises) != 1 || export.Exercises[0].Name != "Hack squat" || *export.Exercises[0].Machine != "Hack squat machine" ||
		len(export.Machines) != 1 || export.Machines[0].Name != "Hack squat machine" {
		t.Errorf("created %+v and %+v", export.Exercises, export.Machines)
	}
	if len(export.Sessions) != 2 {
		t.Fatalf("%d sessions, want the one she left and her planned one", len(export.Sessions))
	}
	left, own := export.Sessions[0], export.Sessions[1]
	if left.Status == models.SessionPlanned {
		left, own = own, left
	}
	if own.Role != models.RoleOwner || !own.ScheduledAt.Equal(planned.ScheduledAt) || len(own.Exercises) != 0 {
		t.Errorf("her planned session = %+v", own)
	}
	if left.Participation != models.InviteLeft || left.Title != nil || left.Location != nil || len(left.Exercises) != 2 {
		t.Fatalf("the session she left = %+v", left)
	}
	squat, press := left.Exercises[0], left.Exercises[1]
	if squat.Name != "Belt squat" || len(squat.Sets) != 2 || squat.Note != nil ||
		squat.Sets[0].WeightKg.String() != "62.50" || squat.Sets[0].Reps != 8 || squat.Sets[1].WeightKg.String() != "65.00" {
		t.Errorf("her sets = %+v", squat)
	}
	if press.Name != "Hack squat" || *press.Machine != "Hack squat machine" || len(press.Sets) != 0 || *press.Note != "Pristabdyk apačioje" {
		t.Errorf("her note = %+v", press)
	}
	for _, others := range []string{jonas.Email, ona.Email, "123.25", "own note", title, "Belt squat machine"} {
		if strings.Contains(response.Body, others) {
			t.Errorf("the export holds %q", others)
		}
	}
}

func TestTheExportNamesTheCatalogInTheReadersLanguage(t *testing.T) {
	client := tests.New(t).Seed("demo")
	lifter, err := db.SelectOne[models.User](client.Context(), "select * from users where email = 'demo@example.com'")
	if err != nil {
		t.Fatal(err)
	}

	export, err := actions.ExportAccount(client.Context(), lifter, "lt")
	if err != nil {
		t.Fatal(err)
	}

	setCount, noteCount := 0, 0
	names := map[string]bool{}
	for _, session := range export.Sessions {
		for _, exercise := range session.Exercises {
			names[exercise.Name] = true
			setCount += len(exercise.Sets)
			if exercise.Note != nil {
				noteCount++
			}
		}
	}
	if want := countRows(t, client, "select count(*) from session_sets where user_id = ?", lifter.ID); int64(setCount) != want {
		t.Errorf("%d sets, want all %d", setCount, want)
	}
	if want := countRows(t, client, "select count(*) from session_exercise_notes where user_id = ?", lifter.ID); int64(noteCount) != want {
		t.Errorf("%d notes, want all %d", noteCount, want)
	}
	if want := countRows(t, client, "select count(*) from session_participants where user_id = ? and invite_status = 'accepted'", lifter.ID); int64(len(export.Sessions)) != want {
		t.Errorf("%d sessions, want all %d", len(export.Sessions), want)
	}
	if !names["Pritūpimai su štanga"] {
		t.Errorf("exercises = %v, want their Lithuanian names", names)
	}
}
