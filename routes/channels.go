package routes

import (
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/models"
)

func Channels(channel *routing.Channels) {
	// Each user hears about their own buddy connections (events.UserChannel).
	channel.Private("users.{user}", func(r *web.Request, user *models.User) (bool, error) {
		return user.AuthIdentifier() == r.PathValue("user"), nil
	})
}
