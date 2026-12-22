package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/tests"
)

func TestTheOperatorDeletesAccountsByID(t *testing.T) {
	client := tests.New(t)
	jonas, ruta, ona := createUser(client, "Jonas"), createUser(client, "Rūta"), createUser(client, "Ona")
	command := fmt.Sprintf("account:delete %d %d", jonas.ID, ruta.ID)
	question := "Delete 2 accounts for good?"

	client.Command(command, laraveltest.Answer(question, "no")).AssertExitCode(1).AssertErrorOutputContains("Nothing was deleted.")
	// Nobody to ask: not deleting is the default.
	client.Command(command).AssertExitCode(1)
	// One wrong id stops all of it.
	client.Command(fmt.Sprintf("account:delete %d 999999 --force", jonas.ID)).AssertFailed().AssertErrorOutputContains("there are no users [999999]")
	client.Command("account:delete jonas --force").AssertFailed().AssertErrorOutputContains(`"jonas" isn't a user id`)
	client.AssertDatabaseHas("users", db.Values{"id": jonas.ID})

	client.Command(command, laraveltest.Answer(question, "yes")).AssertSuccessful()
	client.AssertDatabaseMissing("users", db.Values{"id": jonas.ID})
	client.AssertDatabaseMissing("users", db.Values{"id": ruta.ID})
	client.AssertDatabaseHas("users", db.Values{"id": ona.ID})
}
