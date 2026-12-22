package feature_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"

	"app/actions"
	"app/models"
	"app/tests"
)

// The success metrics (E10-T07), from training on known days: totals only.

func TestTheSuccessMetricsCountPeopleAndPrefilledSets(t *testing.T) {
	client := tests.New(t)
	// A Wednesday, so the weeks start on 14 and 7 December and 30 November.
	client.TravelTo(time.Date(2026, 12, 16, 12, 0, 0, 0, time.UTC))
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	squat := createExercise(t, client, jonas, "Belt squat", nil).ID
	press := createExercise(t, client, jonas, "Landmine press", nil).ID
	trainOn := func(day int, owner models.User, members []models.User, exerciseID [16]byte, log map[*models.User][]string) models.GymSession {
		t.Helper()

		startedAt := time.Date(2026, 12, day, 18, 0, 0, 0, time.UTC)
		session := pastSession(t, client, owner, members, exerciseID, startedAt, pastLog{sets: log})
		if _, err := db.Exec(client.Context(), "alter table session_sets disable trigger user"); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(client.Context(), "update session_sets set created_at = ? where session_id = ?", startedAt, session.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(client.Context(), "alter table session_sets enable trigger user"); err != nil {
			t.Fatal(err)
		}

		return session
	}

	// Two weeks ago: both together, the first time for both.
	trainOn(1, jonas, []models.User{ruta}, squat, map[*models.User][]string{&jonas: {"60×8", "60×8"}, &ruta: {"30×10"}})
	// Last week: Jonas saves his second set as it was pre-filled, Rūta none
	// of hers; Rūta was there without a set of the press.
	trainOn(8, jonas, []models.User{ruta}, squat, map[*models.User][]string{&jonas: {"62.5×8", "60×8"}, &ruta: {"32.5×10"}})
	trainOn(9, jonas, []models.User{ruta}, press, map[*models.User][]string{&jonas: {"40×8"}})
	// This week: Ona alone, and Jonas in a session that was cancelled.
	trainOn(15, ona, nil, squat, map[*models.User][]string{&ona: {"20×10"}})
	cancelled := createSession(t, client, jonas, models.SessionActive)
	logSet(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, squat), jonas, "62.5", 8)
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)

	output := client.Command("metrics:success --weeks=3").AssertSuccessful().Stdout
	want := []string{
		"2026-11-30 2 2",
		"2026-12-07 2 2",
		"2026-12-14 1 0",
		"Exercises logged: 6",
		"Pre-filled from a last attempt: 2 of 6, 33%",
		"Pre-filled and saved unchanged: 1 of 2, 50% (goal: over 60%)",
	}
	if got := readMetricLines(output); !slices.Equal(got, want) {
		t.Errorf("the metrics are\n%q\nwant\n%q", got, want)
	}
	// A deleted account takes its numbers along; its buddy still trained
	// with someone.
	deleteAccount(t, client, jonas)
	client.Command("metrics:success --weeks=3").AssertSuccessful().AssertOutputContains("Exercises logged: 3")
	metrics, err := actions.ViewSuccessMetrics(client.Context(), 3)
	if err != nil {
		t.Fatal(err)
	}
	if week := metrics.Weeks[0]; week.LoggerCount != 1 || week.SharedLoggerCount != 1 {
		t.Errorf("without Jonas the first week is %+v", week)
	}

	for _, secret := range []string{"Jonas", "Rūta", "Ona", ruta.Email, "Belt squat", squat.String()} {
		if strings.Contains(output, secret) {
			t.Errorf("the metrics mention %q", secret)
		}
	}
}

func TestTheSuccessMetricsOfAnEmptyAppAreZero(t *testing.T) {
	client := tests.New(t)

	client.Command("metrics:success").AssertSuccessful().
		AssertOutputContains("Exercises logged: 0").
		AssertOutputContains("Pre-filled and saved unchanged: none")
	client.Command("metrics:success --weeks=0").AssertFailed().AssertErrorOutputContains("--weeks takes 1 to 104")
}

var tableBorders = strings.NewReplacer("│", " ", "┆", " ", "|", " ")

// readMetricLines are the output's rows and lines with single spaces, without
// the table's header and borders.
func readMetricLines(output string) []string {
	var lines []string
	for line := range strings.Lines(output) {
		line = strings.Join(strings.Fields(tableBorders.Replace(line)), " ")
		if strings.HasPrefix(line, "2026-") || strings.Contains(line, ": ") {
			lines = append(lines, line)
		}
	}

	return lines
}
