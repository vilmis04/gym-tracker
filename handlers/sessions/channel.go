package sessions

import (
	"go.laravel.com/broadcast"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
)

// ChannelMember lets an accepted participant join {session}'s presence
// channel (events.SessionChannel, E08-T07); anyone else is refused, so they
// receive none of its changes. The others subscribed see only the member's
// id: the page already shows the participants' names and pictures.
func ChannelMember(r *web.Request, user *models.User) (*broadcast.Member, error) {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return nil, nil
	}
	isMember, err := actions.IsSessionMember(r, user.ID, sessionID)
	if err != nil || !isMember {
		return nil, err
	}

	return &broadcast.Member{ID: user.AuthIdentifier(), Info: map[string]any{"id": user.AuthIdentifier()}}, nil
}
