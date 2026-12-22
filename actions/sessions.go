package actions

import (
	"context"
	"errors"
	"fmt"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"uuid"

	"app/events"
	"app/models"
)

var (
	// ErrSessionNotFound also answers users who may not see the session, so
	// nobody learns that someone else's session exists.
	ErrSessionNotFound          = errors.New("session not found")
	ErrNotSessionOwner          = errors.New("only the session's owner may do this")
	ErrNotSessionMember         = errors.New("only the session's accepted participants may do this")
	ErrInvalidSessionTransition = errors.New("invalid session status transition")
	// ErrSessionLocked is a completed session past its edit window (D7):
	// its details, participants and logged sets no longer change.
	ErrSessionLocked       = errors.New("the session is locked for editing")
	ErrSessionClosed       = errors.New("the session no longer takes this change")
	ErrInviteeNotBuddy     = errors.New("only buddies can be invited to a session")
	ErrInvitationNotFound  = errors.New("no pending session invitation")
	ErrOwnerCannotLeave    = errors.New("the owner can't leave or be removed from their session")
	ErrParticipantNotFound = errors.New("session participant not found")
)

// SQLSTATEs the session triggers raise (database/migrations, gym sessions).
const (
	invalidSessionTransitionState = "GS001"
	sessionEditWindowClosedState  = "GS002"
)

// SessionFields are what the owner sets on a session they create or edit.
// A blank title or location is stored as none.
type SessionFields struct {
	Title       *string
	Location    *string
	ScheduledAt time.Time
}

// SessionDetails is a session as its members and invitees see it, with every
// participant row (the owner first), so the owner sees who declined or left.
type SessionDetails struct {
	models.GymSession
	Participants []SessionParticipant `json:"participants"`
}

type SessionParticipant struct {
	User         BuddyUser              `json:"user"`
	Role         models.ParticipantRole `json:"role"`
	InviteStatus models.InviteStatus    `json:"inviteStatus"`
	RespondedAt  *time.Time             `json:"respondedAt"`
}

// InviteStatusOf is userID's status in the session, "" when they have no row.
func (details SessionDetails) InviteStatusOf(userID int64) models.InviteStatus {
	id := formatID(userID)
	for _, participant := range details.Participants {
		if participant.User.ID == id {
			return participant.InviteStatus
		}
	}

	return ""
}

// VisibleTo is the session as userID may see it: the owner sees every row
// with where each stands (E07-T04), everyone else only who is in or still
// invited, so a decline, leave or removal stays between that person and the
// owner.
func (details SessionDetails) VisibleTo(userID int64) SessionDetails {
	if details.IsOwnedBy(userID) {
		return details
	}

	participants := make([]SessionParticipant, 0, len(details.Participants))
	for _, participant := range details.Participants {
		if participant.InviteStatus == models.InviteInvited || participant.InviteStatus == models.InviteAccepted {
			participants = append(participants, participant)
		}
	}

	return SessionDetails{GymSession: details.GymSession, Participants: participants}
}

// CreateSession creates a session owned by ownerID, planned for later or
// active right away (any other status is ErrInvalidSessionTransition). The
// database adds the owner as an accepted participant and, for an active
// session, sets started_at.
func CreateSession(ctx context.Context, ownerID int64, fields SessionFields, status models.SessionStatus) (models.GymSession, error) {
	session := models.GymSession{
		OwnerID:     &ownerID,
		Title:       canonicalOptionalText(fields.Title),
		Location:    canonicalOptionalText(fields.Location),
		ScheduledAt: fields.ScheduledAt.UTC(),
		Status:      status,
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := model.Create(ctx, &session); err != nil {
			return err
		}

		return model.Refresh(ctx, &session)
	})
	if sqlState(err) == invalidSessionTransitionState {
		return models.GymSession{}, fmt.Errorf("%w: a session starts as planned or active, not %s", ErrInvalidSessionTransition, status)
	}
	if err != nil {
		return models.GymSession{}, err
	}

	return session, nil
}

