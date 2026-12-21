// Package sessions serves the Sessions page (E07-T03), the new session form
// (E07-T02) with the endpoint that creates a session, the session page with
// the endpoints that change a session (E07-T05) and those that answer an
// invitation or leave a session (E07-T04).
package sessions

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/pagehead"
	"app/support/respond"
	"app/support/result"
)

// The form's limits, as the client's sessionFormSchema
// (resources/js/features/sessions/schemas.ts): keep both in step. Lengths
// count characters after trimming (TrimStrings, which also turns blank text
// into null).
const (
	titleMaxLength    = 80
	locationMaxLength = 80
	inviteeCountMax   = 100
)

// The Sessions page's tabs, as ?tab= holds them (Upcoming has none).
const (
	tabUpcoming    = "upcoming"
	tabInvitations = "invitations"
	tabHistory     = "history"
)

// Index is the Sessions page: Upcoming (active sessions pinned, then planned
// ones), Invitations (unanswered, with their count in the tab label) and the
// first page of History; <InfiniteScroll> requests the next History pages
// (only the history prop, ?cursor=). ?tab= picks the open tab; anything
// else opens Upcoming. Every tab's list comes with the page, so switching
// tabs needs no request.
func Index(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.sessions")

	tab := r.URL.Query().Get("tab")
	if tab != tabInvitations && tab != tabHistory {
		tab = tabUpcoming
	}
	userID := models.CurrentUser(r).ID

	return inertia.Render("Sessions", inertia.Props{
		"tab": tab,
		"upcoming": inertia.Lazy(func(ctx context.Context) ([]actions.SessionListItem, error) {
			return actions.ListUpcomingSessions(ctx, userID)
		}),
		"invitations": inertia.Lazy(func(ctx context.Context) ([]actions.SessionListItem, error) {
			return actions.ListSessionInvitations(ctx, userID)
		}),
		"history": inertia.Scroll(func(ctx context.Context) (any, error) {
			return actions.ListSessionHistory(ctx, userID, r.Page(actions.SessionHistoryPageSize))
		}),
	})
}

// New is the new session form: the user's buddies to invite (?buddy= picks
// one of them at the start, any other value is ignored), the locations they
// used last, and their active session, if any, to warn about.
func New(r *web.Request) *web.Response {
	pagehead.Title(r, "sessions.newSession")

	userID := models.CurrentUser(r).ID
	buddies, err := actions.ListBuddies(r, userID)
	if err != nil {
		return web.Fail(err)
	}
	locations, err := actions.ListRecentLocations(r, userID, actions.RecentLocationsLimit)
	if err != nil {
		return web.Fail(err)
	}
	activeSession, err := actions.FindActiveSession(r, userID)
	if err != nil {
		return web.Fail(err)
	}

	var preselectedBuddyID *string
	requested := r.URL.Query().Get("buddy")
	isBuddy := slices.ContainsFunc(buddies, func(buddy actions.Buddy) bool { return buddy.User.ID == requested })
	if isBuddy {
		preselectedBuddyID = &requested
	}

	return inertia.Render("SessionNew", inertia.Props{
		"buddies":            buddies,
		"preselectedBuddyId": preselectedBuddyID,
		"recentLocations":    locations,
		"activeSession":      activeSession,
	})
}

// sessionInput is the new session form. A missing scheduledAt means now.
type sessionInput struct {
	Status      models.SessionStatus `json:"status"`
	ScheduledAt *time.Time           `json:"scheduledAt"`
	Title       *string              `json:"title"`
	Location    *string              `json:"location"`
	BuddyIDs    []string             `json:"buddyIds"`
}

func (f *sessionInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Status, rule.Required, rule.In(models.SessionPlanned, models.SessionActive)),
		rule.Field(&f.Title, rule.Max(titleMaxLength)),
		rule.Field(&f.Location, rule.Max(locationMaxLength)),
		rule.Field(&f.BuddyIDs, rule.Max(inviteeCountMax)),
	)
}

