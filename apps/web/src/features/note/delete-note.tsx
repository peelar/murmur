import { AlertDialog } from "@base-ui/react/alert-dialog";
import { TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";

import { useDeleteNote } from "../../client/queries.js";
import { Button, IconButton } from "../ui/button.js";

import styles from "./delete-note.module.css";

export interface DeleteNoteProps {
  readonly noteId: string;
  readonly onDeleted: () => void;
}

export const DeleteNote = ({ noteId, onDeleted }: DeleteNoteProps) => {
  const [open, setOpen] = useState(false);
  const remove = useDeleteNote();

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
          <IconButton icon={<TrashIcon size={20} />} label="Delete note" />
        }
      />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={styles.backdrop} />
        <AlertDialog.Viewport className={styles.viewport}>
          <AlertDialog.Popup className={styles.popup}>
            <AlertDialog.Title className={styles.title}>
              Delete this note?
            </AlertDialog.Title>
            <AlertDialog.Description className={styles.description}>
              Its recording and transcript are removed for good.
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
                Cancel
              </AlertDialog.Close>
              <Button
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(noteId, {
                    onSuccess: () => {
                      setOpen(false);
                      onDeleted();
                    },
                  });
                }}
                tone="danger"
              >
                {remove.isPending ? "Deleting" : "Delete"}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
};
