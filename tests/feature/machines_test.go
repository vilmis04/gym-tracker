package feature_test

import (
	"net/url"
	"slices"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"uuid"

	"app/actions"
	"app/models"
	"app/tests"
)

type machineRow struct {
	ID           uuid.UUID `json:"id"`
	Name         string    `json:"name"`
	DisplayName  string    `json:"displayName"`
	Score        float64   `json:"score"`
	IsExactMatch bool      `json:"isExactMatch"`
}

type machineListResult struct {
	OK   bool         `json:"ok"`
	Data []machineRow `json:"data"`
}

type machineChoiceResult struct {
	OK   bool `json:"ok"`
	Data struct {
		Machine   machineRow `json:"machine"`
		IsCreated bool       `json:"isCreated"`
	} `json:"data"`
}

type machineResult struct {
	OK   bool       `json:"ok"`
	Data machineRow `json:"data"`
}

func searchMachines(t *testing.T, client *laraveltest.Client, user models.User, locale, query string) []machineRow {
	t.Helper()

	path := "/actions/machines/search?" + url.Values{"q": {query}, "locale": {locale}}.Encode()
	return client.ActingAs(&user).GetJSON(path).AssertOK().JSON[machineListResult]().Data
}

func chooseMachine(t *testing.T, client *laraveltest.Client, user models.User, locale, name string) machineChoiceResult {
	t.Helper()

	return client.ActingAs(&user).PostJSON("/actions/machines?locale="+locale, map[string]any{"name": name}).
		AssertOK().JSON[machineChoiceResult]()
}

func renameMachinePath(machineID uuid.UUID) string {
	return "/actions/machines/" + machineID.String() + "?locale=en"
}

func machineDisplayNames(rows []machineRow) []string {
	names := make([]string, 0, len(rows))
	for _, row := range rows {
		names = append(names, row.DisplayName)
	}

	return names
}

func seededMachine(t *testing.T, client *laraveltest.Client, name string) models.Machine {
	t.Helper()

	machine, err := model.Query[models.Machine]().WhereEq("name", name).WhereNull("created_by").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return machine
}

func TestMachineSearchFindsMachinesInBothLanguages(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	cases := []struct{ locale, query, first string }{
		{"en", "smith", "Smith machine"},
		{"lt", "smith", "Smito treniruoklis"},
		{"en", "hantel", "Dumbbells"},
		{"lt", "hantel", "Hanteliai"},
		{"lt", "DUMBB", "Hanteliai"},
		{"en", "stanga", "Barbell"},
		{"en", "  lyninis   treniruoklis ", "Cable machine"},
		{"en", "smiht", "Smith machine"},
	}
	for _, test := range cases {
		rows := searchMachines(t, client, ruta, test.locale, test.query)
		if len(rows) == 0 || rows[0].DisplayName != test.first {
			t.Errorf("%s %q: got %q, want %q first", test.locale, test.query, machineDisplayNames(rows), test.first)
		}
	}

	if rows := searchMachines(t, client, ruta, "en", "s"); len(rows) != 0 {
		t.Errorf("a 1-character query found %q, want nothing", machineDisplayNames(rows))
	}
}

func TestMachineSearchRanksExactThenPrefixThenWordThenTypo(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	for _, name := range []string{"Heavy sled stand", "Sled", "Sledge rack", "Sleed hold", "Rowing machine"} {
		createMachine(t, client, ruta, name)
	}

	rows := searchMachines(t, client, ruta, "en", "sled")

	if got, want := machineDisplayNames(rows), []string{"Sled", "Sledge rack", "Heavy sled stand", "Sleed hold"}; !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
	for i, row := range rows {
		if row.IsExactMatch != (i == 0) {
			t.Errorf("%q isExactMatch = %v", row.DisplayName, row.IsExactMatch)
		}
		if i > 0 && row.Score >= rows[i-1].Score {
			t.Errorf("%q scores %v, not below %v", row.DisplayName, row.Score, rows[i-1].Score)
		}
	}
}

func TestMachineSearchSaysWhenATranslationIsExact(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	rows := searchMachines(t, client, ruta, "en", "hanteliai")

	if len(rows) == 0 || rows[0].DisplayName != "Dumbbells" || !rows[0].IsExactMatch {
		t.Fatalf("got %+v, want Dumbbells as an exact match", rows)
	}
}

