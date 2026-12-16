package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/events"
	"app/models"
	"app/tests"
)

func createUser(client *laraveltest.Client, name string) models.User {
	return client.Create(factories.User, func(u *models.User) { u.Name = name })
}

func requestPath(user models.User) string {
	return fmt.Sprintf("/actions/buddies/requests/%d", user.ID)
}

func TestSendingABuddyRequest(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta Žemaitė"), createUser(client, "Jonas Jonaitis")
	broadcasts := broadcasttest.New(client)

	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).
		AssertOK().
		AssertExactJSON(map[string]any{"ok": true, "data": map[string]any{"status": "requested"}})

	client.AssertDatabaseHas("buddy_connections", db.Values{
		"requester_id": ruta.ID, "addressee_id": jonas.ID, "status": "pending",
	})
	broadcasts.AssertBroadcasted(func(_ events.BuddyConnectionChanged, b broadcasttest.Broadcast) bool {
		payload := b.Payload()
		return len(b.Channels) == 2 &&
			b.Channels[0] == broadcast.Private(fmt.Sprintf("users.%d", ruta.ID)) &&
			b.Channels[1] == broadcast.Private(fmt.Sprintf("users.%d", jonas.ID)) &&
			payload["requesterName"] == "Rūta Žemaitė" &&
			payload["status"] == "pending"
	})
}

func TestSendingAgainSaysItWasAlreadySent(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	asRuta := client.ActingAs(&ruta)

	asRuta.PostJSON(requestPath(jonas), nil).AssertOK()
	asRuta.PostJSON(requestPath(jonas), nil).AssertJSONPath("data.status", "already_requested")

	client.AssertDatabaseCount("buddy_connections", 1)
}

func TestRequestingSomeoneWhoAskedFirstMakesBuddies(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

	client.ActingAs(&jonas).PostJSON(requestPath(ruta), nil).AssertOK()
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertJSONPath("data.status", "became_buddies")
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertJSONPath("data.status", "already_buddies")

	client.AssertDatabaseHas("buddy_connections", db.Values{"requester_id": jonas.ID, "status": "accepted"})
}

func TestNobodyCanRequestThemselves(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	client.ActingAs(&ruta).PostJSON(requestPath(ruta), nil).
		AssertExactJSON(map[string]any{"ok": false, "error": "VALIDATION"})
}

func TestRequestingAnUnknownUserIsNotFound(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")

	client.ActingAs(&ruta).PostJSON("/actions/buddies/requests/999999", nil).
		AssertJSONPath("error", "NOT_FOUND")
}

func TestADeclinedRequesterWaitsBeforeAskingAgain(t *testing.T) {
	client := tests.New(t).FreezeSecond()
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()
	client.ActingAs(&jonas).PostJSON(requestPath(ruta)+"/decline", nil).AssertOK()

	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).
		AssertJSONPath("data.status", "cooldown").
		AssertJSONPath("data.allowedAt", client.Now().Add(models.DeclineCooldown).UTC().Format("2006-01-02T15:04:05Z07:00"))
	// The user who declined may ask the other way at any time.
	client.ActingAs(&jonas).PostJSON(requestPath(ruta), nil).AssertJSONPath("data.status", "requested")
}

func TestADeclinedRequesterMayAskAgainAfterTheCooldown(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()
	client.ActingAs(&jonas).PostJSON(requestPath(ruta)+"/decline", nil).AssertOK()

	client.Travel(models.DeclineCooldown + 1)

	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertJSONPath("data.status", "requested")
}

func TestOnlyTheAddresseeAnswersARequest(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()

	// Rūta can't accept her own request to Jonas.
	client.ActingAs(&ruta).PostJSON(requestPath(jonas)+"/accept", nil).AssertJSONPath("error", "NOT_FOUND")
	client.ActingAs(&jonas).PostJSON(requestPath(ruta)+"/accept", nil).AssertExactJSON(map[string]any{"ok": true, "data": nil})

	client.AssertDatabaseHas("buddy_connections", db.Values{"requester_id": ruta.ID, "status": "accepted"})
}

func TestCancellingARequest(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()

	client.ActingAs(&ruta).DeleteJSON(requestPath(jonas)).AssertJSONPath("ok", true)
	client.ActingAs(&ruta).DeleteJSON(requestPath(jonas)).AssertJSONPath("error", "NOT_FOUND")

	client.AssertDatabaseEmpty("buddy_connections")
}