// UpdateSessionDetails changes the title, location and time of a session;
// only its owner may, and only while it is editable (not cancelled:
// ErrSessionClosed; not locked: ErrSessionLocked). A zero ScheduledAt keeps
// the time; only a planned session can be moved to another time (once it
// started, its time is when it started: ErrSessionClosed).
func UpdateSessionDetails(ctx context.Context, userID int64, sessionID uuid.UUID, fields SessionFields) (models.GymSession, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (models.GymSession, error) {
		session, err := lockOwnSession(ctx, userID, sessionID)
		if err != nil {
			return models.GymSession{}, err
		}
		if err := ensureSessionEditable(ctx, session); err != nil {
			return models.GymSession{}, err
		}

		values := db.Values{
			"title":    canonicalOptionalText(fields.Title),
			"location": canonicalOptionalText(fields.Location),
		}
		if !fields.ScheduledAt.IsZero() {
			if session.Status != models.SessionPlanned {
				return models.GymSession{}, ErrSessionClosed
			}
			values["scheduled_at"] = fields.ScheduledAt.UTC()
		}
		if err := model.Update(ctx, &session, values); err != nil {
			return models.GymSession{}, err
		}

		return session, dispatchSessionChange(ctx, events.NewSessionChanged(sessionID, userID, events.SessionDetailsChanged))
	})
}

// ChangeSessionStatus starts, completes, reopens or cancels a session. Any
// member may start, complete and reopen it; only the owner cancels it. The
// database checks the transition (ErrInvalidSessionTransition), the reopen
// window (ErrSessionLocked) and sets started_at / completed_at. Asking for the
// status the session already has succeeds without a change, so two
// participants pressing Start at once both see it started.
func ChangeSessionStatus(ctx context.Context, userID int64, sessionID uuid.UUID, status models.SessionStatus) (models.GymSession, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (models.GymSession, error) {
		session, err := lockMemberSession(ctx, userID, sessionID)
		if err != nil {
			return models.GymSession{}, err
		}
		if status == models.SessionCancelled && !session.IsOwnedBy(userID) {
			return models.GymSession{}, ErrNotSessionOwner
		}
		if status == session.Status {
			return session, nil
		}

		previous := session.Status
		if err := model.Update(ctx, &session, db.Values{"status": status}); err != nil {
			return models.GymSession{}, statusChangeError(err, previous, status)
		}
		if err := model.Refresh(ctx, &session); err != nil {
			return models.GymSession{}, err
		}

		return session, dispatchSessionChange(ctx, events.NewSessionChanged(sessionID, userID, events.SessionDetailsChanged))
	})
}

// FindSession reads a session for userID, who must be an accepted participant
// or invited to it; anyone else gets ErrSessionNotFound. Membership doesn't
// depend on buddy connections, so removing a buddy changes nothing here.
func FindSession(ctx context.Context, userID int64, sessionID uuid.UUID) (SessionDetails, error) {
	session, err := model.Query[models.GymSession]().
		WhereEq("id", sessionID).
		WhereRaw(`exists (
			select 1 from session_participants
			where session_id = gym_sessions.id and user_id = ? and invite_status in ('invited', 'accepted')
		)`, userID).
		First(ctx)
	if db.IsNotFound(err) {
		return SessionDetails{}, ErrSessionNotFound
	}
	if err != nil {
		return SessionDetails{}, err
	}

	type row struct {
		UserID       int64      `db:"user_id"`
		Name         string     `db:"name"`
		AvatarURL    *string    `db:"avatar_url"`
		Role         string     `db:"role"`
		InviteStatus string     `db:"invite_status"`
		RespondedAt  *time.Time `db:"responded_at"`
	}

	rows, err := db.Select[row](ctx, `
		select participant.user_id, users.name, users.avatar_url, participant.role,
			participant.invite_status, participant.responded_at
		from session_participants as participant
		join users on users.id = participant.user_id
		where participant.session_id = ?
		order by participant.role = 'owner' desc, participant.created_at, participant.user_id`,
		sessionID)
	if err != nil {
		return SessionDetails{}, err
	}

	participants := make([]SessionParticipant, 0, len(rows))
	for _, found := range rows {
		participants = append(participants, SessionParticipant{
			User:         BuddyUser{ID: formatID(found.UserID), DisplayName: found.Name, AvatarURL: found.AvatarURL},
			Role:         models.ParticipantRole(found.Role),
			InviteStatus: models.InviteStatus(found.InviteStatus),
			RespondedAt:  found.RespondedAt,
		})
	}

	return SessionDetails{GymSession: session, Participants: participants}, nil
}