func TestTheMachinePickerSuggestsTheMostUsedMachines(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	english := client.ActingAs(&ruta).GetJSON("/actions/machines/suggestions?locale=en").AssertOK().JSON[machineListResult]().Data
	if got, want := machineDisplayNames(english)[:3], []string{"Dumbbells", "Barbell", "Cable machine"}; !slices.Equal(got, want) {
		t.Fatalf("got %q first, want %q", got, want)
	}
	if len(english) != actions.MachineSuggestionsDefaultLimit {
		t.Fatalf("got %d suggestions, want %d", len(english), actions.MachineSuggestionsDefaultLimit)
	}

	lithuanian := client.ActingAs(&ruta).GetJSON("/actions/machines/suggestions?locale=lt&limit=2").AssertOK().JSON[machineListResult]().Data
	if got, want := machineDisplayNames(lithuanian), []string{"Hanteliai", "Štanga"}; !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestCreatingAMachineStoresItTrimmed(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	choice := chooseMachine(t, client, ruta, "en", "  Belt   squat  ")

	if !choice.Data.IsCreated || choice.Data.Machine.Name != "Belt squat" || choice.Data.Machine.DisplayName != "Belt squat" {
		t.Fatalf("got %+v, want a new Belt squat", choice.Data)
	}
	client.AssertDatabaseHas("machines", db.Values{"id": choice.Data.Machine.ID, "name": "Belt squat", "created_by": ruta.ID})
}

func TestCreatingAMachineThatExistsSelectsTheExistingOne(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	smith := seededMachine(t, client, "Smith machine")
	dumbbells := seededMachine(t, client, "Dumbbells")
	before := countCatalog(t, client).Machines

	cases := []struct {
		locale, name string
		id           uuid.UUID
		displayName  string
	}{
		{"en", "smith machine", smith.ID, "Smith machine"},
		{"en", " SMITH   Machine ", smith.ID, "Smith machine"},
		{"en", "Hanteliai", dumbbells.ID, "Dumbbells"},
		{"lt", "dumbbells", dumbbells.ID, "Hanteliai"},
		{"lt", "smito treniruoklis", smith.ID, "Smito treniruoklis"},
	}
	for _, test := range cases {
		choice := chooseMachine(t, client, ruta, test.locale, test.name)
		if choice.Data.IsCreated || choice.Data.Machine.ID != test.id || choice.Data.Machine.DisplayName != test.displayName {
			t.Errorf("%s %q: got %+v, want the existing %q", test.locale, test.name, choice.Data, test.displayName)
		}
	}

	beltSquat := chooseMachine(t, client, ruta, "en", "Belt squat").Data.Machine
	again := chooseMachine(t, client, jonas, "en", "belt squat")
	if again.Data.IsCreated || again.Data.Machine.ID != beltSquat.ID {
		t.Fatalf("got %+v, want Rūta's Belt squat", again.Data)
	}

	if after := countCatalog(t, client).Machines; after != before+1 {
		t.Fatalf("%d machines, want %d (only Belt squat added)", after, before+1)
	}
}

func TestMachineNamesHaveTwoToSixtyCharacters(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	asRuta := client.ActingAs(&ruta)
	machine := createMachine(t, client, ruta, "Belt squat")

	for _, body := range []map[string]any{{}, {"name": ""}, {"name": " a  "}, {"name": strings.Repeat("a", 61)}, {"name": 42}} {
		asRuta.PostJSON("/actions/machines", body).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
		asRuta.PatchJSON(renameMachinePath(machine.ID), body).AssertStatus(422).AssertJSONPath("error", "VALIDATION")
	}

	longest := strings.Repeat("ą", 60)
	if choice := chooseMachine(t, client, ruta, "en", longest); !choice.Data.IsCreated {
		t.Fatalf("a 60-character name wasn't created: %+v", choice.Data)
	}
	if choice := chooseMachine(t, client, ruta, "en", "TB"); !choice.Data.IsCreated {
		t.Fatalf("a 2-character name wasn't created: %+v", choice.Data)
	}
}

func TestOnlyTheCreatorRenamesAMachine(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	machine := createMachine(t, client, ruta, "Belt squat machine")
	smith := seededMachine(t, client, "Smith machine")

	client.ActingAs(&jonas).PatchJSON(renameMachinePath(machine.ID), map[string]any{"name": "Renamed"}).
		AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.ActingAs(&ruta).PatchJSON(renameMachinePath(smith.ID), map[string]any{"name": "My Smith"}).
		AssertStatus(403).AssertJSONPath("error", "FORBIDDEN")
	client.ActingAs(&ruta).PatchJSON(renameMachinePath(uuid.New()), map[string]any{"name": "Renamed"}).
		AssertStatus(404).AssertJSONPath("error", "NOT_FOUND")
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID, "name": "Belt squat machine"})
	client.AssertDatabaseHas("machines", db.Values{"id": smith.ID, "name": "Smith machine"})

	renamed := client.ActingAs(&ruta).PatchJSON(renameMachinePath(machine.ID), map[string]any{"name": "  Belt   squat "}).
		AssertOK().JSON[machineResult]().Data
	if renamed.ID != machine.ID || renamed.Name != "Belt squat" || renamed.DisplayName != "Belt squat" {
		t.Fatalf("got %+v, want Belt squat", renamed)
	}
	client.ActingAs(&ruta).PatchJSON(renameMachinePath(machine.ID), map[string]any{"name": "BELT SQUAT"}).AssertOK()
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID, "name": "BELT SQUAT"})
}

func TestRenamingAMachineToAnotherMachinesNameConflicts(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")
	machine := createMachine(t, client, ruta, "Belt squat")

	for _, name := range []string{"smith machine", "Hanteliai", "Smito  treniruoklis"} {
		client.ActingAs(&ruta).PatchJSON(renameMachinePath(machine.ID), map[string]any{"name": name}).
			AssertStatus(409).AssertJSONPath("error", "CONFLICT")
	}
	client.AssertDatabaseHas("machines", db.Values{"id": machine.ID, "name": "Belt squat"})
}

func TestATranslationCountsAsAMachinesName(t *testing.T) {
	client := tests.New(t).Seed("catalog")
	ruta := createUser(client, "Rūta")

	_, err := actions.CreateMachine(client.Context(), ruta.ID, "hanteliai")
	assertError(t, err, actions.ErrDuplicateMachine)
}

func TestMachineEndpointsNeedASignedInUser(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/actions/machines/search?q=smith").AssertStatus(401)
	client.GetJSON("/actions/machines/suggestions").AssertStatus(401)
	client.PostJSON("/actions/machines", map[string]any{"name": "Sled"}).AssertStatus(401)
	client.PatchJSON(renameMachinePath(uuid.New()), map[string]any{"name": "Sled"}).AssertStatus(401)
}
