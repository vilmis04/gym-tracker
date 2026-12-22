// Package health answers uptime monitoring and the deploy workflow: public,
// and only "ok" or "unavailable", the reason being in the server's log. The
// containers' own health check is Laravel's /up, which asks nothing else, so
// that a database that is away for a moment doesn't take the app down too.
package health

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"go.laravel.com/web"

	"app/actions"
	"app/services"
)

// checkTimeout is well under the 10 s after which monitors give up.
const checkTimeout = 3 * time.Second

// Show reports the running release, and whether it reaches its database.
func Show(r *web.Request) *web.Response {
	ctx, cancel := context.WithTimeout(r.Context(), checkTimeout)
	defer cancel()

	body := map[string]string{"status": statusOK, "version": services.From(r).Version}
	if err := actions.CheckDatabase(ctx); err != nil {
		slog.ErrorContext(r, "Health check: the database doesn't answer", "error", err)
		body["status"] = statusUnavailable
	}

	return answer(body)
}

// ShowQueue reports whether queued jobs run, which live updates need.
func ShowQueue(r *web.Request) *web.Response {
	ctx, cancel := context.WithTimeout(r.Context(), checkTimeout)
	defer cancel()

	body := map[string]string{"status": statusOK}
	isStalled, err := actions.IsQueueStalled(ctx)
	switch {
	case err != nil:
		slog.ErrorContext(r, "Health check: the queue can't be read", "error", err)
		body["status"] = statusUnavailable
	case isStalled:
		slog.ErrorContext(r, "Health check: queued jobs don't run")
		body["status"] = statusUnavailable
	}

	return answer(body)
}

const (
	statusOK          = "ok"
	statusUnavailable = "unavailable"
)

func answer(body map[string]string) *web.Response {
	response := web.JSON(body).WithHeader("Cache-Control", "no-store")
	if body["status"] != statusOK {
		return response.WithStatus(http.StatusServiceUnavailable)
	}

	return response
}
