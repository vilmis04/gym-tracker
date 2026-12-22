package feature_test

import (
	"cmp"
	"fmt"
	"maps"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/bootstrap"
)

// Backup and restore for real (E10-T07): scripts/database run against
// Postgres as they do in the `db` container, with a database of their own,
// since pg_dump doesn't see the other tests' open transactions.

// backupDatabase is a database outside the tests' numbered copies.
type backupDatabase struct {
	url         *url.URL
	name        string
	directory   string
	environment []string
}

func newBackupDatabase(t *testing.T) backupDatabase {
	t.Helper()

	// The `db` container's tools and server have one version: a newer
	// pg_dump writes settings that Postgres 16 doesn't know.
	for _, tool := range []string{"pg_dump", "pg_restore", "psql"} {
		version, err := exec.Command(tool, "--version").Output()
		if err == nil && strings.Contains(string(version), " 16.") {
			continue
		}
		if os.Getenv("CI") != "" {
			t.Fatalf("needs %s of Postgres 16, got %q (%v)", tool, version, err)
		}
		t.Skipf("needs %s of Postgres 16, got %q", tool, version)
	}

	databaseURL, err := url.Parse(testDatabaseURL(t))
	if err != nil {
		t.Fatal(err)
	}
	password, _ := databaseURL.User.Password()
	database := backupDatabase{
		url:       databaseURL,
		name:      fmt.Sprintf("gym_tracker_backup_test_%d", os.Getpid()),
		directory: t.TempDir(),
	}
	database.url.Path = "/" + database.name
	database.environment = append(os.Environ(),
		"PGHOST="+databaseURL.Hostname(),
		"PGPORT="+cmp.Or(databaseURL.Port(), "5432"),
		"PGPASSWORD="+password,
		"POSTGRES_USER="+databaseURL.User.Username(),
		"POSTGRES_DB="+database.name,
		"BACKUP_DIRECTORY="+database.directory,
	)

	database.runSQL(t, "postgres", fmt.Sprintf("create database %q template template0", database.name))
	t.Cleanup(func() {
		names := database.runSQL(t, "postgres", fmt.Sprintf("select datname from pg_database where datname like '%s%%'", database.name))
		for _, name := range strings.Fields(names) {
			database.runSQL(t, "postgres", fmt.Sprintf("drop database %q with (force)", name))
		}
	})

	return database
}

func testDatabaseURL(t *testing.T) string {
	t.Helper()

	client := laraveltest.New(t, bootstrap.Options())

	return config.From(client.Context()).Database.URL
}

func (database backupDatabase) runSQL(t *testing.T, name, statement string) string {
	t.Helper()

	command := exec.Command("psql", "--username="+database.url.User.Username(), "--dbname="+name, "--no-psqlrc", "--tuples-only", "--no-align", "--command="+statement)
	command.Env = database.environment
	output, err := command.CombinedOutput()
	if err != nil {
		t.Fatalf("%s: %v\n%s", statement, err, output)
	}

	return string(output)
}

// runScript runs a script of scripts/database and answers what it printed.
func (database backupDatabase) runScript(t *testing.T, script string, arguments ...string) (string, error) {
	t.Helper()

	command := exec.Command("sh", append([]string{filepath.Join("..", "..", "scripts", "database", script)}, arguments...)...)
	command.Env = database.environment
	output, err := command.CombinedOutput()

	return string(output), err
}

func (database backupDatabase) mustRunScript(t *testing.T, script string, arguments ...string) string {
	t.Helper()

	output, err := database.runScript(t, script, arguments...)
	if err != nil {
		t.Fatalf("%s %v: %v\n%s", script, arguments, err, output)
	}

	return output
}

// connect is the app on the database called name.
func (database backupDatabase) connect(t *testing.T, name string) *laraveltest.Client {
	t.Helper()

	target := *database.url
	target.Path = "/" + name

	return laraveltest.New(t, bootstrap.Options(), laraveltest.Env(map[string]string{
		"APP_ENV":              "testing",
		"BROADCAST_CONNECTION": "discard",
		"CACHE_STORE":          "memory",
		"DATABASE_URL":         target.String(),
		"QUEUE_CONNECTION":     "sync",
		"SESSION_DRIVER":       "memory",
	}))
}

func (database backupDatabase) listDumps(t *testing.T) []string {
	t.Helper()

	files, err := os.ReadDir(database.directory)
	if err != nil {
		t.Fatal(err)
	}
	names := make([]string, 0, len(files))
	for _, file := range files {
		names = append(names, file.Name())
	}

	return names
}