func TestRemovingABuddy(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona")
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()
	client.ActingAs(&jonas).PostJSON(requestPath(ruta)+"/accept", nil).AssertOK()
	connectionID := client.ActingAs(&ruta).Get("/en/buddies").Prop[string]("buddies.0.connectionId")

	// Only the two buddies may end it; to anyone else it isn't there.
	client.ActingAs(&ona).DeleteJSON("/actions/buddies/"+connectionID).AssertJSONPath("ok", true)
	client.AssertDatabaseCount("buddy_connections", 1)

	client.ActingAs(&jonas).DeleteJSON("/actions/buddies/"+connectionID).AssertJSONPath("ok", true)
	client.AssertDatabaseEmpty("buddy_connections")
	// Removing it again is what the user asked for, too.
	client.ActingAs(&jonas).DeleteJSON("/actions/buddies/"+connectionID).AssertJSONPath("ok", true)
}

func TestTheBuddiesPageListsRequestsAndBuddies(t *testing.T) {
	client := tests.New(t)
	ruta, jonas, ona, petras := createUser(client, "Rūta"), createUser(client, "Jonas"), createUser(client, "Ona"), createUser(client, "Petras")
	client.ActingAs(&jonas).PostJSON(requestPath(ruta), nil).AssertOK()
	client.ActingAs(&ruta).PostJSON(requestPath(jonas), nil).AssertOK()
	client.ActingAs(&ona).PostJSON(requestPath(ruta), nil).AssertOK()
	client.ActingAs(&ruta).PostJSON(requestPath(petras), nil).AssertOK()

	client.ActingAs(&ruta).Get("/en/buddies").
		AssertOK().
		AssertInertia("Buddies").
		AssertProp("inviteCode", ruta.InviteCode).
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.Count("buddies", 1).
				First("buddies", func(buddy *webtest.JSON) { buddy.Equals("user.displayName", "Jonas").Etc() }).
				Count("incomingRequests", 1).
				First("incomingRequests", func(request *webtest.JSON) { request.Equals("user.displayName", "Ona").Etc() }).
				Count("outgoingRequests", 1).
				First("outgoingRequests", func(request *webtest.JSON) { request.Equals("user.displayName", "Petras").Etc() }).
				Etc()
		})
	client.ActingAs(&ruta).Get("/en/dashboard").AssertInertia("Home").AssertProp("pendingBuddyRequestCount", 1)
}

func TestSearchFindsPeopleByNameOrExactEmailWithTheirRelation(t *testing.T) {
	client := tests.New(t)
	ruta := createUser(client, "Rūta")
	jonas := client.Create(factories.User, func(u *models.User) { u.Name = "Jonas Žukauskas"; u.Email = "jonas@example.com" })
	client.ActingAs(&jonas).PostJSON(requestPath(ruta), nil).AssertOK()
	asRuta := client.ActingAs(&ruta)

	// A prefix of any word, accents ignored.
	asRuta.GetJSON("/actions/buddies/search?q=zuk").
		AssertJSON(map[string]any{"ok": true, "data": []any{map[string]any{"displayName": "Jonas Žukauskas", "relation": "pending_in"}}}).
		AssertJSONMissingPath("data.0.email")
	asRuta.GetJSON("/actions/buddies/search?q=JONAS@example.com").AssertJSONCount("data", 1)
	// Never a part of an email, never the user.
	asRuta.GetJSON("/actions/buddies/search?q=example").AssertJSONCount("data", 0)
	asRuta.GetJSON("/actions/buddies/search?q=r%C5%ABta").AssertJSONCount("data", 0)
	// Too short for a name.
	asRuta.GetJSON("/actions/buddies/search?q=jo").AssertJSONCount("data", 0)
}

func TestAnInviteLinkShowsTheInviter(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

	client.ActingAs(&jonas).Get("/lt/buddies/add/"+ruta.InviteCode).
		AssertOK().
		AssertInertia("BuddyInvite").
		AssertProp("invite.status", "found").
		AssertProp("invite.inviter.displayName", "Rūta").
		AssertProp("invite.inviter.relation", "none")
	client.ActingAs(&ruta).Get("/lt/buddies/add/"+ruta.InviteCode).AssertProp("invite.status", "own")
}

func TestARegeneratedInviteCodeRetiresTheOldLink(t *testing.T) {
	client := tests.New(t)
	ruta, jonas := createUser(client, "Rūta"), createUser(client, "Jonas")

	newCode := client.ActingAs(&ruta).PostJSON("/actions/buddies/invite-code", nil).AssertOK().JSON[struct {
		Data string `json:"data"`
	}]().Data

	if newCode == ruta.InviteCode {
		t.Fatalf("the invite code stayed %q", newCode)
	}
	client.ActingAs(&jonas).Get("/lt/buddies/add/"+ruta.InviteCode).AssertProp("invite.status", "invalid")
	client.ActingAs(&jonas).Get("/lt/buddies/add/"+newCode).AssertProp("invite.status", "found")
}

func TestBuddyActionsNeedASignedInUser(t *testing.T) {
	client := tests.New(t)

	client.PostJSON("/actions/buddies/requests/1", nil).AssertStatus(401)
	client.GetJSON("/actions/buddies/search?q=jonas").AssertStatus(401)
}
