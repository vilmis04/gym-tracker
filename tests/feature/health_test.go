package feature_test

import (
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/bootstrap"
	"app/tests"
)

func TestTheHealthCheckReportsTheVersion(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_VERSION": "abc1234"}))

	client.GetJSON("/api/health").
		AssertOK().
		AssertExactJSON(map[string]any{"status": "ok", "version": "abc1234"}).
		AssertHeader("Cache-Control", "no-store")
}

func TestTheHealthChecksNoticeADeadDatabase(t *testing.T) {
	client := laraveltest.New(t, bootstrap.Options(), laraveltest.Env(map[string]string{
		"APP_ENV":     "testing",
		"APP_VERSION": "abc1234",
		// Nothing listens on port 1.
		"DATABASE_URL": "postgres://secret-user:secret-password@127.0.0.1:1/gone?connect_timeout=1",
	}))

	client.GetJSON("/api/health").
		AssertStatus(503).
		AssertExactJSON(map[string]any{"status": "unavailable", "version": "abc1234"}).
		AssertHeader("Cache-Control", "no-store")
	client.GetJSON("/api/health/queue").
		AssertStatus(503).
		AssertExactJSON(map[string]any{"status": "unavailable"})
	// The container stays healthy: restarting it wouldn't bring the database back.
	client.Get("/up").AssertOK()
}

func TestTheQueueHealthCheckNoticesJobsThatNobodyRuns(t *testing.T) {
	client := tests.New(t)
	now := time.Now().UTC()
	assertQueueStatus := func(name string, want int, job db.Values) {
		t.Helper()

		if _, err := db.Exec(client.Context(), "delete from jobs"); err != nil {
			t.Fatal(err)
		}
		if job != nil {
			job["queue"], job["payload"], job["attempts"], job["created_at"] = "default", "{}", 0, now.Add(-time.Hour)
			if err := db.Table("jobs").Insert(client.Context(), job); err != nil {
				t.Fatal(err)
			}
		}
		if response := client.GetJSON("/api/health/queue"); response.Status != want {
			t.Errorf("%s: the check answers %d, want %d", name, response.Status, want)
		}
	}

	assertQueueStatus("no jobs", 200, nil)
	assertQueueStatus("just queued", 200, db.Values{"available_at": now.Add(-time.Second)})
	assertQueueStatus("waiting for its retry", 200, db.Values{"available_at": now.Add(time.Minute)})
	assertQueueStatus("a long one is running", 200, db.Values{"available_at": now.Add(-10 * time.Minute), "reserved_at": now.Add(-30 * time.Second)})
	assertQueueStatus("waiting for a worker", 503, db.Values{"available_at": now.Add(-3 * time.Minute)})
	assertQueueStatus("its worker died", 503, db.Values{"available_at": now.Add(-10 * time.Minute), "reserved_at": now.Add(-5 * time.Minute)})
}