// InviteToSession invites inviteeID to a planned or active session of
// ownerID. Only buddies can be invited (checked here and only here: once
// invited, membership no longer depends on the buddy connection). Inviting
// someone already invited or in the session changes nothing; someone who
// declined, left or was removed is invited again.
func InviteToSession(ctx context.Context, ownerID int64, sessionID uuid.UUID, inviteeID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		session, err := lockOwnSession(ctx, ownerID, sessionID)
		if err != nil {
			return err
		}
		if !session.IsOpen() {
			return ErrSessionClosed
		}

		isBuddy, err := pairQuery(ownerID, inviteeID).WhereEq("status", models.BuddyAccepted).Exists(ctx)
		if err != nil {
			return err
		}
		if !isBuddy {
			return ErrInviteeNotBuddy
		}

		current, err := findInviteStatus(ctx, sessionID, inviteeID)
		if err != nil {
			return err
		}

		now := utcNow(ctx)
		switch current {
		case "":
			_, err = db.Exec(ctx, `insert into session_participants
				(session_id, user_id, role, invite_status, invited_by, created_at, updated_at)
				values (?, ?, ?, ?, ?, ?, ?)`,
				sessionID, inviteeID, models.RoleParticipant, models.InviteInvited, ownerID, now, now)
		case models.InviteInvited, models.InviteAccepted:
			return nil
		default:
			err = setInviteStatus(ctx, sessionID, inviteeID, models.InviteInvited, &ownerID)
		}
		if db.FailureOf(err) == db.ForeignKeyViolation {
			// Their account was deleted since the check above.
			return ErrInviteeNotBuddy
		}
		if err != nil {
			return err
		}

		return dispatchParticipantChange(ctx, sessionID, ownerID, inviteeID)
	})
}

// AcceptSessionInvitation makes userID a member of a session they were
// invited to, while it is planned or active.
func AcceptSessionInvitation(ctx context.Context, userID int64, sessionID uuid.UUID) error {
	return answerSessionInvitation(ctx, userID, sessionID, models.InviteAccepted)
}

// DeclineSessionInvitation turns down userID's invitation to a session.
func DeclineSessionInvitation(ctx context.Context, userID int64, sessionID uuid.UUID) error {
	return answerSessionInvitation(ctx, userID, sessionID, models.InviteDeclined)
}

// LeaveSession takes an accepted participant out of a session. The owner
// can't leave (they cancel the session instead), and nobody leaves a locked
// session (ErrSessionLocked): who trained in it is part of its history.
func LeaveSession(ctx context.Context, userID int64, sessionID uuid.UUID) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		session, err := lockMemberSession(ctx, userID, sessionID)
		if err != nil {
			return err
		}
		if session.IsOwnedBy(userID) {
			return ErrOwnerCannotLeave
		}
		// A cancelled session can still be left (it isn't locked, only closed).
		if session.Status == models.SessionCompleted {
			if err := ensureSessionEditable(ctx, session); err != nil {
				return err
			}
		}

		if err := setInviteStatus(ctx, sessionID, userID, models.InviteLeft, nil); err != nil {
			return err
		}

		return dispatchParticipantChange(ctx, sessionID, userID, userID)
	})
}

// RemoveSessionParticipant removes an invited or accepted participant from a
// session of ownerID (for an invitee, it withdraws the invitation), while the
// session is editable (ErrSessionClosed, ErrSessionLocked).
func RemoveSessionParticipant(ctx context.Context, ownerID int64, sessionID uuid.UUID, participantID int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		session, err := lockOwnSession(ctx, ownerID, sessionID)
		if err != nil {
			return err
		}
		if participantID == ownerID {
			return ErrOwnerCannotLeave
		}
		if err := ensureSessionEditable(ctx, session); err != nil {
			return err
		}

		current, err := findInviteStatus(ctx, sessionID, participantID)
		if err != nil {
			return err
		}
		if current != models.InviteInvited && current != models.InviteAccepted {
			return ErrParticipantNotFound
		}

		if err := setInviteStatus(ctx, sessionID, participantID, models.InviteRemoved, nil); err != nil {
			return err
		}

		return dispatchParticipantChange(ctx, sessionID, ownerID, participantID)
	})
}

