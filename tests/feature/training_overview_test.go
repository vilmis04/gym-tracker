package feature_test

import (
	"slices"
	"testing"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/numeric"
	"go.laravel.com/pagination"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The progress overview and desktop Home (E09-T05): actions.ViewTrainingOverview
// (numbers and heatmap), ListExerciseOverviews, ListTrainingSessions and
// ListAgenda, and the pages that show them. The clock is always fixed: months,
// weeks and streaks depend on today.

var vilnius = func() *time.Location {
	location, err := time.LoadLocation("Europe/Vilnius")
	if err != nil {
		panic(err)
	}

	return location
}()

func viewTrainingOverview(t *testing.T, client *laraveltest.Client, user models.User, timeZone *time.Location, tagSlugs ...string) actions.TrainingOverview {
	t.Helper()

	overview, err := actions.ViewTrainingOverview(client.Context(), user.ID, timeZone, tagSlugs)
	if err != nil {
		t.Fatal(err)
	}
	if overview == nil {
		t.Fatalf("%s has no training overview", user.Name)
	}

	return *overview
}

func assertNumbers(t *testing.T, what string, overview actions.TrainingOverview, sessions, streak, records int) {
	t.Helper()

	if overview.SessionsThisMonth != sessions || overview.WeeklyStreak != streak || overview.RecordsThisMonth != records {
		t.Errorf("%s: %d sessions, a streak of %d and %d records, want %d, %d and %d", what,
			overview.SessionsThisMonth, overview.WeeklyStreak, overview.RecordsThisMonth, sessions, streak, records)
	}
}

func listTrainingSessions(t *testing.T, client *laraveltest.Client, user models.User, size int, tagSlugs ...string) []actions.SessionListItem {
	t.Helper()

	page, err := actions.ListTrainingSessions(client.Context(), user.ID, tagSlugs, pagination.Page{Size: size})
	if err != nil {
		t.Fatal(err)
	}

	return page.Items()
}

func TestTheMonthAndTheWeekAreTheReadersOwn(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	at := func(value string) time.Time {
		moment, err := time.Parse("2006-01-02 15:04", value)
		if err != nil {
			t.Fatal(err)
		}

		return moment
	}
	// Tuesday.
	client.TravelTo(at("2026-09-01 09:00"))
	// 00:30 on September 1 in Vilnius, still August 31 in UTC.
	completeSessionStartedAt(t, client, jonas, at("2026-08-31 21:30"))
	// 00:30 on Monday August 24 in Vilnius, still Sunday in UTC.
	completeSessionStartedAt(t, client, jonas, at("2026-08-23 21:30"))
	completeSessionStartedAt(t, client, jonas, at("2026-08-05 16:00"))

	inVilnius := viewTrainingOverview(t, client, jonas, vilnius)
	assertNumbers(t, "in Vilnius", inVilnius, 1, 2, 0)
	assertNumbers(t, "in UTC", viewTrainingOverview(t, client, jonas, time.UTC), 0, 1, 0)

	calendar := inVilnius.Calendar
	if first, today := calendar.FirstDay.String(), calendar.Today.String(); first != "2025-09-01" || today != "2026-09-01" {
		t.Errorf("the calendar is from %s to %s", first, today)
	}
	days := []string{}
	for _, day := range calendar.Days {
		days = append(days, day.Date.String())
	}
	if want := []string{"2026-08-05", "2026-08-24", "2026-09-01"}; !slices.Equal(days, want) {
		t.Errorf("training days are %q, want %q", days, want)
	}
}

func TestTheWeeklyStreakWaitsForThisWeeksSession(t *testing.T) {
	client := tests.New(t)
	jonas := createUser(client, "Jonas")
	// Sunday, the week's last day.
	sunday := time.Date(2026, 9, 20, 9, 0, 0, 0, time.UTC)
	client.TravelTo(sunday)
	for _, daysAgo := range []int{7, 14, 21, 35} {
		completeSessionStartedAt(t, client, jonas, sunday.AddDate(0, 0, -daysAgo))
	}

	assertNumbers(t, "before this week's session", viewTrainingOverview(t, client, jonas, vilnius), 2, 3, 0)
	completeSessionStartedAt(t, client, jonas, sunday.Add(-time.Hour))
	assertNumbers(t, "after it", viewTrainingOverview(t, client, jonas, vilnius), 3, 4, 0)
	client.TravelTo(sunday.AddDate(0, 0, 7))
	assertNumbers(t, "the next Sunday", viewTrainingOverview(t, client, jonas, vilnius), 3, 4, 0)
	client.TravelTo(sunday.AddDate(0, 0, 8))
	assertNumbers(t, "a week skipped", viewTrainingOverview(t, client, jonas, vilnius), 3, 0, 0)
}

func TestOnlyStartedSessionsTheUserIsInCount(t *testing.T) {
	client := tests.New(t)
	now := time.Date(2026, 9, 17, 16, 0, 0, 0, time.UTC)
	client.TravelTo(now)
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	squat := createExercise(t, client, jonas, "Belt squat", nil)
	log := func(set string) pastLog {
		return pastLog{sets: map[*models.User][]string{&jonas: {set}, &ruta: {set}}}
	}

	planned := createSession(t, client, jonas, models.SessionPlanned)
	invite(t, client, planned, ruta)
	if overview, err := actions.ViewTrainingOverview(client.Context(), jonas.ID, vilnius, nil); err != nil || overview != nil {
		t.Errorf("a planned session alone gives %+v (%v), want none", overview, err)
	}

	pastSession(t, client, jonas, []models.User{ruta}, squat.ID, now.AddDate(0, 0, -3), log("60×8"))
	// Left while active: the database's clock isn't the test's, and locks it once completed.
	left := createSession(t, client, jonas, models.SessionActive)
	joinSession(t, client, left, ruta)
	inLeft := addSessionExercise(t, client, jonas, left, squat.ID)
	logWrittenSets(t, client, jonas, inLeft, []string{"65×8"})
	logWrittenSets(t, client, ruta, inLeft, []string{"65×8"})
	if err := actions.LeaveSession(client.Context(), ruta.ID, left.ID); err != nil {
		t.Fatal(err)
	}
	changeStatus(t, client, jonas, left, models.SessionCompleted)
	startSessionAt(t, client, left, now.AddDate(0, 0, -2))
	morning := pastSession(t, client, jonas, []models.User{ruta}, squat.ID, now.Add(-8*time.Hour), log("70×8"))
	cancelled := createSession(t, client, jonas, models.SessionActive)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, cancelled, squat.ID), []string{"100×8"})
	changeStatus(t, client, jonas, cancelled, models.SessionCancelled)
	active := createSession(t, client, jonas, models.SessionActive)
	logWrittenSets(t, client, jonas, addSessionExercise(t, client, jonas, active, squat.ID), []string{"72.5×8"})
	startSessionAt(t, client, active, now)

	overview := viewTrainingOverview(t, client, jonas, vilnius)
	assertNumbers(t, "Jonas", overview, 4, 1, 3)
	today := overview.Calendar.Days[len(overview.Calendar.Days)-1]
	if len(today.Sessions) != 2 || today.Sessions[0].ID != morning.ID || today.Sessions[1].ID != active.ID ||
		today.Sessions[1].Status != models.SessionActive || today.VolumeKg.String() != "1140.00" {
		t.Errorf("today is %+v, want the morning's and the active session, 1140 kg", today)
	}
	listed := []uuid.UUID{}
	for _, session := range listTrainingSessions(t, client, jonas, 2) {
		listed = append(listed, session.ID)
	}
	if want := []uuid.UUID{active.ID, morning.ID}; !slices.Equal(listed, want) {
		t.Errorf("the first page is %v, want %v", listed, want)
	}
	// The session she left doesn't count, but 70 kg still has its 65 kg to beat.
	assertNumbers(t, "Rūta", viewTrainingOverview(t, client, ruta, vilnius), 2, 1, 1)
}

