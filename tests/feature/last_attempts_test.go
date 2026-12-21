package feature_test

import (
	"encoding/json"
	"net/url"
	"slices"
	"strconv"
	"strings"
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

// The last attempt (E08-T03, D6): GET /actions/sessions/{id}/last-attempts
// and actions.ViewSessionLastAttempts.

func lastAttemptsPath(session models.GymSession, query url.Values) string {
	path := sessionActionPath(session, "/last-attempts")
	if len(query) > 0 {
		path += "?" + query.Encode()
	}

	return path
}

func getLastAttempts(client *laraveltest.Client, reader models.User, session models.GymSession, query url.Values) *webtest.Response {
	return client.ActingAs(&reader).GetJSON(lastAttemptsPath(session, query))
}

// readLastAttempts is the endpoint's answer for reader.
func readLastAttempts(t *testing.T, client *laraveltest.Client, reader models.User, session models.GymSession, query url.Values) []actions.SessionLastAttempts {
	t.Helper()

	return getLastAttempts(client, reader, session, query).AssertOK().JSON[struct {
		Data []actions.SessionLastAttempts `json:"data"`
	}]().Data
}

// describeLastAttempts is "exercise user: weight×reps, … (note)" per
// participant ("never" without a last attempt), exercises by the names
// given.
func describeLastAttempts(attempts []actions.SessionLastAttempts, exerciseNames map[uuid.UUID]string, userNames map[string]string) []string {
	var described []string
	for _, exercise := range attempts {
		for _, participant := range exercise.Participants {
			line := exerciseNames[exercise.ExerciseID] + " " + userNames[participant.UserID] + ": "
			if participant.LastAttempt == nil {
				described = append(described, line+"never")
				continue
			}
			sets := make([]string, 0, len(participant.LastAttempt.Sets))
			for _, set := range participant.LastAttempt.Sets {
				sets = append(sets, set.WeightKg.String()+"×"+strconv.Itoa(set.Reps))
			}
			line += strings.Join(sets, ", ")
			if participant.LastAttempt.Note != nil {
				line += " (" + *participant.LastAttempt.Note + ")"
			}
			described = append(described, line)
		}
	}

	return described
}

// startSessionAt dates a session as if it had started at startedAt (and,
// once completed, ended an hour later).
func startSessionAt(t *testing.T, client *laraveltest.Client, session models.GymSession, startedAt time.Time) {
	t.Helper()

	_, err := db.Exec(client.Context(), `
		update gym_sessions
		set scheduled_at = ?, started_at = case when started_at is null then null else ?::timestamp end,
			completed_at = case when completed_at is null then null else ?::timestamp + interval '1 hour' end
		where id = ?`, startedAt.UTC(), startedAt.UTC(), startedAt.UTC(), session.ID)
	if err != nil {
		t.Fatal(err)
	}
}

// pastLog is what participants logged in a past session: sets as
// "weight×reps" and a note per participant.
type pastLog struct {
	sets  map[*models.User][]string
	notes map[*models.User]string
}

// pastSession is a session of owner with members, holding exercise, in which
// owner logged log, then completed and dated startedAt.
func pastSession(t *testing.T, client *laraveltest.Client, owner models.User, members []models.User, exerciseID uuid.UUID, startedAt time.Time, log pastLog) models.GymSession {
	t.Helper()

	session := createSession(t, client, owner, models.SessionActive)
	for _, member := range members {
		joinSession(t, client, session, member)
	}
	sessionExercise := addSessionExercise(t, client, owner, session, exerciseID)
	for participant, values := range log.sets {
		for _, value := range values {
			weight, reps, _ := strings.Cut(value, "×")
			repCount, err := strconv.Atoi(reps)
			if err != nil {
				t.Fatal(err)
			}
			logSet(t, client, owner, sessionExercise, *participant, weight, repCount)
		}
	}
	for participant, note := range log.notes {
		if _, err := actions.SaveSessionExerciseNote(client.Context(), owner.ID, sessionExercise.ID, participant.ID, note); err != nil {
			t.Fatal(err)
		}
	}
	changeStatus(t, client, owner, session, models.SessionCompleted)
	startSessionAt(t, client, session, startedAt)

	return session
}

func TestTheLastAttemptIsTheLatestOtherSessionWithSets(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	squat := logging.exercise.ExerciseID
	press := createExercise(t, client, ruta, "Landmine press", nil)
	addSessionExercise(t, client, ruta, logging.session, press.ID)
	now := time.Now().UTC().Truncate(time.Second)

	// Jonas: his latest real attempt is 10 days ago, with a note.
	tenDaysAgo := now.Add(-10 * 24 * time.Hour)
	older := pastSession(t, client, jonas, nil, squat, tenDaysAgo.Add(-7*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"50×10"}},
	})
	last := pastSession(t, client, jonas, []models.User{ruta}, squat, tenDaysAgo, pastLog{
		sets:  map[*models.User][]string{&jonas: {"60×8", "60×8", "57.5×7"}, &ruta: {"30×12"}},
		notes: map[*models.User]string{&jonas: "Seat 4"},
	})
	// Not his last attempt: a later session he only added it to (Rūta's sets
	// there are hers), …
	pastSession(t, client, ruta, []models.User{jonas}, squat, now.Add(-5*24*time.Hour), pastLog{
		sets: map[*models.User][]string{&ruta: {"35×10", "35×10"}},
	})
	// … a cancelled one with sets, …
	cancelled := createSession(t, client, jonas, models.SessionActive)
	logSet(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, squat), jonas, "100", 1)
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	startSessionAt(t, client, cancelled, now.Add(-2*24*time.Hour))
	// … and the session being logged, whatever its date.
	logSet(t, client, jonas, logging.exercise, jonas, "65", 5)

	// Rūta: a planned session counts by when it was scheduled, later than a
	// started one.
	planned := createSession(t, client, ruta, models.SessionPlanned)
	logSet(t, client, ruta, addSessionExercise(t, client, ruta, planned, squat), ruta, "40", 6)
	startSessionAt(t, client, planned, now.Add(-1*24*time.Hour))

	attempts := readLastAttempts(t, client, jonas, logging.session, nil)
	exerciseNames := map[uuid.UUID]string{squat: "squat", press.ID: "press"}
	userNames := map[string]string{formatUserID(jonas): "Jonas", formatUserID(ruta): "Rūta"}
	want := []string{
		"squat Jonas: 60.00×8, 60.00×8, 57.50×7 (Seat 4)",
		"squat Rūta: 40.00×6",
		"press Jonas: never",
		"press Rūta: never",
	}
	if got := describeLastAttempts(attempts, exerciseNames, userNames); !slices.Equal(got, want) {
		t.Errorf("last attempts are\n%q\nwant\n%q", got, want)
	}
	jonasAttempt := attempts[0].Participants[0].LastAttempt
	if jonasAttempt.SessionID != last.ID || !jonasAttempt.SessionDate.Equal(tenDaysAgo) {
		t.Errorf("Jonas's last attempt is session %v on %v, want %v on %v", jonasAttempt.SessionID, jonasAttempt.SessionDate, last.ID, tenDaysAgo)
	}
	if older.ID == jonasAttempt.SessionID {
		t.Error("an older session is the last attempt")
	}

	getLastAttempts(client, jonas, logging.session, nil).
		AssertJSONPath("data.0.exerciseId", squat.String()).
		AssertJSONPath("data.0.participants.0.userId", formatUserID(jonas)).
		AssertJSONPath("data.0.participants.0.lastAttempt.sessionId", last.ID.String()).
		AssertJSONPath("data.0.participants.0.lastAttempt.sets.2.setNumber", float64(3)).
		AssertJSONPath("data.0.participants.0.lastAttempt.sets.2.weightKg", "57.50").
		AssertJSONPath("data.0.participants.0.lastAttempt.sets.2.reps", float64(7)).
		AssertJSONPath("data.0.participants.0.lastAttempt.note", "Seat 4").
		AssertJSONPath("data.1.participants.1.lastAttempt", nil)

	// One exercise, as after adding it.
	one := readLastAttempts(t, client, ruta, logging.session, url.Values{"exercise": {squat.String()}})
	if got := describeLastAttempts(one, exerciseNames, userNames); !slices.Equal(got, want[:2]) {
		t.Errorf("one exercise's last attempts are %q", got)
	}
}

