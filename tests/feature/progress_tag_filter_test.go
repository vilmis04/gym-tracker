package feature_test

import (
	"slices"
	"testing"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/numeric"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

// The progress overview's tag filter (E09-T06): ?tags=legs,back narrows the
// volumes, the days that match and the sessions to exercises with any of the
// tags; everything else stays about all training.

func createTaggedExercise(t *testing.T, client *laraveltest.Client, owner models.User, name string, tags ...actions.ExerciseTagChoice) models.Exercise {
	t.Helper()

	exercise, err := actions.CreateExercise(client.Context(), owner.ID, actions.ExerciseFields{Name: name, Tags: tags})
	if err != nil {
		t.Fatal(err)
	}

	return exercise
}

func TestTagsFilterTheVolumesDaysAndSessions(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	now := time.Date(2026, 9, 17, 16, 0, 0, 0, time.UTC)
	client.TravelTo(now)
	jonas, ruta := createUser(client, "Jonas"), createUser(client, "Rūta")
	makeBuddies(t, client, jonas, ruta)
	// Two of the tags, one of them suggested: it still counts once.
	deadlift := createTaggedExercise(t, client, jonas, "Block pull", manualTag("legs"), autoTag("back"))
	row := createTaggedExercise(t, client, jonas, "Seal row", manualTag("back"))
	pressUp := createTaggedExercise(t, client, jonas, "Ring press-up", manualTag("chest"))
	untagged := createTaggedExercise(t, client, jonas, "Mystery move")
	train := func(exercise models.Exercise, startedAt time.Time, set string) models.GymSession {
		return pastSession(t, client, jonas, []models.User{ruta}, exercise.ID, startedAt, pastLog{
			// Hers never count for him.
			sets: map[*models.User][]string{&jonas: {set}, &ruta: {"200×8"}},
		})
	}
	train(deadlift, now.AddDate(0, -1, 0), "80×5")
	pulled := train(deadlift, now.AddDate(0, 0, -5), "100×5")
	pressed := train(pressUp, now.AddDate(0, 0, -4), "0×12")
	rowed := train(row, now.AddDate(0, 0, -3), "50×10")
	train(untagged, now.AddDate(0, 0, -3).Add(time.Hour), "20×10")
	completeSessionStartedAt(t, client, jonas, now.AddDate(0, 0, -2))

	for _, test := range []struct {
		tags []string
		// The volume of each training day, "-" where nothing matches.
		days        []string
		monthVolume string
		sessions    []uuid.UUID
	}{
		{nil, []string{"400.00", "500.00", "0.00", "700.00", "0.00"}, "1200.00", nil},
		{[]string{"legs"}, []string{"400.00", "500.00", "-", "-", "-"}, "500.00", []uuid.UUID{pulled.ID}},
		{[]string{"legs", "back"}, []string{"400.00", "500.00", "-", "500.00", "-"}, "1000.00", []uuid.UUID{rowed.ID, pulled.ID}},
		// Bodyweight only: it matches without a volume.
		{[]string{"chest"}, []string{"-", "-", "0.00", "-", "-"}, "0.00", []uuid.UUID{pressed.ID}},
		{[]string{"calves"}, []string{"-", "-", "-", "-", "-"}, "0.00", []uuid.UUID{}},
	} {
		overview := viewTrainingOverview(t, client, jonas, vilnius, test.tags...)
		assertNumbers(t, "Jonas's numbers whatever the tags", overview, 5, 2, 1)
		if want := numeric.MustParse(test.monthVolume); !overview.VolumeThisMonthKg.Equal(want) {
			t.Errorf("%q: %v kg this month, want %v", test.tags, overview.VolumeThisMonthKg, want)
		}
		days := []string{}
		for _, day := range overview.Calendar.Days {
			if !day.IsMatch {
				if !day.VolumeKg.IsZero() {
					t.Errorf("%q: %v doesn't match but has %v kg", test.tags, day.Date, day.VolumeKg)
				}
				days = append(days, "-")
				continue
			}
			days = append(days, day.VolumeKg.Round(2).String())
		}
		if !slices.Equal(days, test.days) {
			t.Errorf("%q: the days are %q, want %q", test.tags, days, test.days)
		}

		sessions := listTrainingSessions(t, client, jonas, 20, test.tags...)
		if test.tags == nil {
			if len(sessions) != 6 {
				t.Errorf("%d sessions are listed without tags, want all 6", len(sessions))
			}
			continue
		}
		listed := []uuid.UUID{}
		for _, session := range sessions {
			if session.StartedAt.After(now.AddDate(0, 0, -7)) {
				listed = append(listed, session.ID)
			}
		}
		if !slices.Equal(listed, test.sessions) {
			t.Errorf("%q: this week's sessions are %v, want %v", test.tags, listed, test.sessions)
		}
	}
}

// Half a year of three lifters: the filtered volumes against what each
// session's summary says of the exercises with the tags.
func TestTheTagFilterMatchesTheDemoSeed(t *testing.T) {
	client := tests.New(t)
	client.TravelTo(time.Date(2026, 9, 25, 9, 0, 0, 0, time.UTC))
	client.Seed("demo")
	users, err := db.Select[models.User](client.Context(), "select * from users order by id")
	if err != nil {
		t.Fatal(err)
	}

	for _, user := range users {
		for _, tagSlugs := range [][]string{{"legs"}, {"legs", "back"}, {"quads", "glutes", "legs"}} {
			volumeByDay := map[date.Date]numeric.Decimal{}
			matchingSessionCount := 0
			for _, session := range listTrainingSessions(t, client, user, 1000) {
				isMatch := false
				day := date.Of(session.StartedAt.In(vilnius))
				for _, exercise := range viewSummary(t, client, user, user, models.GymSession{ID: session.ID}).Exercises {
					hasTag := slices.ContainsFunc(exercise.Exercise.Tags.V, func(tag actions.ExerciseTagLabel) bool {
						return slices.Contains(tagSlugs, tag.Slug)
					})
					if hasTag {
						isMatch = true
						volumeByDay[day] = volumeByDay[day].Add(exercise.VolumeKg)
					}
				}
				if isMatch {
					matchingSessionCount++
				}
			}
			if len(volumeByDay) == 0 {
				t.Fatalf("%s has no training with %q to compare", user.Name, tagSlugs)
			}

			for _, day := range viewTrainingOverview(t, client, user, vilnius, tagSlugs...).Calendar.Days {
				want, isMatch := volumeByDay[day.Date]
				if day.IsMatch != isMatch || !day.VolumeKg.Equal(want) {
					t.Errorf("%s's %v with %q is %v, %v kg, want %v, %v kg", user.Name, day.Date, tagSlugs,
						day.IsMatch, day.VolumeKg, isMatch, want)
				}
			}
			if listed := listTrainingSessions(t, client, user, 1000, tagSlugs...); len(listed) != matchingSessionCount {
				t.Errorf("%s has %d sessions with %q, want %d", user.Name, len(listed), tagSlugs, matchingSessionCount)
			}
		}
	}
}

func TestTheProgressPageReadsTheTagsOfItsURL(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	client.TravelTo(time.Date(2026, 9, 17, 16, 0, 0, 0, time.UTC))
	jonas := createUser(client, "Jonas")
	squat := createTaggedExercise(t, client, jonas, "Belt squat", manualTag("legs"))
	press := createTaggedExercise(t, client, jonas, "Floor press", manualTag("chest"))
	squatted := pastSession(t, client, jonas, nil, squat.ID, client.Now().Add(-48*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"60×8"}},
	})
	pressed := pastSession(t, client, jonas, nil, press.ID, client.Now().Add(-24*time.Hour), pastLog{
		sets: map[*models.User][]string{&jonas: {"50×8"}},
	})

	client.ActingAs(&jonas).Get("/lt/progress?tags=nonsense,%20legs,legs,'").
		AssertOK().
		AssertInertia("Progress").
		AssertProp("trainingOverview.sessionsThisMonth", 2).
		AssertProp("trainingOverview.volumeThisMonthKg", "480.00").
		AssertProp("trainingOverview.calendar.days.0.isMatch", true).
		AssertProp("trainingOverview.calendar.days.1.isMatch", false).
		AssertProp("sessions.data.0.id", squatted.ID.String()).
		// The browser filters these, and offers their tags.
		AssertProp("exercises.0.displayName", "Floor press").
		AssertProp("exercises.1.tags.0.label", "Kojos")
	for _, query := range []string{"", "?tags=", "?tags=nonsense", "?tags[]=legs"} {
		client.ActingAs(&jonas).Get("/en/progress"+query).
			AssertOK().
			AssertProp("trainingOverview.volumeThisMonthKg", "880.00").
			AssertProp("trainingOverview.calendar.days.1.isMatch", true).
			AssertProp("sessions.data.0.id", pressed.ID.String())
	}
	homePage(client, jonas).AssertProp("trainingOverview.calendar.days.0.volumeKg", "480.00").
		AssertProp("trainingOverview.calendar.days.1.isMatch", true)
}