// The acceptance criterion's fixture test: the numbers, the heatmap and the
// sparklines of three lifters' half a year, against the session summaries, the
// exercises' progress and the logged sets themselves.
func TestTheOverviewMatchesTheDemoSeed(t *testing.T) {
	client := tests.New(t)
	// Friday, so the seed's last week is the one before; 26 weeks of it.
	client.TravelTo(time.Date(2026, 9, 25, 9, 0, 0, 0, time.UTC))
	client.Seed("demo")
	users, err := db.Select[models.User](client.Context(), "select * from users order by id")
	if err != nil {
		t.Fatal(err)
	}

	for _, user := range users {
		overview := viewTrainingOverview(t, client, user, vilnius)
		sessions := listTrainingSessions(t, client, user, 1000)
		volumeByDay := map[date.Date]numeric.Decimal{}
		sessionCountByDay := map[date.Date]int{}
		var sessionsThisMonth, recordsThisMonth int
		for _, session := range sessions {
			totals := viewSummary(t, client, user, user, models.GymSession{ID: session.ID}).Totals
			day := date.Of(session.StartedAt.In(vilnius))
			volumeByDay[day] = volumeByDay[day].Add(totals.VolumeKg)
			sessionCountByDay[day]++
			if day.Format("2006-01") == "2026-09" {
				sessionsThisMonth++
				recordsThisMonth += totals.RecordCount
			}
		}
		if sessionsThisMonth == 0 || recordsThisMonth == 0 {
			t.Fatalf("%s has %d sessions and %d records this month to compare", user.Name, sessionsThisMonth, recordsThisMonth)
		}
		if overview.SessionsThisMonth != sessionsThisMonth || overview.RecordsThisMonth != recordsThisMonth {
			t.Errorf("%s's month has %d sessions and %d records, want %d and %d", user.Name,
				overview.SessionsThisMonth, overview.RecordsThisMonth, sessionsThisMonth, recordsThisMonth)
		}
		if len(overview.Calendar.Days) != len(sessionCountByDay) {
			t.Errorf("%s has %d training days, want %d", user.Name, len(overview.Calendar.Days), len(sessionCountByDay))
		}
		for _, day := range overview.Calendar.Days {
			if len(day.Sessions) != sessionCountByDay[day.Date] || !day.VolumeKg.Equal(volumeByDay[day.Date]) {
				t.Errorf("%s's %v is %d sessions, %v kg, want %d, %v kg", user.Name, day.Date,
					len(day.Sessions), day.VolumeKg, sessionCountByDay[day.Date], volumeByDay[day.Date])
			}
		}

		overviews, err := actions.ListExerciseOverviews(client.Context(), user.ID, "en")
		if err != nil {
			t.Fatal(err)
		}
		logged, err := actions.ListLoggedExercises(client.Context(), user.ID, "en")
		if err != nil {
			t.Fatal(err)
		}
		if len(overviews) != len(logged) {
			t.Fatalf("%s has %d exercises, want %d", user.Name, len(overviews), len(logged))
		}
		for index, exercise := range overviews {
			attempts := viewProgress(t, client, user, user, exercise.ID, actions.ProgressPeriod{})
			topSets := []actions.MetricSet{}
			isBodyweight := true
			for _, attempt := range attempts {
				topSets = append(topSets, attempt.TopSet)
				isBodyweight = isBodyweight && attempt.IsBodyweight
			}
			recent := topSets[max(0, len(topSets)-actions.RecentSessionCount):]
			if exercise.ID != logged[index].ID || exercise.IsBodyweight != isBodyweight ||
				!exercise.LastDoneAt.Equal(attempts[len(attempts)-1].SessionDate) ||
				writeMetricSets(exercise.RecentTopSets.V) != writeMetricSets(recent) {
				t.Errorf("%s's %s is %+v, want top sets %s", user.Name, exercise.DisplayName, exercise, writeMetricSets(recent))
			}
		}
	}
}

