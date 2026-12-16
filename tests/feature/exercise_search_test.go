package feature_test

import (
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

type exerciseRow struct {
	ID           uuid.UUID `json:"id"`
	Name         string    `json:"name"`
	DisplayName  string    `json:"displayName"`
	MachineID    *string   `json:"machineId"`
	MachineName  *string   `json:"machineName"`
	Tags         []tagRow  `json:"tags"`
	Score        float64   `json:"score"`
	IsExactMatch bool      `json:"isExactMatch"`
}

type tagRow struct {
	Slug  string `json:"slug"`
	Label string `json:"label"`
}

type exerciseListResult struct {
	OK   bool          `json:"ok"`
	Data []exerciseRow `json:"data"`
}

func searchExercises(t *testing.T, client *laraveltest.Client, user models.User, locale, query string) []exerciseRow {
	t.Helper()

	path := "/actions/exercises/search?" + url.Values{"q": {query}, "locale": {locale}}.Encode()
	return client.ActingAs(&user).GetJSON(path).AssertOK().JSON[exerciseListResult]().Data
}

func recentExercises(t *testing.T, client *laraveltest.Client, user models.User) []exerciseRow {
	t.Helper()

	return client.ActingAs(&user).GetJSON("/actions/exercises/recent?locale=en").AssertOK().JSON[exerciseListResult]().Data
}

type exerciseSuggestionsResult struct {
	OK   bool `json:"ok"`
	Data struct {
		Source    string        `json:"source"`
		Exercises []exerciseRow `json:"exercises"`
	} `json:"data"`
}

func exerciseSuggestions(t *testing.T, client *laraveltest.Client, user models.User, query string) exerciseSuggestionsResult {
	t.Helper()

	return client.ActingAs(&user).GetJSON("/actions/exercises/suggestions?" + query).AssertOK().JSON[exerciseSuggestionsResult]()
}

func displayNames(rows []exerciseRow) []string {
	names := make([]string, 0, len(rows))
	for _, row := range rows {
		names = append(names, row.DisplayName)
	}

	return names
}

func assertFinds(t *testing.T, rows []exerciseRow, displayName string) exerciseRow {
	t.Helper()

	index := slices.IndexFunc(rows, func(row exerciseRow) bool { return row.DisplayName == displayName })
	if index == -1 {
		t.Fatalf("%q is not among %q", displayName, displayNames(rows))
	}

	return rows[index]
}

// standInExerciseUsage puts a table behind the exercise_usage view, with the
// columns E08-T01's view over logged sets will have. The test's transaction
// rolls both back.
func standInExerciseUsage(t *testing.T, client *laraveltest.Client) {
	t.Helper()

	statements := []string{
		`create table exercise_usage_stand_in (
			user_id bigint not null references users on delete cascade,
			exercise_id uuid not null references exercises on delete cascade,
			used_at timestamp not null)`,
		"create or replace view exercise_usage as select user_id, exercise_id, used_at from exercise_usage_stand_in",
	}
	for _, statement := range statements {
		if _, err := db.Exec(client.Context(), statement); err != nil {
			t.Fatal(err)
		}
	}
}

func recordExerciseUse(t *testing.T, client *laraveltest.Client, user models.User, exerciseID uuid.UUID, usedAt time.Time) {
	t.Helper()

	_, err := db.Exec(client.Context(),
		"insert into exercise_usage_stand_in (user_id, exercise_id, used_at) values (?, ?, ?)", user.ID, exerciseID, usedAt)
	if err != nil {
		t.Fatal(err)
	}
}

func TestSearchFindsExercisesInBothLanguages(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	assertFinds(t, searchExercises(t, client, ruta, "lt", "spaud"), "Spaudimas gulint")
	assertFinds(t, searchExercises(t, client, ruta, "en", "bench"), "Bench press")
	// Either language's name finds the exercise, shown in the reader's.
	assertFinds(t, searchExercises(t, client, ruta, "en", "spaudimas gul"), "Bench press")
	assertFinds(t, searchExercises(t, client, ruta, "lt", "bench pr"), "Spaudimas gulint")
}

func TestSearchForgivesTyposCaseAndAccents(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	assertFinds(t, searchExercises(t, client, ruta, "en", "benhc"), "Bench press")
	assertFinds(t, searchExercises(t, client, ruta, "lt", "KRUTINES"), "Krūtinės spaudimas")
	assertFinds(t, searchExercises(t, client, ruta, "lt", "  virsutine   trauka "), "Viršutinė trauka")
	assertFinds(t, searchExercises(t, client, ruta, "en", "Šquat"), "Squat")
}

func TestSearchRanksExactThenPrefixThenTrigramThenDescription(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	description := "Carry a kettle in each hand."
	createExercise(t, client, ruta, "Kettle", nil)
	createExercise(t, client, ruta, "Kettlebell halo", nil)
	createExercise(t, client, ruta, "Heavy kettle carry", nil)
	createExercise(t, client, ruta, "Ketle hold", nil)
	if _, err := actions.CreateExercise(client.Context(), ruta.ID, actions.ExerciseFields{Name: "Farmer carry", Description: &description}); err != nil {
		t.Fatal(err)
	}
	createExercise(t, client, ruta, "Plank", nil)

	results := searchExercises(t, client, ruta, "en", "kettle")

	want := []string{"Kettle", "Kettlebell halo", "Heavy kettle carry", "Ketle hold", "Farmer carry"}
	if got := displayNames(results); !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
	if !results[0].IsExactMatch || slices.ContainsFunc(results[1:], func(row exerciseRow) bool { return row.IsExactMatch }) {
		t.Errorf("only the first result should be an exact match: %+v", results)
	}
	for i := 1; i < len(results); i++ {
		if results[i].Score >= results[i-1].Score {
			t.Errorf("score of %q (%v) is not below %q's (%v)", results[i].Name, results[i].Score, results[i-1].Name, results[i-1].Score)
		}
	}
}

func TestAnExactMatchIsAlwaysFirst(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	standInExerciseUsage(t, client)
	// Used recently, yet only a word prefix match of "squat".
	recordExerciseUse(t, client, ruta, seededExerciseID(t, client, "Front squat", "Barbell"), time.Now())

	for _, query := range []string{"squat", "Dip", "SPAUDIMAS GULINT", "pull-up", "Hack squat"} {
		results := searchExercises(t, client, ruta, "lt", query)
		if len(results) == 0 {
			t.Fatalf("%q found nothing", query)
		}
		first := results[0]
		if !first.IsExactMatch || !(strings.EqualFold(first.Name, query) || strings.EqualFold(first.DisplayName, query)) {
			t.Errorf("%q: first result is %q (%q), want the exact match", query, first.DisplayName, first.Name)
		}
		// Every exact match (Squat is on two machines) before anything else.
		lastExact := slices.IndexFunc(results, func(row exerciseRow) bool { return !row.IsExactMatch })
		if lastExact != -1 && slices.ContainsFunc(results[lastExact:], func(row exerciseRow) bool { return row.IsExactMatch }) {
			t.Errorf("%q: an exact match ranks after another result: %q", query, displayNames(results))
		}
	}
}

func TestSearchResultsCarryTheMachineAndTags(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	english := assertFinds(t, searchExercises(t, client, ruta, "en", "lat pulldown"), "Lat pulldown")
	if english.MachineName == nil || *english.MachineName == "" {
		t.Fatalf("no machine name: %+v", english)
	}
	if !slices.Contains(english.Tags, tagRow{Slug: "back", Label: "Back"}) {
		t.Errorf("tags %+v lack back", english.Tags)
	}

	lithuanian := assertFinds(t, searchExercises(t, client, ruta, "lt", "lat pulldown"), "Viršutinė trauka")
	if lithuanian.Name != "Lat pulldown" {
		t.Errorf("name is %q, want the original name", lithuanian.Name)
	}
	if !slices.ContainsFunc(lithuanian.Tags, func(tag tagRow) bool { return tag.Slug == "back" && tag.Label == "Nugara" }) {
		t.Errorf("tags %+v lack back in Lithuanian", lithuanian.Tags)
	}
}

func TestSearchFindsUserExercisesUnderTheirOwnName(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	smith, err := model.Query[models.Machine]().WhereEq("name", "Smith machine").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	createExercise(t, client, jonas, "Žąsies žingsnis", &smith)

	found := assertFinds(t, searchExercises(t, client, ruta, "en", "zasies"), "Žąsies žingsnis")
	if found.MachineName == nil || *found.MachineName != "Smith machine" {
		t.Errorf("machine is %v, want Smith machine", found.MachineName)
	}
	if len(found.Tags) != 0 {
		t.Errorf("tags are %+v, want none", found.Tags)
	}
}

func TestQueriesShorterThanTwoCharactersFindNothing(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	for _, query := range []string{"", "b", "  b  ", "%", "_"} {
		if results := searchExercises(t, client, ruta, "en", query); len(results) != 0 {
			t.Errorf("%q found %q", query, displayNames(results))
		}
	}
	// Wildcards are plain text.
	if results := searchExercises(t, client, ruta, "en", "%%"); len(results) != 0 {
		t.Errorf("%%%% found %q", displayNames(results))
	}
}

func TestSearchLimitsTheResults(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	asRuta := client.ActingAs(&ruta)

	asRuta.GetJSON("/actions/exercises/search?q=press&locale=en&limit=3").AssertOK().AssertJSONCount("data", 3)
	if got := len(searchExercises(t, client, ruta, "en", "pr")); got != actions.ExerciseSearchDefaultLimit {
		t.Errorf("got %d results, want the default %d", got, actions.ExerciseSearchDefaultLimit)
	}
	// An out-of-range limit falls back to the default.
	asRuta.GetJSON("/actions/exercises/search?q=pr&locale=en&limit=500").AssertJSONCount("data", actions.ExerciseSearchDefaultLimit)
}

func TestEqualScoresRankRecentlyUsedThenAlphabetically(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	standInExerciseUsage(t, client)
	barbellBench := seededExerciseID(t, client, "Bench press", "Barbell")
	smithBench := seededExerciseID(t, client, "Bench press", "Smith machine")

	// Both exact matches: alphabetical by machine, Barbell first.
	results := searchExercises(t, client, ruta, "en", "bench press")
	if results[0].ID != barbellBench || results[1].ID != smithBench {
		t.Fatalf("got %q, want the barbell then the Smith machine bench press", displayNames(results[:2]))
	}

	recordExerciseUse(t, client, ruta, barbellBench, time.Now().Add(-48*time.Hour))
	recordExerciseUse(t, client, ruta, smithBench, time.Now().Add(-time.Hour))
	// Someone else's use doesn't count for Rūta.
	recordExerciseUse(t, client, jonas, barbellBench, time.Now())

	results = searchExercises(t, client, ruta, "en", "bench press")
	if results[0].ID != smithBench || results[1].ID != barbellBench {
		t.Errorf("got %q, want Rūta's most recent bench press first", displayNames(results[:2]))
	}
	results = searchExercises(t, client, jonas, "en", "bench press")
	if results[0].ID != barbellBench {
		t.Errorf("got %q, want Jonas's barbell bench press first", displayNames(results[:2]))
	}
}

func TestRecentExercisesAreTheCallersNewestFirstWithoutDuplicates(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	standInExerciseUsage(t, client)
	squat := seededExerciseID(t, client, "Squat", "Barbell")
	deadlift := seededExerciseID(t, client, "Deadlift", "Barbell")
	curl := seededExerciseID(t, client, "Barbell curl", "Barbell")
	now := time.Now()
	recordExerciseUse(t, client, ruta, squat, now.Add(-72*time.Hour))
	recordExerciseUse(t, client, ruta, deadlift, now.Add(-48*time.Hour))
	recordExerciseUse(t, client, ruta, squat, now.Add(-time.Hour))
	recordExerciseUse(t, client, ruta, squat, now.Add(-2*time.Hour))
	recordExerciseUse(t, client, jonas, curl, now)

	recent := recentExercises(t, client, ruta)

	if len(recent) != 2 || recent[0].ID != squat || recent[1].ID != deadlift {
		t.Fatalf("got %q, want Squat then Deadlift", displayNames(recent))
	}
	if recent[0].MachineName == nil || len(recent[0].Tags) == 0 {
		t.Errorf("recent exercises lack machine or tags: %+v", recent[0])
	}
	if got := displayNames(recentExercises(t, client, jonas)); !slices.Equal(got, []string{"Barbell curl"}) {
		t.Errorf("Jonas's recent exercises are %q", got)
	}
	client.ActingAs(&ruta).GetJSON("/actions/exercises/recent?limit=1").AssertJSONCount("data", 1)
}

func TestNobodyHasRecentExercisesBeforeSessionsAreLogged(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	if recent := recentExercises(t, client, ruta); len(recent) != 0 {
		t.Errorf("got %q, want none", displayNames(recent))
	}
}

func TestExerciseSearchNeedsASignedInUser(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/actions/exercises/search?q=bench").AssertStatus(401)
	client.GetJSON("/actions/exercises/recent").AssertStatus(401)
	client.GetJSON("/actions/exercises/suggestions").AssertStatus(401)
}

// The picker searches on every keystroke, so with 10 000 exercises (and as
// many Lithuanian translations) the 95th percentile must stay under 100 ms.
func TestExerciseSearchIsFastWithTenThousandExercises(t *testing.T) {
	if testing.Short() {
		t.Skip("load test")
	}
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	seedManyExercises(t, client, ruta, 10_000)

	queries := []string{
		"bench", "benhc", "spaud", "spaudimas gulint", "squat", "sqaut", "pritup", "krutines", "deadlift",
		"dedlift", "lat pull", "trauka", "curl", "hantel", "row", "press", "variation", "ra", "bi", "zz",
	}
	const rounds = 10
	durations := make([]time.Duration, 0, len(queries)*rounds)
	for range rounds {
		for _, query := range queries {
			started := time.Now()
			if _, err := actions.SearchExercises(client.Context(), ruta.ID, "lt", query, actions.ExerciseSearchDefaultLimit); err != nil {
				t.Fatal(err)
			}
			durations = append(durations, time.Since(started))
		}
	}

	slices.Sort(durations)
	p50, p95 := durations[len(durations)/2], durations[len(durations)*95/100]
	t.Logf("%d searches: p50 %v, p95 %v, max %v", len(durations), p50, p95, durations[len(durations)-1])
	if p95 > 100*time.Millisecond {
		t.Errorf("p95 is %v, want under 100ms", p95)
	}
}

// seedManyExercises adds count exercises of owner named after the seeded
// ones ("Paused bench press 17"), each with a description and a Lithuanian
// name, and refreshes the planner's statistics.
func seedManyExercises(t *testing.T, client *laraveltest.Client, owner models.User, count int) {
	t.Helper()

	statements := []string{
		`with base as (
			select exercises.name, exercises.description, exercises.machine_id, translation.name as lithuanian_name,
				row_number() over (order by exercises.name, exercises.id) - 1 as position,
				count(*) over () as total
			from exercises
			join exercise_translations as translation on translation.exercise_id = exercises.id and translation.locale = 'lt'
			where exercises.created_by is null
		),
		generated as (
			select gen_random_uuid() as id, n, base.*
			from generate_series(1, ?) as n
			join base on base.position = n % base.total
		),
		inserted as (
			insert into exercises (id, name, description, machine_id, created_by, created_at, updated_at)
			select id,
				(array['Wide', 'Narrow', 'Paused', 'Tempo', 'Single-arm', 'Heavy', 'Light', 'Explosive'])[1 + n % 8]
					|| ' ' || lower(name) || ' ' || n,
				'Variation ' || n || ' of ' || lower(name) || '. ' || description,
				machine_id, ?, now(), now()
			from generated
		)
		insert into exercise_translations (exercise_id, locale, name)
		select id, 'lt', (array['Platus', 'Siauras', 'Lėtas', 'Sunkus'])[1 + n % 4] || ' ' || lower(lithuanian_name) || ' ' || n
		from generated`,
		// What autovacuum does to a live table, which it can't inside the
		// test's transaction: move the GIN indexes' pending inserts into the
		// index (each search would scan them otherwise) and gather statistics.
		`select gin_clean_pending_list(index_name::regclass) from unnest(array[
			'exercises_name_search_index', 'exercise_translations_name_search_index',
			'exercises_description_search_index', 'exercise_translations_description_search_index'
		]) as index_name`,
		"analyze exercises",
		"analyze exercise_translations",
	}
	bindings := [][]any{{count, owner.ID}, nil, nil, nil}
	for i, statement := range statements {
		if _, err := db.Exec(client.Context(), statement, bindings[i]...); err != nil {
			t.Fatal(err)
		}
	}

	if got := countRows(t, client, "select count(*) from exercises where created_by = ?", owner.ID); got != int64(count) {
		t.Fatalf("seeded %d exercises, want %d", got, count)
	}
}

func TestNewUsersAreSuggestedPopularSeededExercises(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	// A user's own exercise is never "popular", whatever its name.
	createExercise(t, client, ruta, "Bench press", nil)

	suggestions := exerciseSuggestions(t, client, ruta, "locale=en").Data

	want := []string{"Bench press", "Squat", "Deadlift", "Lat pulldown", "Overhead press", "Leg press", "Seated row", "Dumbbell curl"}
	if suggestions.Source != "popular" || !slices.Equal(displayNames(suggestions.Exercises), want) {
		t.Fatalf("got %s %q, want popular %q", suggestions.Source, displayNames(suggestions.Exercises), want)
	}
	first := suggestions.Exercises[0]
	if first.ID != seededExerciseID(t, client, "Bench press", "Barbell") || first.MachineName == nil || *first.MachineName != "Barbell" || len(first.Tags) == 0 {
		t.Errorf("the first suggestion is %+v, want the seeded barbell bench press with its tags", first)
	}

	lithuanian := exerciseSuggestions(t, client, ruta, "locale=lt&limit=3").Data
	if got := displayNames(lithuanian.Exercises); !slices.Equal(got, []string{"Spaudimas gulint", "Pritūpimai su štanga", "Mirties trauka"}) {
		t.Errorf("got %q in Lithuanian", got)
	}
}

func TestUsersWhoLoggedExercisesAreSuggestedTheirRecentOnes(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	standInExerciseUsage(t, client)
	curl := seededExerciseID(t, client, "Hammer curl", "Dumbbells")
	plank := createExercise(t, client, ruta, "Side plank", nil)
	now := time.Now()
	recordExerciseUse(t, client, ruta, curl, now.Add(-time.Hour))
	recordExerciseUse(t, client, ruta, plank.ID, now)

	suggestions := exerciseSuggestions(t, client, ruta, "locale=en").Data

	if suggestions.Source != "recent" || !slices.Equal(displayNames(suggestions.Exercises), []string{"Side plank", "Hammer curl"}) {
		t.Errorf("got %s %q, want recent Side plank, Hammer curl", suggestions.Source, displayNames(suggestions.Exercises))
	}
	if other := exerciseSuggestions(t, client, jonas, "locale=en").Data; other.Source != "popular" {
		t.Errorf("Jonas, who logged nothing, gets %s suggestions", other.Source)
	}
}
