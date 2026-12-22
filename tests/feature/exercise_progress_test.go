package feature_test

import (
	"encoding/csv"
	"encoding/json"
	"os"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/pagination"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// Progress at an exercise (E09-T01): actions.ViewExerciseProgress, the
// metric definitions it shares with resources/js/lib/metrics, and who may
// read whose.

const demoProgressPath = "../fixtures/metrics/demo-progress.csv"

func viewProgress(t *testing.T, client *laraveltest.Client, reader, user models.User, exerciseID uuid.UUID, period actions.ProgressPeriod) []actions.ExerciseAttempt {
	t.Helper()

	attempts, err := actions.ViewExerciseProgress(client.Context(), reader.ID, user.ID, exerciseID, period)
	if err != nil {
		t.Fatal(err)
	}

	return attempts
}

func writeMetricSet(set actions.MetricSet) string {
	return set.WeightKg.String() + "×" + strconv.Itoa(set.Reps)
}

func writeMetricSets(sets []actions.MetricSet) string {
	written := make([]string, 0, len(sets))
	for _, set := range sets {
		written = append(written, writeMetricSet(set))
	}

	return strings.Join(written, " ")
}

func writeRecords(records []actions.PersonalRecordKind) string {
	written := make([]string, 0, len(records))
	for _, record := range records {
		written = append(written, string(record))
	}

	return strings.Join(written, " ")
}

// describeAttempts is "sets (records)" per session.
func describeAttempts(attempts []actions.ExerciseAttempt) []string {
	described := make([]string, 0, len(attempts))
	for _, attempt := range attempts {
		line := writeMetricSets(attempt.Sets)
		if len(attempt.Records) > 0 {
			line += " (" + writeRecords(attempt.Records) + ")"
		}
		described = append(described, line)
	}

	return described
}

func assertAttempts(t *testing.T, what string, attempts []actions.ExerciseAttempt, want ...string) {
	t.Helper()

	if got := describeAttempts(attempts); !slices.Equal(got, want) {
		t.Errorf("%s: progress is %q, want %q", what, got, want)
	}
}

// sessionMetricCases are the cases shared with
// resources/js/lib/metrics/session-metrics.test.ts.
type sessionMetricCases struct {
	Cases []struct {
		Name     string `json:"name"`
		Sessions []struct {
			Status  models.SessionStatus         `json:"status"`
			Sets    []string                     `json:"sets"`
			Metrics actions.SessionMetrics       `json:"metrics"`
			Records []actions.PersonalRecordKind `json:"records"`
		} `json:"sessions"`
	} `json:"cases"`
}

func toJSON(t *testing.T, value any) string {
	t.Helper()

	encoded, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}

	return string(encoded)
}

func TestSessionMetricsMatchTheSharedCases(t *testing.T) {
	file, err := os.ReadFile("../fixtures/metrics/session-metrics.json")
	if err != nil {
		t.Fatal(err)
	}
	var shared sessionMetricCases
	if err := json.Unmarshal(file, &shared); err != nil {
		t.Fatal(err)
	}

	client := tests.New(t)
	now := time.Now().UTC().Truncate(time.Second)
	for index, example := range shared.Cases {
		t.Run(example.Name, func(t *testing.T) {
			lifter := createUser(client, "Lifter "+strconv.Itoa(index))
			exercise := createExercise(t, client, lifter, "Exercise "+strconv.Itoa(index), nil)
			var wantAttempts []string
			for sessionIndex, planned := range example.Sessions {
				startedAt := now.Add(time.Duration(sessionIndex-60) * 24 * time.Hour)
				status := models.SessionActive
				if planned.Status == models.SessionPlanned {
					status = models.SessionPlanned
				}
				session := createSession(t, client, lifter, status)
				logWrittenSets(t, client, lifter, addSessionExercise(t, client, lifter, session, exercise.ID), planned.Sets)
				switch planned.Status {
				case models.SessionPlanned:
				case models.SessionCancelled:
					changeStatus(t, client, lifter, session, models.SessionCancelled)
				default:
					changeStatus(t, client, lifter, session, models.SessionCompleted)
				}
				startSessionAt(t, client, session, startedAt)
				if planned.Status == models.SessionCancelled {
					continue
				}
				want := toJSON(t, planned.Metrics) + toJSON(t, planned.Records)
				wantAttempts = append(wantAttempts, want)

				// The session summary answers the same numbers.
				summary := viewSummary(t, client, lifter, lifter, session)
				if got := toJSON(t, summary.Exercises[0].SessionMetrics) + toJSON(t, summary.Exercises[0].Records); got != want {
					t.Errorf("summary of session %d is\n%s\nwant\n%s", sessionIndex+1, got, want)
				}
			}

			var gotAttempts []string
			for _, attempt := range viewProgress(t, client, lifter, lifter, exercise.ID, actions.ProgressPeriod{}) {
				gotAttempts = append(gotAttempts, toJSON(t, attempt.SessionMetrics)+toJSON(t, attempt.Records))
			}
			if !slices.Equal(gotAttempts, wantAttempts) {
				t.Errorf("progress is\n%s\nwant\n%s", strings.Join(gotAttempts, "\n"), strings.Join(wantAttempts, "\n"))
			}
		})
	}
}