func TestTheProgressOverviewPage(t *testing.T) {
	client := tests.New(t)
	client.TravelTo(time.Date(2026, 9, 17, 16, 0, 0, 0, time.UTC))
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	squat := createExercise(t, client, jonas, "Belt squat", nil)
	session := pastSession(t, client, jonas, nil, squat.ID, client.Now().Add(-24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})

	client.ActingAs(&jonas).Get("/en/progress?tab=sessions&sort=bogus").
		AssertOK().
		AssertInertia("Progress").
		AssertProp("trainingOverview.sessionsThisMonth", 1).
		AssertProp("trainingOverview.calendar.days.0.date", "2026-09-16").
		AssertProp("trainingOverview.calendar.days.0.volumeKg", "480.00").
		AssertProp("trainingOverview.calendar.days.0.sessions.0.id", session.ID.String()).
		AssertProp("exercises.0.displayName", "Belt squat").
		AssertProp("exercises.0.recentTopSets.0.weightKg", "60.00").
		AssertProp("sessions.data.0.id", session.ID.String()).
		AssertProp("sessions.data.0.results.exerciseCount", 1)
	client.ActingAs(&ruta).Get("/lt/progress").
		AssertOK().
		AssertProp("trainingOverview", nil).
		AssertProp("exercises", []any{}).
		AssertProp("sessions.data", []any{})
	client.NewBrowser().Get("/en/progress").AssertRedirect("/sign-in")
}

func TestDesktopHomeHasTheNumbersAndTheWeeksAgenda(t *testing.T) {
	client := tests.New(t)
	// 01:00 on Thursday the 17th in Vilnius, the default time zone.
	client.TravelTo(time.Date(2026, 9, 16, 22, 0, 0, 0, time.UTC))
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	homePage(client, jonas).AssertProp("trainingOverview", nil).AssertProp("agenda", []any{})

	completeSessionStartedAt(t, client, jonas, client.Now().Add(-24*time.Hour))
	planAt := func(owner models.User, day, hour int) models.GymSession {
		session := createSession(t, client, owner, models.SessionPlanned)
		startSessionAt(t, client, session, time.Date(2026, 9, day, hour, 0, 0, 0, vilnius))

		return session
	}
	planAt(jonas, 16, 23)
	invitation := planAt(ruta, 18, 18)
	invite(t, client, invitation, jonas)
	today, lastDay := planAt(jonas, 17, 0), planAt(jonas, 23, 23)
	planAt(jonas, 24, 0)
	planAt(ruta, 18, 10)
	changeStatus(t, client, jonas, planAt(jonas, 19, 10), models.SessionCancelled)

	home := homePage(client, jonas).AssertProp("trainingOverview.sessionsThisMonth", 1)
	agenda := home.Prop[[]sessionRow]("agenda")
	if got, want := sessionRowIDs(agenda), []string{today.ID.String(), invitation.ID.String(), lastDay.ID.String()}; !slices.Equal(got, want) {
		t.Errorf("the agenda is %q, want %q", got, want)
	}
	home.AssertProp("agenda.0.invitedBy", nil).AssertProp("agenda.1.invitedBy.displayName", "Rūta")
}
