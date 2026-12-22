import { type FormEvent, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";

import { renameMachine } from "../machine-actions";
import { machineNameSchema } from "../schemas";

import type {
  RenameMachineDialogProps,
  RenameMachineFormProps,
} from "./rename-machine-dialog.types";

/**
 * "Rename machine" (E06-T06) for a machine the user created, opened by its
 * owner (the library page, E06-T07): the name (2–60 characters), **Cancel**
 * and **Save**. Errors show under the field: the length (checked before
 * sending), a name another machine has in any language, or someone else's
 * machine. A toast confirms the new name.
 */
export function RenameMachineDialog({
  machine,
  isOpen,
  onOpenChange,
  onRenamed,
}: RenameMachineDialogProps) {
  const translate = useTranslations("exercises");

  const finishRenaming = (renamed: RenameMachineFormProps["machine"]) => {
    onOpenChange(false);
    showToast(translate("machineRenamed", { name: renamed.displayName }));
    onRenamed(renamed);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{translate("renameMachineTitle")}</DialogTitle>
        </DialogHeader>
        {/* Mounted with the dialog, so each opening starts from the name. */}
        <RenameMachineForm machine={machine} onRenamed={finishRenaming} />
      </DialogContent>
    </Dialog>
  );
}

const RenameMachineForm = ({ machine, onRenamed }: RenameMachineFormProps) => {
  const translate = useTranslations("exercises");
  const translateError = useTranslations();
  const locale = useLocale();
  const [name, setName] = useState(machine.name);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!machineNameSchema.safeParse(name).success) {
      setErrorCode("VALIDATION");
      return;
    }
    setIsSaving(true);
    const result = await renameMachine({
      machineId: machine.id,
      name,
      locale,
    });
    setIsSaving(false);
    if (!result.ok) {
      setErrorCode(result.error);
      return;
    }
    onRenamed(result.data);
  };

  const changeName = (nextName: string) => {
    setName(nextName);
    setErrorCode(null);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void save(event)}
      className="flex flex-col gap-6"
    >
      <FormField
        label={translate("machineNameLabel")}
        error={
          errorCode === null
            ? null
            : translateError(RENAME_ERROR_MESSAGE_KEYS[errorCode])
        }
      >
        <Input
          value={name}
          onChange={(event) => changeName(event.target.value)}
          // The dialog focuses its first field when it opens.
          autoComplete="off"
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">{translate("cancel")}</Button>
        </DialogClose>
        <Button type="submit" isLoading={isSaving}>
          {translate("save")}
        </Button>
      </DialogFooter>
    </form>
  );
};

const RENAME_ERROR_MESSAGE_KEYS = {
  VALIDATION: "exercises.machineNameLength",
  CONFLICT: "exercises.machineNameTaken",
  FORBIDDEN: "exercises.machineRenameForbidden",
  UNAUTHORIZED: "exercises.machineRenameFailed",
  NOT_FOUND: "exercises.machineRenameFailed",
  LOCKED: "exercises.machineRenameFailed",
  TOO_MANY_REQUESTS: errorMessageKey.TOO_MANY_REQUESTS,
  UNKNOWN: "exercises.machineRenameFailed",
} as const satisfies Record<ErrorCode, string>;