func answerSessionInvitation(ctx context.Context, userID int64, sessionID uuid.UUID, answer models.InviteStatus) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		session, current, err := lockSessionFor(ctx, userID, sessionID)
		if err != nil {
			return err
		}
		if current != models.InviteInvited {
			return ErrInvitationNotFound
		}
		if answer == models.InviteAccepted && !session.IsOpen() {
			return ErrSessionClosed
		}

		if err := setInviteStatus(ctx, sessionID, userID, answer, nil); err != nil {
			return err
		}

		return dispatchParticipantChange(ctx, sessionID, userID, userID)
	})
}

func dispatchParticipantChange(ctx context.Context, sessionID uuid.UUID, actorID, participantID int64) error {
	return dispatchSessionChange(ctx, events.NewSessionChanged(sessionID, actorID, events.SessionParticipantsChanged).ForParticipant(participantID))
}

// lockSessionFor locks the session row, which every change of a session or
// its participants does first, so they happen one after another. The status
// is userID's invite status, "" when they have none; a user who can't see the
// session gets ErrSessionNotFound.
func lockSessionFor(ctx context.Context, userID int64, sessionID uuid.UUID) (models.GymSession, models.InviteStatus, error) {
	session, err := model.Query[models.GymSession]().WhereEq("id", sessionID).LockForUpdate().First(ctx)
	if db.IsNotFound(err) {
		return models.GymSession{}, "", ErrSessionNotFound
	}
	if err != nil {
		return models.GymSession{}, "", err
	}

	current, err := findInviteStatus(ctx, sessionID, userID)
	if err != nil {
		return models.GymSession{}, "", err
	}
	if current != models.InviteInvited && current != models.InviteAccepted {
		return models.GymSession{}, "", ErrSessionNotFound
	}

	return session, current, nil
}

func lockMemberSession(ctx context.Context, userID int64, sessionID uuid.UUID) (models.GymSession, error) {
	session, current, err := lockSessionFor(ctx, userID, sessionID)
	if err != nil {
		return models.GymSession{}, err
	}
	if current != models.InviteAccepted {
		return models.GymSession{}, ErrNotSessionMember
	}

	return session, nil
}

func lockOwnSession(ctx context.Context, userID int64, sessionID uuid.UUID) (models.GymSession, error) {
	session, err := lockMemberSession(ctx, userID, sessionID)
	if errors.Is(err, ErrNotSessionMember) {
		return models.GymSession{}, ErrNotSessionOwner
	}
	if err != nil {
		return models.GymSession{}, err
	}
	if !session.IsOwnedBy(userID) {
		return models.GymSession{}, ErrNotSessionOwner
	}

	return session, nil
}

// findInviteStatus locks userID's participant row; "" when there is none.
func findInviteStatus(ctx context.Context, sessionID uuid.UUID, userID int64) (models.InviteStatus, error) {
	statuses, err := db.Select[string](ctx,
		"select invite_status from session_participants where session_id = ? and user_id = ? for update",
		sessionID, userID)
	if err != nil || len(statuses) == 0 {
		return "", err
	}

	return models.InviteStatus(statuses[0]), nil
}

// setInviteStatus changes a participant row; the database sets responded_at
// and refuses changes outside the invitation lifecycle.
func setInviteStatus(ctx context.Context, sessionID uuid.UUID, userID int64, status models.InviteStatus, invitedBy *int64) error {
	_, err := db.Exec(ctx, `update session_participants
		set invite_status = ?, invited_by = coalesce(?, invited_by), updated_at = ?
		where session_id = ? and user_id = ?`,
		status, invitedBy, utcNow(ctx), sessionID, userID)

	return err
}

func statusChangeError(err error, from, to models.SessionStatus) error {
	switch sqlState(err) {
	case invalidSessionTransitionState:
		return fmt.Errorf("%w: %s → %s", ErrInvalidSessionTransition, from, to)
	case sessionEditWindowClosedState:
		return ErrSessionLocked
	default:
		return err
	}
}

func sqlState(err error) string {
	if queryErr, ok := errors.AsType[*db.QueryError](err); ok {
		return queryErr.Code
	}

	return ""
}

func utcNow(ctx context.Context) time.Time {
	return date.Now(ctx).UTC()
}
