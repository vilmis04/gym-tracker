package routes

import (
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/sessions"
	"app/models"
)

func Channels(channel *routing.Channels) {
	// Each user hears about their own buddy connections (events.UserChannel).
	channel.Private("users.{user}", func(r *web.Request, user *models.User) (bool, error) {
		return user.AuthIdentifier() == r.PathValue("user"), nil
	})
	// A session's changes and who has it open (events.SessionChannel), for
	// its accepted members only (E08-T07).
	channel.Presence("sessions.{session}", sessions.ChannelMember)
}