func TestLastAttemptsAreOnlyOfTheSessionsParticipants(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta, ona, petras := logging.jonas, logging.ruta, logging.ona, logging.petras
	squat := logging.exercise.ExerciseID
	makeBuddies(t, client, jonas, petras)
	weekAgo := time.Now().UTC().Add(-7 * 24 * time.Hour)
	pastSession(t, client, jonas, []models.User{ona, petras}, squat, weekAgo, pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}, &ona: {"20×10"}, &petras: {"80×5"}},
	})
	other := createExercise(t, client, petras, "Hack squat", nil)
	pastSession(t, client, petras, nil, other.ID, weekAgo, pastLog{
		sets: map[*models.User][]string{&petras: {"90×5"}},
	})

	// Petras isn't in the session, Ona only invited: neither reads it …
	getLastAttempts(client, petras, logging.session, nil).AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	getLastAttempts(client, ona, logging.session, nil).AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	getLastAttempts(client, jonas, models.GymSession{ID: uuid.New()}, nil).AssertStatus(404)

	// … nor do their attempts come with it, even when asked for.
	userNames := map[string]string{formatUserID(jonas): "Jonas", formatUserID(ruta): "Rūta"}
	exerciseNames := map[uuid.UUID]string{squat: "squat"}
	asked := url.Values{"user": {formatUserID(jonas), formatUserID(ona), formatUserID(petras), "999999"}}
	got := describeLastAttempts(readLastAttempts(t, client, ruta, logging.session, asked), exerciseNames, userNames)
	if want := []string{"squat Jonas: 60.00×8"}; !slices.Equal(got, want) {
		t.Errorf("asking for non-participants answers %q, want %q", got, want)
	}
	// Only the session's exercises: another one answers nothing.
	if got := readLastAttempts(t, client, jonas, logging.session, url.Values{"exercise": {other.ID.String()}}); len(got) != 0 {
		t.Errorf("an exercise outside the session answers %v", got)
	}
	getLastAttempts(client, jonas, logging.session, url.Values{"user": {"Ona"}}).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	getLastAttempts(client, jonas, logging.session, url.Values{"exercise": {"squat"}}).AssertStatus(422).AssertJSONPath("error", "VALIDATION")

	// Once Rūta leaves, her attempts stop coming with the session, and she
	// can't read it any more.
	if err := actions.LeaveSession(client.Context(), ruta.ID, logging.session.ID); err != nil {
		t.Fatal(err)
	}
	got = describeLastAttempts(readLastAttempts(t, client, jonas, logging.session, nil), exerciseNames, userNames)
	if want := []string{"squat Jonas: 60.00×8"}; !slices.Equal(got, want) {
		t.Errorf("after Rūta left: %q, want %q", got, want)
	}
	getLastAttempts(client, ruta, logging.session, nil).AssertStatus(404)
}

