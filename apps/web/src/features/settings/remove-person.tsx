import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useState } from "react";

import { useRemovePerson } from "../../client/account.js";
import type { Person } from "../../client/api.js";
import { t } from "../../client/i18n/messages.js";
import { Button } from "../ui/button.js";

import styles from "../ui/dialog.module.css";

export const RemovePerson = ({ person }: { readonly person: Person }) => {
  const [open, setOpen] = useState(false);
  const remove = useRemovePerson();

  return (
    <AlertDialog.Root
      onOpenChange={(next) => {
        if (!remove.isPending) {
          setOpen(next);
          remove.reset();
        }
      }}
      open={open}
    >
      <AlertDialog.Trigger
        render={
          <Button size="small" tone="danger">
            {t.settings.remove}
          </Button>
        }
      />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={styles.backdrop} />
        <AlertDialog.Viewport className={styles.viewport}>
          <AlertDialog.Popup className={styles.popup}>
            <AlertDialog.Title className={styles.title}>
              {t.settings.removeTitle(person.name)}
            </AlertDialog.Title>
            <AlertDialog.Description className={styles.description}>
              {t.settings.removeConsequences}
            </AlertDialog.Description>
            {remove.error === null ? null : (
              <p className={styles.error} role="alert">
                {remove.error.message}
              </p>
            )}
            <div className={styles.actions}>
              <AlertDialog.Close
                render={<Button disabled={remove.isPending} tone="outline" />}
              >
                {t.common.cancel}
              </AlertDialog.Close>
              <Button
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(person.id, {
                    onSuccess: () => {
                      setOpen(false);
                    },
                  });
                }}
                tone="danger"
              >
                {remove.isPending ? t.settings.removing : t.settings.remove}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
};
