// Package home serves Home, the first page after signing in (E07-T07): the
// active session or Start session, Up next, the last session, the pending rows and, for new
// users, the onboarding steps.
package home

import (
	"context"

	"go.laravel.com/inertia"
	"go.laravel.com/task"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/pagehead"
)

// Show loads Home's sections concurrently, one query each (the active and
// the next session share one), so the page is as slow as its slowest query and
// arrives with every section in its props: Home makes no requests of its
// own.
func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.home")

	userID := models.CurrentUser(r).ID
	var sessions actions.HomeSessions
	var lastSession *actions.SessionListItem
	var onboarding *actions.OnboardingProgress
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
	)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Home", inertia.Props{
		"activeSession":                 sessions.Active,
		"upNextSession":                 sessions.UpNext,
		"lastSession":                   lastSession,
		"pendingSessionInvitationCount": pendingSessionInvitationCount,
		"pendingBuddyRequestCount":      pendingBuddyRequestCount,
		"onboarding":                    onboarding,
	})
}
