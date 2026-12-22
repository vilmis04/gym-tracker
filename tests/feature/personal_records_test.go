package feature_test

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/actions"
	"app/models"
	"app/tests"
)

// Personal records (E08-T08): the bests before a session that the session
// page answers with each exercise (SessionLogEntry.PreviousBests), and the
// metric definitions of E09-T01 they are computed with.

// metricCases are the cases shared with resources/js/lib/metrics/metrics.test.ts.
type metricCases struct {
	EstimatedOneRepMax []struct {
		Set        string  `json:"set"`
		ExpectedKg *string `json:"expectedKg"`
	} `json:"estimatedOneRepMax"`
	PersonalRecords []struct {
		Name            string                `json:"name"`
		EarlierSessions [][]string            `json:"earlierSessions"`
		IgnoredSessions [][]string            `json:"ignoredSessions"`
		Sets            []string              `json:"sets"`
		PreviousBest    *expectedPersonalBest `json:"previousBest"`
	} `json:"personalRecords"`
}

type expectedPersonalBest struct {
	HeaviestWeightKg         string  `json:"heaviestWeightKg"`
	BestEstimatedOneRepMaxKg *string `json:"bestEstimatedOneRepMaxKg"`
	MostBodyweightReps       *int    `json:"mostBodyweightReps"`
}

