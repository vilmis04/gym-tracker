import { router } from "@inertiajs/react";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { getLandingPath } from "@/lib/auth/auth-routes";

import { deleteAccount } from "../account-actions";
import { getAccountErrorKey } from "./account-error-key";

/**
 * Deletes the account (E10-T05) after a confirmation that asks to type a
 * word in the page's language, so no single press or keystroke does it.
 * Afterwards nobody is signed in and the landing page says what happened.
 */
export function DeleteAccountButton() {
  const translate = useTranslations("settings");
  const translateMessage = useTranslations();
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [typedWord, setTypedWord] = useState("");
  const [hasMismatch, setHasMismatch] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const wordInputRef = useRef<HTMLInputElement>(null);
  const word = translate("deleteAccountWord");

  const openDialog = () => {
    setTypedWord("");
    setHasMismatch(false);
    setIsOpen(true);
  };

  const checkWord = () => {
    const isMatch =
      typedWord.trim().toLocaleLowerCase(locale) ===
      word.toLocaleLowerCase(locale);
    setHasMismatch(!isMatch);
    if (!isMatch) wordInputRef.current?.focus();
    return isMatch;
  };

  const confirmDeletion = async () => {
    setIsDeleting(true);
    const result = await deleteAccount(typedWord);
    if (!result.ok) {
      setIsDeleting(false);
      showToast(
        translateMessage(
          getAccountErrorKey(result.error, "settings.deleteAccountFailed"),
        ),
      );
      return;
    }
    router.visit(getLandingPath(locale), {
      replace: true,
      onSuccess: () => showToast(translate("accountDeleted")),
    });
  };

  return (
    <>
      <Button
        variant="destructive"
        isLoading={isDeleting}
        loadingLabel={translate("deletingAccount")}
        onClick={openDialog}
      >
        <Trash2 aria-hidden="true" size={20} strokeWidth={1.5} />
        {translate("deleteAccount")}
      </Button>
      <ConfirmDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={translate("deleteAccountTitle")}
        description={translate("deleteAccountDescription")}
        confirmLabel={translate("deleteAccountConfirm")}
        canConfirm={checkWord}
        onConfirmed={() => void confirmDeletion()}
      >
        <p className="text-muted-foreground">
          {translate("deleteAccountShared")}
        </p>
        <FormField
          label={translate("deleteAccountWordLabel", { word })}
          error={
            hasMismatch
              ? translate("deleteAccountWordMismatch", { word })
              : null
          }
        >
          <Input
            ref={wordInputRef}
            value={typedWord}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => {
              setTypedWord(event.target.value);
              setHasMismatch(false);
            }}
          />
        </FormField>
      </ConfirmDialog>
    </>
  );
}