// The epic's criterion: under 50 ms for a user with 2 years of data. Two
// participants with 2 years each (3 sessions a week, 6 of 12 exercises a
// session, 4 sets each: 312 sessions, 7 488 sets per user), among 8 more
// users with as much, so an exercise's sessions aren't mostly theirs.
func TestLastAttemptsAreFastWithTwoYearsOfData(t *testing.T) {
	if testing.Short() {
		t.Skip("load test")
	}
	client := tests.New(t).Seed("catalog")
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	users := []models.User{jonas, ruta}
	for i := range 8 {
		users = append(users, createUser(client, "Lifter "+strconv.Itoa(i)))
	}
	exerciseIDs, err := db.Select[uuid.UUID](client.Context(),
		"select id from exercises where created_by is null order by name, id limit 12")
	if err != nil {
		t.Fatal(err)
	}
	// The write triggers' queries (the next set number, membership) run per
	// row with cached plans; planned while the tables were nearly empty they
	// would scan them whole for every row (minutes). Fresh statistics after
	// each user make them plan again.
	for _, user := range users {
		seedTwoYearsOfTraining(t, client, user, exerciseIDs)
		analyzeLoggingTables(t, client)
	}

	today := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, today, ruta)
	for _, exerciseID := range exerciseIDs[:6] {
		addSessionExercise(t, client, jonas, today, exerciseID)
	}

	const rounds = 50
	durations := make([]time.Duration, 0, rounds*2)
	for round := range rounds {
		filter := actions.LastAttemptsFilter{}
		if round%2 == 1 {
			filter.ExerciseID = &exerciseIDs[round%6]
		}
		started := time.Now()
		attempts, err := actions.ViewSessionLastAttempts(client.Context(), jonas.ID, today.ID, filter)
		durations = append(durations, time.Since(started))
		if err != nil {
			t.Fatal(err)
		}
		for _, exercise := range attempts {
			for _, participant := range exercise.Participants {
				if participant.LastAttempt == nil || len(participant.LastAttempt.Sets) != 4 {
					t.Fatalf("%s has no last attempt of 4 sets at %v", participant.UserID, exercise.ExerciseID)
				}
			}
		}
	}

	slices.Sort(durations)
	p50, p95 := durations[len(durations)/2], durations[len(durations)*95/100]
	t.Logf("%d reads (whole session: 6 exercises × 2 participants, or one exercise): p50 %v, p95 %v, max %v",
		len(durations), p50, p95, durations[len(durations)-1])
	if p95 > 50*time.Millisecond {
		t.Errorf("p95 is %v, want under 50ms", p95)
	}

	plan, err := db.Select[string](client.Context(), "explain (analyze, buffers, costs off, summary on) "+actions.LastAttemptsSQL,
		exerciseIDs[:6], []int64{jonas.ID, ruta.ID}, today.ID)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("plan:\n%s", strings.Join(plan, "\n"))

	// The session page's log with each participant's best before the
	// session (E08-T08), read on every set change of anyone in it.
	durations = durations[:0]
	for range rounds {
		started := time.Now()
		entries, err := actions.ViewSessionLog(client.Context(), jonas.ID, today.ID, "en")
		durations = append(durations, time.Since(started))
		if err != nil {
			t.Fatal(err)
		}
		for _, entry := range entries {
			if len(entry.PreviousBests) != 2 {
				t.Fatalf("%v has %d previous bests, want 2", entry.Exercise.ID, len(entry.PreviousBests))
			}
		}
	}
	slices.Sort(durations)
	p50, p95 = durations[len(durations)/2], durations[len(durations)*95/100]
	t.Logf("%d session log reads with previous bests: p50 %v, p95 %v, max %v",
		len(durations), p50, p95, durations[len(durations)-1])
	if p95 > 50*time.Millisecond {
		t.Errorf("session log p95 is %v, want under 50ms", p95)
	}

	plan, err = db.Select[string](client.Context(), "explain (analyze, buffers, costs off, summary on) "+actions.PreviousBestsSQL,
		today.ID, today.ID, today.ID, today.ID)
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("previous bests plan:\n%s", strings.Join(plan, "\n"))
}

