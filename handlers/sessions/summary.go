package sessions

import (
	"errors"
	"net/http"
	"strconv"

	"go.laravel.com/inertia"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/pagehead"
)

// Summary is what one participant did in a session (E09-T02): the reader, or
// the one ?participant= names, so a summary can be shared and Back returns to
// the previous one. Only accepted participants read it, about one of them;
// for anyone else (an invitee too), and about anyone else, it doesn't exist.
func Summary(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}
	readerID := models.CurrentUser(r).ID
	participantID := readerID
	if requested := r.URL.Query().Get("participant"); requested != "" {
		participantID, err = strconv.ParseInt(requested, 10, 64)
		if err != nil {
			return web.Abort(http.StatusNotFound)
		}
	}

	locale := localization.Of(r)
	// One after the other: both refuse outsiders, and a refusal inside task.Run
	// would cancel the other's query, which closes its database connection.
	details, err := actions.FindSession(r, readerID, sessionID)
	if errors.Is(err, actions.ErrSessionNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	summary, err := actions.ViewSessionSummary(r, readerID, participantID, sessionID, locale)
	if errors.Is(err, actions.ErrSessionNotFound) ||
		errors.Is(err, actions.ErrNotSessionMember) ||
		errors.Is(err, actions.ErrParticipantNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	pagehead.Text(r, localization.Translate(r, "progress.summary")+": "+sessionTitle(r, details.GymSession))

	return inertia.Render("SessionSummary", inertia.Props{
		"session": details.VisibleTo(readerID),
		"summary": summary,
	})
}
