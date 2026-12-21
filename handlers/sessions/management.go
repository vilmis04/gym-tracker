package sessions

import (
	"strconv"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/respond"
	"app/support/result"
)

// detailsInput is the owner's **Edit details** form: the whole title and
// location (blank clears them), and a new time for a planned session only
// (missing: unchanged).
type detailsInput struct {
	Title       *string    `json:"title"`
	Location    *string    `json:"location"`
	ScheduledAt *time.Time `json:"scheduledAt"`
}

func (f *detailsInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Max(titleMaxLength)),
		rule.Field(&f.Location, rule.Max(locationMaxLength)),
	)
}

// Update saves the owner's edit of {session}'s details (E07-T05). A new
// time must be in the future (VALIDATION) and is only for a planned session
// (CONFLICT, as is editing a cancelled one); anyone but the owner is
// FORBIDDEN.
func Update(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[detailsInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}

	fields := actions.SessionFields{Title: form.Title, Location: form.Location}
	if form.ScheduledAt != nil {
		if !form.ScheduledAt.After(date.Now(r)) {
			return result.Fail(result.Validation)
		}
		fields.ScheduledAt = *form.ScheduledAt
	}
	if _, err := actions.UpdateSessionDetails(r, models.CurrentUser(r).ID, sessionID, fields); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// statusInput is **Start** (active), **Complete** (completed), **Reopen**
// (active again) or **Cancel session** (cancelled).
type statusInput struct {
	Status models.SessionStatus `json:"status"`
}

func (f *statusInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Status, rule.Required, rule.In(models.SessionActive, models.SessionCompleted, models.SessionCancelled)),
	)
}

// ChangeStatus moves {session} to the status asked for (E07-T05). Any
// member starts, completes and reopens it; only the owner cancels it
// (FORBIDDEN). The status it already has succeeds without a change (two
// members pressing **Start** together); a change the lifecycle doesn't
// allow is CONFLICT, and so, until E07-T06 adds LOCKED, is reopening after
// the edit window.
func ChangeStatus(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[statusInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	if _, err := actions.ChangeSessionStatus(r, models.CurrentUser(r).ID, sessionID, form.Status); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// inviteInput is **Invite buddies**: the buddies chosen.
type inviteInput struct {
	BuddyIDs []string `json:"buddyIds"`
}

func (f *inviteInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.BuddyIDs, rule.Required, rule.Min(1), rule.Max(inviteeCountMax)),
	)
}

// Invite invites more buddies to the owner's planned or active {session}
// (E07-T05), all or nothing: someone who isn't the owner's buddy is
// FORBIDDEN, a session that ended or was cancelled CONFLICT.
func Invite(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[inviteInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	inviteeIDs, err := parseUserIDs(form.BuddyIDs)
	if err != nil {
		return result.Fail(result.Validation)
	}
	if err := actions.InviteBuddiesToSession(r, models.CurrentUser(r).ID, sessionID, inviteeIDs); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// RemoveParticipant takes {user} out of the owner's {session} (E07-T05): a
// participant loses access, an invitee's invitation is withdrawn. Sets they
// logged stay theirs. Someone not in or invited is NOT_FOUND; the owner
// themselves CONFLICT.
func RemoveParticipant(r *web.Request) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	participantID, err := strconv.ParseInt(r.PathValue("user"), 10, 64)
	if err != nil {
		return result.Fail(result.NotFound)
	}
	if err := actions.RemoveSessionParticipant(r, models.CurrentUser(r).ID, sessionID, participantID); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}