// seedTwoYearsOfTraining gives user 2 years of completed sessions of their
// own: 3 a week, each with 6 of the exercises (alternating halves) and 4
// sets of each.
func seedTwoYearsOfTraining(t *testing.T, client *laraveltest.Client, user models.User, exerciseIDs []uuid.UUID) {
	t.Helper()

	exercises, err := json.Marshal(exerciseIDs)
	if err != nil {
		t.Fatal(err)
	}
	actAs(t, client, &user)
	statements := []struct {
		sql      string
		bindings []any
	}{
		{`insert into gym_sessions (id, owner_id, scheduled_at, status, created_at, updated_at)
			select gen_random_uuid(), ?, day, 'active', day, day
			from (
				select (utc_now() - make_interval(days => days_ago))::date + time '18:00' as day
				from generate_series(1, 728) as days_ago
				where days_ago % 7 in (1, 3, 5)
			) as days`, []any{user.ID}},
		{`insert into session_exercises (id, session_id, exercise_id, position, created_at, updated_at)
			select gen_random_uuid(), session.id, exercise.value::uuid, slot, session.scheduled_at, session.scheduled_at
			from (
				select id, scheduled_at, row_number() over (order by scheduled_at) as number
				from gym_sessions where owner_id = ?
			) as session
			cross join generate_series(1, 6) as slot
			join jsonb_array_elements_text(?::jsonb) with ordinality as exercise(value, place)
				on exercise.place = 1 + (slot - 1 + 6 * (session.number % 2))`, []any{user.ID, string(exercises)}},
		{"analyze session_exercises", nil},
		{`insert into session_sets (id, session_exercise_id, session_id, user_id, set_number, weight_kg, reps, created_at, updated_at)
			select gen_random_uuid(), session_exercise.id, session_exercise.session_id, ?, set_number,
				40 + 2.5 * (set_number % 3), 8, session_exercise.created_at, session_exercise.created_at
			from session_exercises as session_exercise
			join gym_sessions as session on session.id = session_exercise.session_id and session.owner_id = ?
			cross join generate_series(1, 4) as set_number`, []any{user.ID, user.ID}},
		{"update gym_sessions set status = 'completed' where owner_id = ? and status = 'active'", []any{user.ID}},
		{`update gym_sessions set started_at = scheduled_at, completed_at = scheduled_at + interval '1 hour'
			where owner_id = ?`, []any{user.ID}},
	}
	for _, statement := range statements {
		if _, err := db.Exec(client.Context(), statement.sql, statement.bindings...); err != nil {
			t.Fatal(err)
		}
	}
}

