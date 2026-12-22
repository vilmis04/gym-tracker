package feature_test

import (
	"slices"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The page about one exercise (E09-T03): what it hands to the browser, which
// does the metric and range (resources/js/features/progress). The numbers
// themselves are tested in exercise_progress_test.go.

func exerciseProgressPage(client *laraveltest.Client, reader models.User, locale, exercise string) *webtest.Response {
	return client.ActingAs(&reader).Get("/" + locale + "/progress/exercise/" + exercise)
}

func TestTheExerciseProgressPageHasTheReadersWholeHistory(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	bench, err := db.SelectOne[uuid.UUID](client.Context(), `
		select exercises.id
		from exercises
		join machines on machines.id = exercises.machine_id
		where exercises.name = 'Bench press' and machines.name = 'Barbell'`)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)

	first := pastSession(t, client, jonas, nil, bench, now.AddDate(-2, 0, 0), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	// Shared with Rūta, whose sets are only on her own page (D10).
	pastSession(t, client, jonas, []models.User{ruta}, bench, now.AddDate(0, 0, -1), pastLog{
		sets: map[*models.User][]string{&jonas: {"65×8", "62.5×8"}, &ruta: {"40×8"}},
	})

	// The query is the browser's: unknown values open the page all the same.
	exerciseProgressPage(client, jonas, "en", bench.String()+"?metric=volume&range=bogus").
		AssertOK().
		AssertInertia("ExerciseProgress").
		AssertProp("exercise.displayName", "Bench press").
		AssertPropMissing("attempts.2").
		AssertProp("attempts.0.sessionId", first.ID.String()).
		AssertProp("attempts.0.canOpenSession", true).
		AssertProp("attempts.1.volumeKg", "1020.00").
		AssertProp("attempts.1.records.0", "weight")
	exerciseProgressPage(client, ruta, "lt", bench.String()).
		AssertOK().
		AssertProp("exercise.displayName", "Spaudimas gulint").
		AssertProp("loggedExercises.0.displayName", "Spaudimas gulint").
		AssertPropMissing("attempts.1").
		AssertProp("attempts.0.topSet.weightKg", "40.00")
}

func TestTheExerciseProgressPageOfAnExerciseNeverLogged(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	squat := createExercise(t, client, jonas, "Belt squat", nil)

	exerciseProgressPage(client, jonas, "en", squat.ID.String()).
		AssertOK().
		AssertInertia("ExerciseProgress").
		AssertProp("attempts", []any{}).
		AssertProp("loggedExercises", []any{})
	for _, unknown := range []string{uuid.New().String(), "belt-squat"} {
		exerciseProgressPage(client, jonas, "en", unknown).AssertNotFound()
	}
}

func TestOnlyTheReadersLoggedExercisesAreOffered(t *testing.T) {
	client := tests.New(t)
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	now := time.Now().UTC().Truncate(time.Second)
	log := func(name string, daysAgo int, sets map[*models.User][]string) models.GymSession {
		t.Helper()
		exercise := createExercise(t, client, jonas, name, nil)

		return pastSession(t, client, jonas, []models.User{ruta}, exercise.ID, now.AddDate(0, 0, -daysAgo), pastLog{sets: sets})
	}
	log("Belt squat", 9, map[*models.User][]string{&jonas: {"60×8"}})
	log("Sissy squat", 2, map[*models.User][]string{&jonas: {"0×8"}})
	log("Hack squat", 1, map[*models.User][]string{&ruta: {"40×8"}})
	createExercise(t, client, jonas, "Jefferson squat", nil)

	cancelled := createSession(t, client, jonas, models.SessionActive)
	mistake := createExercise(t, client, jonas, "Zercher squat", nil)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, mistake.ID), []string{"60×8"})
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)

	exercises, err := actions.ListLoggedExercises(client.Context(), jonas.ID, "en")
	if err != nil {
		t.Fatal(err)
	}
	names := []string{}
	for _, exercise := range exercises {
		names = append(names, exercise.DisplayName)
	}
	if want := []string{"Sissy squat", "Belt squat"}; !slices.Equal(names, want) {
		t.Errorf("logged exercises are %q, want %q", names, want)
	}
}