func readMetricCases(t *testing.T) metricCases {
	t.Helper()

	file, err := os.ReadFile("../fixtures/metrics/personal-records.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases metricCases
	if err := json.Unmarshal(file, &cases); err != nil {
		t.Fatal(err)
	}

	return cases
}

// describePersonalBest writes a best as the fixture does, "never" for none.
func describePersonalBest(best *expectedPersonalBest) string {
	if best == nil {
		return "never"
	}
	described, _ := json.Marshal(best)

	return string(described)
}

// pageBests reads the session page's bests of its first exercise by user id,
// as describePersonalBest writes them.
func pageBests(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession) map[string]string {
	t.Helper()

	entries := sessionPage(client, reader, session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	bests := map[string]string{}
	for _, best := range entries[0].PreviousBests {
		described := expectedPersonalBest{
			HeaviestWeightKg:         best.HeaviestWeightKg.String(),
			BestEstimatedOneRepMaxKg: nil,
			MostBodyweightReps:       best.MostBodyweightReps,
		}
		if best.BestEstimatedOneRepMaxKg != nil {
			estimated := best.BestEstimatedOneRepMaxKg.String()
			described.BestEstimatedOneRepMaxKg = &estimated
		}
		bests[best.UserID] = describePersonalBest(&described)
	}

	return bests
}

func logWrittenSets(t *testing.T, client *laraveltest.Client, user models.User, sessionExercise models.SessionExercise, sets []string) {
	t.Helper()

	for _, written := range sets {
		weight, reps, _ := strings.Cut(written, "×")
		repCount, err := strconv.Atoi(reps)
		if err != nil {
			t.Fatal(err)
		}
		logSet(t, client, user, sessionExercise, user, weight, repCount)
	}
}

func TestTheEstimatedOneRepMaxMatchesTheSharedCases(t *testing.T) {
	client := tests.New(t)
	for _, example := range readMetricCases(t).EstimatedOneRepMax {
		weight, reps, _ := strings.Cut(example.Set, "×")
		estimated, err := db.Select[*string](client.Context(),
			"select estimated_one_rep_max(?::numeric, ?::integer)::text", weight, reps)
		if err != nil {
			t.Fatal(err)
		}
		if got, want := describeOptional(estimated[0]), describeOptional(example.ExpectedKg); got != want {
			t.Errorf("estimated one-rep max of %s is %s, want %s", example.Set, got, want)
		}
	}
}

func TestPreviousBestsMatchTheSharedCases(t *testing.T) {
	client := tests.New(t)
	now := time.Now().UTC().Truncate(time.Second)
	for index, example := range readMetricCases(t).PersonalRecords {
		t.Run(example.Name, func(t *testing.T) {
			lifter := createUser(client, "Lifter "+strconv.Itoa(index))
			exercise := createExercise(t, client, lifter, "Exercise "+strconv.Itoa(index), nil)

			// The session being logged started 30 days ago; the earlier
			// ones before it, oldest first.
			current := createSession(t, client, lifter, models.SessionActive)
			startSessionAt(t, client, current, now.Add(-30*24*time.Hour))
			for sessionIndex, sets := range example.EarlierSessions {
				startedAt := now.Add(time.Duration(sessionIndex-60) * 24 * time.Hour)
				pastSession(t, client, lifter, nil, exercise.ID, startedAt, pastLog{sets: map[*models.User][]string{&lifter: sets}})
			}
			// Never counted: the same sets in a cancelled earlier session
			// and in a later one.
			for _, sets := range example.IgnoredSessions {
				cancelled := createSession(t, client, lifter, models.SessionActive)
				logWrittenSets(t, client, lifter, addSessionExercise(t, client, lifter, cancelled, exercise.ID), sets)
				changeStatus(t, client, lifter, cancelled, models.SessionCancelled)
				startSessionAt(t, client, cancelled, now.Add(-40*24*time.Hour))
				pastSession(t, client, lifter, nil, exercise.ID, now.Add(-24*time.Hour), pastLog{sets: map[*models.User][]string{&lifter: sets}})
			}
			// … nor the session's own sets.
			logWrittenSets(t, client, lifter, addSessionExercise(t, client, lifter, current, exercise.ID), example.Sets)

			got, isKnown := pageBests(t, client, lifter, current)[formatUserID(lifter)]
			if !isKnown {
				got = "never"
			}
			if want := describePersonalBest(example.PreviousBest); got != want {
				t.Errorf("previous best is %s, want %s", got, want)
			}
		})
	}
}

func TestEveryParticipantsPreviousBestIsOnTheSessionPage(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	squat := logging.exercise.ExerciseID
	now := time.Now().UTC().Truncate(time.Second)
	startSessionAt(t, client, logging.session, now)

	// Rūta did it before in a session of her own Jonas wasn't in, and in one
	// on the same date as this one that sorts before it by id or after.
	pastSession(t, client, ruta, nil, squat, now.Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&ruta: {"60×8", "57.5×7"}},
	})
	sameDate := pastSession(t, client, ruta, nil, squat, now, pastLog{
		sets: map[*models.User][]string{&ruta: {"100×3"}},
	})
	// The invitee isn't logging: no best of theirs, whatever they did.
	pastSession(t, client, logging.ona, nil, squat, now.Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&logging.ona: {"40×10"}},
	})

	wantRuta := `{"heaviestWeightKg":"60.00","bestEstimatedOneRepMaxKg":"76.00","mostBodyweightReps":null}`
	if sameDate.ID.String() < logging.session.ID.String() {
		wantRuta = `{"heaviestWeightKg":"100.00","bestEstimatedOneRepMaxKg":"110.00","mostBodyweightReps":null}`
	}
	bests := pageBests(t, client, jonas, logging.session)
	if len(bests) != 1 || bests[formatUserID(ruta)] != wantRuta {
		t.Errorf("bests are %v, want only Rūta's %s (Jonas does it for the first time)", bests, wantRuta)
	}

	// The page writes them as the client reads them.
	entries := sessionPage(client, jonas, logging.session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	written, err := json.Marshal(entries[0].PreviousBests)
	if err != nil {
		t.Fatal(err)
	}
	if want := `{"userId":"` + formatUserID(ruta) + `",` + strings.TrimPrefix(wantRuta, "{"); string(written) != "["+want+"]" {
		t.Errorf("previousBests are written %s, want [%s]", written, want)
	}

	// An exercise nobody did before answers an empty list, not null.
	press := createExercise(t, client, ruta, "Landmine press", nil)
	addSessionExercise(t, client, ruta, logging.session, press.ID)
	entries = sessionPage(client, jonas, logging.session).AssertOK().Prop[[]actions.SessionLogEntry]("loggedExercises")
	if entries[1].PreviousBests == nil || len(entries[1].PreviousBests) != 0 {
		t.Errorf("a new exercise's bests are %v, want []", entries[1].PreviousBests)
	}
}

// Their sets stay in the session, but what they did in sessions the others
// weren't in is no longer theirs to see.
func TestAFormerParticipantsPreviousBestIsNotShown(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	pastSession(t, client, ruta, nil, logging.exercise.ExerciseID, time.Now().UTC().Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&ruta: {"60×8"}},
	})
	logSet(t, client, ruta, logging.exercise, ruta, "50", 5)
	if bests := pageBests(t, client, jonas, logging.session); len(bests) != 1 {
		t.Fatalf("bests are %v, want Rūta's while she is in the session", bests)
	}

	changeParticipation(client, ruta, logging.session, "leave").AssertOK()

	if bests := pageBests(t, client, jonas, logging.session); len(bests) != 0 {
		t.Errorf("bests are %v after Rūta left, want none", bests)
	}
}

func describeOptional(value *string) string {
	if value == nil {
		return "none"
	}

	return *value
}