// The demo seed's six months of three lifters, through SQL. The TypeScript
// definitions compute the same file in session-metrics.test.ts. After a
// deliberate change of the seed's plan or a definition, write it again with
// UPDATE_METRIC_FIXTURES=1 and check the difference.
func TestTheDemoSeedMatchesTheSharedProgress(t *testing.T) {
	client := tests.New(t).Seed("demo")
	var written strings.Builder
	writer := csv.NewWriter(&written)
	header := []string{"lifter", "exercise", "sets", "set_count", "total_reps", "max_reps", "volume_kg", "top_set", "best_estimated_one_rep_max_kg", "records"}
	if err := writer.Write(header); err != nil {
		t.Fatal(err)
	}
	type trainedExercise struct {
		UserID       int64
		UserName     string
		ExerciseID   uuid.UUID
		ExerciseName string
	}
	trained, err := db.Select[trainedExercise](client.Context(), `
		select distinct users.id as user_id, users.name as user_name, exercises.id as exercise_id, exercises.name as exercise_name
		from session_sets
		join users on users.id = session_sets.user_id
		join exercises on exercises.id = session_sets.exercise_id
		order by users.id, exercises.name`)
	if err != nil {
		t.Fatal(err)
	}
	for _, pair := range trained {
		lifter := models.User{ID: pair.UserID}
		for _, attempt := range viewProgress(t, client, lifter, lifter, pair.ExerciseID, actions.ProgressPeriod{}) {
			estimated := ""
			if attempt.BestEstimatedOneRepMaxKg != nil {
				estimated = attempt.BestEstimatedOneRepMaxKg.String()
			}
			err := writer.Write([]string{
				pair.UserName, pair.ExerciseName, writeMetricSets(attempt.Sets),
				strconv.Itoa(attempt.SetCount), strconv.Itoa(attempt.TotalReps), strconv.Itoa(attempt.MaxReps),
				attempt.VolumeKg.String(), writeMetricSet(attempt.TopSet), estimated, writeRecords(attempt.Records),
			})
			if err != nil {
				t.Fatal(err)
			}
		}
	}
	writer.Flush()

	if os.Getenv("UPDATE_METRIC_FIXTURES") != "" {
		if err := os.WriteFile(demoProgressPath, []byte(written.String()), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(demoProgressPath)
	if err != nil {
		t.Fatal(err)
	}
	gotLines, wantLines := strings.Split(written.String(), "\n"), strings.Split(string(want), "\n")
	if len(gotLines) != len(wantLines) {
		t.Errorf("the demo seed has %d lines of progress, the fixture %d", len(gotLines), len(wantLines))
	}
	for index := range min(len(gotLines), len(wantLines)) {
		if gotLines[index] != wantLines[index] {
			t.Fatalf("line %d is\n%s\nwant\n%s", index+1, gotLines[index], wantLines[index])
		}
	}
}

func TestRecordsCountTheHistoryBeforeThePeriod(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	squat := createExercise(t, client, jonas, "Belt squat", nil)
	start := time.Now().UTC().Truncate(time.Second).Add(-30 * 24 * time.Hour)
	for index, sets := range []string{"80×5", "70×5", "75×5", "85×5"} {
		pastSession(t, client, jonas, nil, squat.ID, start.Add(time.Duration(index)*7*24*time.Hour), pastLog{
			sets: map[*models.User][]string{&jonas: {sets}},
		})
	}
	at := func(week int) *time.Time {
		return new(start.Add(time.Duration(week) * 7 * 24 * time.Hour))
	}
	view := func(period actions.ProgressPeriod) []actions.ExerciseAttempt {
		return viewProgress(t, client, jonas, jonas, squat.ID, period)
	}

	const record = "85.00×5 (weight estimated_one_rep_max)"
	assertAttempts(t, "everything", view(actions.ProgressPeriod{}), "80.00×5", "70.00×5", "75.00×5", record)
	// 75 kg is the best since the second week, not of all time.
	assertAttempts(t, "from the second week", view(actions.ProgressPeriod{From: at(1)}), "70.00×5", "75.00×5", record)
	// From is included, To isn't.
	assertAttempts(t, "the second and third week", view(actions.ProgressPeriod{From: at(1), To: at(3)}), "70.00×5", "75.00×5")
	assertAttempts(t, "until the second week", view(actions.ProgressPeriod{To: at(1)}), "80.00×5")

	// An instant is the same in any time zone.
	from := at(1).In(time.FixedZone("UTC+9", 9*60*60))
	assertAttempts(t, "from another time zone", view(actions.ProgressPeriod{From: &from}), "70.00×5", "75.00×5", record)
}

// The epic's "RLS test": the rule is in actions.ViewExerciseProgress' query.
func TestSomeoneElsesProgressIsOnlyOfSharedSessions(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	makeBuddies(t, client, jonas, ruta)
	makeBuddies(t, client, jonas, ona)
	squat := createExercise(t, client, jonas, "Belt squat", nil)
	start := time.Now().UTC().Truncate(time.Second).Add(-30 * 24 * time.Hour)
	day := func(number int) time.Time { return start.Add(time.Duration(number) * 24 * time.Hour) }
	view := func(reader, user models.User) []actions.ExerciseAttempt {
		return viewProgress(t, client, reader, user, squat.ID, actions.ProgressPeriod{})
	}

	pastSession(t, client, jonas, nil, squat.ID, day(0), pastLog{
		sets: map[*models.User][]string{&jonas: {"100×5"}},
	})
	shared := pastSession(t, client, jonas, []models.User{ruta}, squat.ID, day(1), pastLog{
		sets: map[*models.User][]string{&jonas: {"90×5"}, &ruta: {"40×8"}},
	})
	// Ona is only invited to a session, so she shares none.
	invited := createSession(t, client, jonas, models.SessionActive)
	invite(t, client, invited, ona)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, invited, squat.ID), []string{"95×5"})
	startSessionAt(t, client, invited, day(2))

	assertAttempts(t, "Jonas's own", view(jonas, jonas), "100.00×5", "90.00×5", "95.00×5")
	assertAttempts(t, "Jonas's for Rūta", view(ruta, jonas), "90.00×5")
	assertAttempts(t, "Rūta's for Jonas", view(jonas, ruta), "40.00×8")
	assertAttempts(t, "Jonas's for Ona", view(ona, jonas))
	assertAttempts(t, "Rūta's for Ona", view(ona, ruta))
	assertAttempts(t, "nobody's", view(jonas, models.User{ID: 999_999}))
	if session := view(ruta, jonas)[0]; session.SessionID != shared.ID {
		t.Errorf("Rūta reads session %v, want the shared %v", session.SessionID, shared.ID)
	}

	// Once Rūta leaves a session, it isn't shared any more: neither reads the
	// other's sets of it. Hers stay in her own history (Q4), though she can't
	// open the session.
	open := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, open, ruta)
	inOpen := addSessionExercise(t, client, jonas, open, squat.ID)
	logWrittenSets(t, client, ruta, inOpen, []string{"45×8"})
	logWrittenSets(t, client, jonas, inOpen, []string{"105×5"})
	assertAttempts(t, "Rūta's for Jonas, both in", view(jonas, ruta), "40.00×8", "45.00×8 (weight estimated_one_rep_max)")
	if err := actions.LeaveSession(client.Context(), ruta.ID, open.ID); err != nil {
		t.Fatal(err)
	}
	assertAttempts(t, "Rūta's for Jonas, after she left", view(jonas, ruta), "40.00×8")
	assertAttempts(t, "Jonas's for Rūta, after she left", view(ruta, jonas), "90.00×5")
	own := view(ruta, ruta)
	assertAttempts(t, "Rūta's own, after she left", own, "40.00×8", "45.00×8 (weight estimated_one_rep_max)")
	if !own[0].CanOpenSession || own[1].CanOpenSession {
		t.Errorf("Rūta can open %v and %v, want only the one she is still in", own[0].CanOpenSession, own[1].CanOpenSession)
	}
}