func TestADumpRestoresToTheSameData(t *testing.T) {
	database := newBackupDatabase(t)
	client := database.connect(t, database.name)
	client.Command("migrate --force").AssertSuccessful()
	client.Command("db:seed catalog").AssertSuccessful()
	client.Command("db:seed demo").AssertSuccessful()
	ctx := client.Context()
	if _, err := db.Exec(ctx, "insert into failed_jobs (job_id, connection, queue, payload, error, failed_at) values ('failed', 'database', 'default', 'Jonas', '', now())"); err != nil {
		t.Fatal(err)
	}
	dumped := readTables(t, client)

	output := database.mustRunScript(t, "backup.sh")
	if dumps := database.listDumps(t); len(dumps) != 1 || !strings.HasSuffix(dumps[0], ".dump") || !strings.Contains(output, dumps[0]) {
		t.Fatalf("the backup left %v and said %q", dumps, output)
	}

	// After the dump: an account is deleted, another one made.
	users, err := db.Select[int64](ctx, "select id from users order by id")
	if err != nil {
		t.Fatal(err)
	}
	deletedID := users[0]
	client.Command(fmt.Sprintf("account:delete %d --force", deletedID)).AssertSuccessful()
	createUser(client, "Newcomer")
	current := readTables(t, client)

	output = database.mustRunScript(t, "restore.sh", "load")
	if want := fmt.Sprintf("Accounts deleted since the dump: %d \n", deletedID); !strings.Contains(output, want) {
		t.Errorf("the restore printed\n%s\nwant %q in it", output, want)
	}
	if !maps.Equal(readTables(t, client), current) {
		t.Error("loading a dump changed the running database")
	}
	restored := database.connect(t, database.name+"_restored")
	for table, rows := range readTables(t, restored) {
		if rows != dumped[table] {
			t.Errorf("%s isn't as it was dumped", table)
		}
	}
	if countRows(t, restored, "select count(*) from session_sets") == 0 {
		t.Error("the dump has no sets")
	}
	// Personal data that nobody needs back isn't in the dump.
	if countRows(t, client, "select count(*) from failed_jobs") != 1 || countRows(t, restored, "select count(*) from failed_jobs") != 0 {
		t.Error("failed jobs were dumped")
	}

	// As the runbook says: up to date, the account deleted again, then swapped.
	restored.Command("migrate --force").AssertSuccessful()
	restored.Command(fmt.Sprintf("account:delete %d --force", deletedID)).AssertSuccessful()
	database.mustRunScript(t, "restore.sh", "swap")

	swapped := database.connect(t, database.name)
	names, err := db.Select[string](swapped.Context(), "select name from users where id = ? or name = 'Newcomer'", deletedID)
	if err != nil {
		t.Fatal(err)
	}
	if len(names) != 0 || countRows(t, swapped, "select count(*) from users") != int64(len(users)-1) {
		t.Errorf("after the swap the database has %d users, among them %v", countRows(t, swapped, "select count(*) from users"), names)
	}
	// New rows continue after the restored ids.
	if newcomer := createUser(swapped, "Another"); newcomer.ID <= slices.Max(users) {
		t.Errorf("a new user got id %d again", newcomer.ID)
	}
	if replaced := database.runSQL(t, "postgres", fmt.Sprintf("select datname from pg_database where datname like '%s_replaced_%%' and datallowconn", database.name)); len(strings.Fields(replaced)) != 1 {
		t.Errorf("the replaced database isn't kept: %q", replaced)
	}
}

func TestAFailedBackupKeepsTheOldDumps(t *testing.T) {
	database := newBackupDatabase(t)
	writeOldDump := func(name string, age time.Duration) {
		t.Helper()

		path := filepath.Join(database.directory, name)
		if err := os.WriteFile(path, nil, 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(path, time.Now(), time.Now().Add(-age)); err != nil {
			t.Fatal(err)
		}
	}
	const day = 24 * time.Hour
	writeOldDump("gym_tracker-old.dump", 7*day+time.Hour)
	writeOldDump("gym_tracker-recent.dump", 7*day-time.Hour)
	writeOldDump("notes.txt", 30*day)

	broken := database
	broken.environment = append(slices.Clone(database.environment), "POSTGRES_DB=no_such_database")
	if output, err := broken.runScript(t, "backup.sh"); err == nil {
		t.Errorf("the backup of a missing database succeeded: %s", output)
	}
	if dumps := database.listDumps(t); len(dumps) != 3 {
		t.Errorf("a failed backup left %v", dumps)
	}

	output := database.mustRunScript(t, "backup.sh")
	if !strings.Contains(output, "Deleted "+database.directory+"/gym_tracker-old.dump") {
		t.Errorf("the backup printed %q", output)
	}
	dumps := database.listDumps(t)
	if len(dumps) != 3 || slices.Contains(dumps, "gym_tracker-old.dump") || !slices.Contains(dumps, "gym_tracker-recent.dump") || !slices.Contains(dumps, "notes.txt") {
		t.Errorf("the backup left %v", dumps)
	}
}

func TestTheRestoreScriptRefusesWhatItCannotDo(t *testing.T) {
	database := newBackupDatabase(t)

	for _, attempt := range []struct {
		arguments []string
		want      string
	}{
		{nil, "Usage:"},
		{[]string{"load"}, "no dump in"},
		{[]string{"load", "/no/such.dump"}, "no dump at /no/such.dump"},
		{[]string{"swap"}, "Run `load` first"},
		{[]string{"drop"}, "Run `load` first"},
	} {
		output, err := database.runScript(t, "restore.sh", attempt.arguments...)
		if err == nil || !strings.Contains(output, attempt.want) {
			t.Errorf("restore.sh %v: %v, %q; want %q", attempt.arguments, err, output, attempt.want)
		}
	}

	// Into a server without the app's tables yet, and dropped again.
	database.mustRunScript(t, "backup.sh")
	output := database.mustRunScript(t, "restore.sh", "load")
	if !strings.Contains(output, "can't tell which were deleted") {
		t.Errorf("the restore printed %q", output)
	}
	database.mustRunScript(t, "restore.sh", "drop")
	if left := database.runSQL(t, "postgres", fmt.Sprintf("select datname from pg_database where datname like '%s_%%'", database.name)); strings.TrimSpace(left) != "" {
		t.Errorf("the rehearsal left %q", left)
	}
}
