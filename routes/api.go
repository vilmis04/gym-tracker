package routes

import (
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"app/handlers/health"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/health", health.Show)
	route.Get("/health/queue", health.ShowQueue)
}
