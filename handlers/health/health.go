// Package health answers /api/health for Docker's HEALTHCHECK, Coolify and
// uptime monitoring: public, touches no database, and says which release
// runs. Laravel's own /up stays available as well.
package health

import (
	"go.laravel.com/web"

	"app/services"
)

func Show(r *web.Request) *web.Response {
	return web.JSON(map[string]string{"status": "ok", "version": services.From(r).Version}).
		WithHeader("Cache-Control", "no-store")
}