// The epic's criterion: under 150 ms for a year of data; checked with two
// years, among other users' as in the last attempt's load test, for a
// session's summary too.
func TestProgressIsFastWithTwoYearsOfData(t *testing.T) {
	if testing.Short() {
		t.Skip("load test")
	}
	client := tests.New(t).Seed("catalog")
	jonas := createUser(client, "Jonas")
	users := []models.User{jonas}
	for i := range 4 {
		users = append(users, createUser(client, "Lifter "+strconv.Itoa(i)))
	}
	exerciseIDs, err := db.Select[uuid.UUID](client.Context(),
		"select id from exercises where created_by is null order by name, id limit 12")
	if err != nil {
		t.Fatal(err)
	}
	for _, user := range users {
		seedTwoYearsOfTraining(t, client, user, exerciseIDs)
		analyzeLoggingTables(t, client)
	}
	latest, err := db.SelectOne[models.GymSession](client.Context(),
		"select * from gym_sessions where owner_id = ? order by scheduled_at desc limit 1", jonas.ID)
	if err != nil {
		t.Fatal(err)
	}

	yearAgo := time.Now().UTC().AddDate(-1, 0, 0)
	assertFast(t, "exercise progress of a year", func(round int) {
		attempts := viewProgress(t, client, jonas, jonas, exerciseIDs[round%12], actions.ProgressPeriod{From: &yearAgo})
		if len(attempts) < 75 {
			t.Fatalf("a year has %d sessions of the exercise, want about 78", len(attempts))
		}
	})
	assertFast(t, "logged exercises", func(int) {
		exercises, err := actions.ListLoggedExercises(client.Context(), jonas.ID, "lt")
		if err != nil {
			t.Fatal(err)
		}
		if len(exercises) != 12 {
			t.Fatalf("%d exercises are logged, want 12", len(exercises))
		}
	})
	assertFast(t, "session summary", func(int) {
		if summary := viewSummary(t, client, jonas, jonas, latest); summary.Totals.SetCount != 24 {
			t.Fatalf("the session has %d sets, want 24", summary.Totals.SetCount)
		}
	})

	assertFast(t, "History with results", func(int) {
		history, err := actions.ListSessionHistory(client.Context(), jonas.ID, pagination.Page{Size: actions.SessionHistoryPageSize})
		if err != nil {
			t.Fatal(err)
		}
		if first := history.Items()[0]; first.Results == nil || first.Results.ExerciseCount != 6 {
			t.Fatalf("the latest session's results are %+v, want 6 exercises", first.Results)
		}
	})
	assertFast(t, "Home's last session", func(int) {
		if last, err := actions.FindLastCompletedSession(client.Context(), jonas.ID); err != nil || last.ID != latest.ID {
			t.Fatalf("the last session is %+v (%v), want %v", last, err, latest.ID)
		}
	})

	assertFast(t, "training overview", func(int) {
		if overview := viewTrainingOverview(t, client, jonas, time.UTC); overview.WeeklyStreak < 100 {
			t.Fatalf("the streak is %d weeks, want about 104", overview.WeeklyStreak)
		}
	})
	assertFast(t, "exercise overviews", func(int) {
		exercises, err := actions.ListExerciseOverviews(client.Context(), jonas.ID, "lt")
		if err != nil {
			t.Fatal(err)
		}
		if len(exercises) != 12 || len(exercises[0].RecentTopSets.V) != actions.RecentSessionCount {
			t.Fatalf("%d exercises have an overview, want 12", len(exercises))
		}
	})
	// The epic wants the page in under 1 s with 300 sessions; Jonas has 312.
	assertFast(t, "the progress overview page", func(int) {
		client.ActingAs(&jonas).Get("/lt/progress").AssertOK()
	})
	assertFast(t, "the progress overview page filtered by tag", func(int) {
		client.ActingAs(&jonas).Get("/lt/progress?tags=legs,back").AssertOK()
	})
	assertFast(t, "Home", func(int) { homePage(client, jonas) })

	for _, explained := range []struct {
		sql      string
		bindings []any
	}{
		{actions.ExerciseProgressSQL, []any{jonas.ID, exerciseIDs[0], jonas.ID, yearAgo, yearAgo, nil, nil, jonas.ID, jonas.ID, jonas.ID}},
		{actions.SessionSummarySQL, []any{jonas.ID, latest.ID, latest.ID, jonas.ID, latest.ID, latest.ID}},
		{actions.TrainingSessionsSQL, []any{jonas.ID, `["legs","back"]`, `["legs","back"]`, `["legs","back"]`, jonas.ID}},
		{actions.ExerciseOverviewsSQL, []any{jonas.ID, actions.RecentSessionCount, "lt"}},
		{actions.SessionHistorySQL, []any{jonas.ID, jonas.ID, jonas.ID, nil, nil, nil, actions.SessionHistoryPageSize + 1, jonas.ID, jonas.ID, jonas.ID}},
	} {
		plan, err := db.Select[string](client.Context(),
			"explain (analyze, buffers, costs off, summary on) "+explained.sql, explained.bindings...)
		if err != nil {
			t.Fatal(err)
		}
		t.Logf("plan:\n%s", strings.Join(plan, "\n"))
	}
}

// assertFast runs read 50 times and wants its p95 under the epic's 150 ms.
func assertFast(t *testing.T, what string, read func(round int)) {
	t.Helper()

	durations := make([]time.Duration, 0, 50)
	for round := range 50 {
		started := time.Now()
		read(round)
		durations = append(durations, time.Since(started))
	}
	slices.Sort(durations)
	p95 := durations[len(durations)*95/100]
	t.Logf("%s: p50 %v, p95 %v, max %v", what, durations[len(durations)/2], p95, durations[len(durations)-1])
	if p95 > 150*time.Millisecond {
		t.Errorf("%s: p95 is %v, want under 150ms", what, p95)
	}
}