// Store creates a session and invites the chosen buddies, answering the new
// session's id. **Start now** (active) always works, whatever the time;
// **Plan for later** (planned) needs a time in the future (VALIDATION).
// Someone who isn't the user's buddy (any more) is FORBIDDEN, and nothing
// is created.
func Store(r *web.Request) *web.Response {
	form, err := r.Validate[sessionInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	inviteeIDs, err := parseUserIDs(form.BuddyIDs)
	if err != nil {
		return result.Fail(result.Validation)
	}

	now := date.Now(r)
	scheduledAt := now
	if form.ScheduledAt != nil {
		scheduledAt = *form.ScheduledAt
	}
	if form.Status == models.SessionPlanned && !scheduledAt.After(now) {
		return result.Fail(result.Validation)
	}

	fields := actions.SessionFields{Title: form.Title, Location: form.Location, ScheduledAt: scheduledAt}
	session, err := actions.StartSession(r, models.CurrentUser(r).ID, fields, form.Status, inviteeIDs)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(map[string]string{"id": session.ID.String()})
}

// Show is a session's page for its members and invitees (anyone else gets
// 404), the hub of a workout (E07-T05). inviteStatus is the reader's own:
// "invited" (a read-only preview with Accept / Decline) or "accepted". Only
// the owner sees who declined, left or was removed, and gets the optional
// buddies and recentLocations props (partial reloads only). A completed
// session inside its edit window can be reopened (canReopen); past it, it is
// locked (isLocked, E07-T06): no more edits. A cancelled one is neither.
// loggedExercises is the session's exercises with what the members logged
// (E08-T02), in the session's order; reloads ask for it alone.
func Show(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	userID := models.CurrentUser(r).ID
	details, err := actions.FindSession(r, userID, sessionID)
	if errors.Is(err, actions.ErrSessionNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	isEditable, err := actions.IsSessionEditable(r, sessionID)
	if err != nil {
		return web.Fail(err)
	}
	isCompleted := details.Status == models.SessionCompleted
	locale := localization.Of(r)
	pagehead.Text(r, sessionTitle(r, details.GymSession))

	props := inertia.Props{
		"session":      details.VisibleTo(userID),
		"isOwner":      details.IsOwnedBy(userID),
		"inviteStatus": details.InviteStatusOf(userID),
		"canReopen":    isCompleted && isEditable,
		"isLocked":     isCompleted && !isEditable,
		// What the members logged (E08-T02); an invitee's preview has none.
		"loggedExercises": inertia.Lazy(func(ctx context.Context) ([]actions.SessionLogEntry, error) {
			if details.InviteStatusOf(userID) != models.InviteAccepted {
				return []actions.SessionLogEntry{}, nil
			}
			return actions.ViewSessionLog(ctx, userID, sessionID, locale)
		}),
	}
	if details.IsOwnedBy(userID) {
		// Only the owner's **Invite buddies** and **Edit details** sheets
		// need these; they ask for them when they open.
		props["buddies"] = inertia.Optional(func(ctx context.Context) ([]actions.Buddy, error) {
			return actions.ListBuddies(ctx, userID)
		})
		props["recentLocations"] = inertia.Optional(func(ctx context.Context) ([]string, error) {
			return actions.ListRecentLocations(ctx, userID, actions.RecentLocationsLimit)
		})
	}

	return inertia.Render("Session", props)
}

// sessionTitle is the session's title, else the generated one in the page's
// language for the weekday it's scheduled on, in the reader's time zone
// ("Tuesday session"), as the client's getSessionTitle() makes it.
func sessionTitle(r *web.Request, session models.GymSession) string {
	if session.Title != nil {
		return *session.Title
	}

	location, err := time.LoadLocation(localization.TimeZone(r))
	if err != nil {
		location = time.UTC
	}
	weekday := session.ScheduledAt.In(location).Weekday().String()

	return localization.Translate(r, "sessions.defaultTitle"+weekday)
}

func parseUserIDs(values []string) ([]int64, error) {
	ids := make([]int64, 0, len(values))
	for _, value := range values {
		id, err := strconv.ParseInt(value, 10, 64)
		if err != nil || id <= 0 {
			return nil, errors.New("invalid user id")
		}
		ids = append(ids, id)
	}

	return ids, nil
}
