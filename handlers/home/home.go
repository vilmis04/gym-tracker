// Package home serves Home, the first page after signing in (E07-T07): the
// active session or Start session, Up next, the last session, the pending rows
// and, for new users, the onboarding steps; on desktop also the month's
// numbers, the activity heatmap and the week agenda (E09-T05). Once, after
// the second completed session, also the hint to install the app (E10-T06).
package home

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/inertia"
	"go.laravel.com/task"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/pagehead"
)

// agendaDayCount: the agenda covers today and the 6 days after it.
const agendaDayCount = 7

// Show loads Home's sections concurrently, one query each (the active and
// the next session share one), so the page is as slow as its slowest query and
// arrives with every section in its props: Home makes no requests of its
// own.
func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.home")

	user := models.CurrentUser(r)
	userID := user.ID
	timeZone := localization.Location(r)
	today := date.TodayIn(r, timeZone)
	var sessions actions.HomeSessions
	var lastSession *actions.SessionListItem
	var trainingOverview *actions.TrainingOverview
	var agenda []actions.SessionListItem
	var onboarding *actions.OnboardingProgress
	var isInstallHintDue bool
	var pendingSessionInvitationCount, pendingBuddyRequestCount int
	err := task.Run(r,
		func(ctx context.Context) (err error) {
			sessions, err = actions.FindHomeSessions(ctx, userID)
			return err
		},
		func(ctx context.Context) (err error) {
			lastSession, err = actions.FindLastCompletedSession(ctx, userID)
			return err
		},
		func(ctx context.Context) (err error) {
			trainingOverview, err = actions.ViewTrainingOverview(ctx, userID, timeZone, nil)
			return err
		},
		func(ctx context.Context) (err error) {
			agenda, err = actions.ListAgenda(ctx, userID, today.In(timeZone), today.AddDays(agendaDayCount).In(timeZone))
			return err
		},
		func(ctx context.Context) (err error) {
			pendingSessionInvitationCount, err = actions.CountPendingSessionInvitations(ctx, userID)
			return err
		},
		func(ctx context.Context) (err error) {
			pendingBuddyRequestCount, err = actions.CountIncomingBuddyRequests(ctx, userID)
			return err
		},
		func(ctx context.Context) (err error) {
			onboarding, err = actions.FindOnboardingProgress(ctx, userID)
			return err
		},
		func(ctx context.Context) (err error) {
			isInstallHintDue, err = actions.IsInstallHintDue(ctx, *user)
			return err
		},
	)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Home", inertia.Props{
		"activeSession":                 sessions.Active,
		"upNextSession":                 sessions.UpNext,
		"lastSession":                   lastSession,
		"trainingOverview":              trainingOverview,
		"agenda":                        agenda,
		"pendingSessionInvitationCount": pendingSessionInvitationCount,
		"pendingBuddyRequestCount":      pendingBuddyRequestCount,
		"onboarding":                    onboarding,
		"isInstallHintDue":              isInstallHintDue,
	})
}