func analyzeLoggingTables(t *testing.T, client *laraveltest.Client) {
	t.Helper()

	execStatements(t, client,
		"analyze gym_sessions", "analyze session_participants", "analyze session_exercises",
		"analyze session_sets", "analyze session_exercise_notes")
}

func execStatements(t *testing.T, client *laraveltest.Client, statements ...string) {
	t.Helper()

	for _, statement := range statements {
		if _, err := db.Exec(client.Context(), statement); err != nil {
			t.Fatal(err)
		}
	}
}

func TestALastAttemptOpensOnlySessionsTheReaderIsIn(t *testing.T) {
	client := tests.New(t)
	logging := startLoggingSession(t, client)
	jonas, ruta := logging.jonas, logging.ruta
	squat := logging.exercise.ExerciseID
	weekAgo := time.Now().UTC().Add(-7 * 24 * time.Hour)
	jonasAlone := pastSession(t, client, jonas, nil, squat, weekAgo, pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	rutaAlone := pastSession(t, client, ruta, nil, squat, weekAgo, pastLog{
		sets: map[*models.User][]string{&ruta: {"40×10"}},
	})

	describeOpenable := func(reader models.User) []string {
		var described []string
		for _, participant := range readLastAttempts(t, client, reader, logging.session, nil)[0].Participants {
			described = append(described, participant.LastAttempt.SessionID.String()+":"+strconv.FormatBool(participant.CanOpenSession))
		}
		return described
	}
	// Participants by id: Jonas, then Rūta. Each opens only their own.
	if got, want := describeOpenable(jonas), []string{jonasAlone.ID.String() + ":true", rutaAlone.ID.String() + ":false"}; !slices.Equal(got, want) {
		t.Errorf("Jonas reads %v, want %v", got, want)
	}
	if got, want := describeOpenable(ruta), []string{jonasAlone.ID.String() + ":false", rutaAlone.ID.String() + ":true"}; !slices.Equal(got, want) {
		t.Errorf("Rūta reads %v, want %v", got, want)
	}

	// No last attempt: nothing to open.
	other := createExercise(t, client, jonas, "Hack squat", nil)
	addSessionExercise(t, client, jonas, logging.session, other.ID)
	for _, participant := range readLastAttempts(t, client, jonas, logging.session, url.Values{"exercise": {other.ID.String()}})[0].Participants {
		if participant.LastAttempt != nil || participant.CanOpenSession {
			t.Errorf("a first time answers %+v", participant)
		}
	}
}
