package routes

import (
	"go.laravel.com/middleware"
	"go.laravel.com/rate"
)

// The rate limits (docs/security-review.md → Rate limits), each counted per
// signed-in user; sign-in, before there is a user, per address. They are far
// above what a person does and stop scripts: a limit a minute for bursts, one
// a day for patient ones. Over a limit, an endpoint answers TOO_MANY_REQUESTS.
var (
	// A search runs while typing, 200 ms after the last key.
	throttleUserSearch = middleware.ThrottlePerMinute(60).
				WithBucket("user-search").WithLimits(rate.PerDay(1000))
	throttleBuddyRequests = middleware.ThrottlePerMinute(10).
				WithBucket("buddy-requests").WithLimits(rate.PerDay(50))
	// Exercises and machines together: everyone sees them in the catalog.
	throttleCatalogWrites = middleware.ThrottlePerMinute(20).
				WithBucket("catalog-writes").WithLimits(rate.PerDay(200))
	// Creating a session and inviting to one both notify buddies.
	throttleSessionInvitations = middleware.ThrottlePerMinute(30).
					WithBucket("session-invitations").WithLimits(rate.PerDay(200))
	// Reads everything the user ever logged.
	throttleAccountExport = middleware.ThrottlePerMinute(5).
				WithBucket("account-export").WithLimits(rate.PerDay(20))
	// It succeeds once; the rest are mistyped words and retries.
	throttleAccountDeletion = middleware.ThrottlePerMinute(5).
				WithBucket("account-deletion").WithLimits(rate.PerDay(20))
	// A gym's Wi-Fi is one address, so this leaves room for a full class.
	throttleSignIn = middleware.ThrottlePerMinute(60).WithBucket("sign-in")
)
