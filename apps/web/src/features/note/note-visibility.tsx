import { LockSimpleIcon, LockSimpleOpenIcon } from "@phosphor-icons/react";

import { useSession } from "../../client/account.js";
import type { Note } from "../../client/api.js";
import { useNoteVisibility } from "../../client/queries.js";
import { IconButton } from "../ui/button.js";
import { useNotify } from "../ui/toasts.js";

export const NoteVisibility = ({ note }: { readonly note: Note }) => {
  const session = useSession();
  const change = useNoteVisibility();
  const notify = useNotify();

  if (note.ownerId === null || note.ownerId !== session.data?.id) {
    return null;
  }

  const isPrivate = note.visibility === "private";

  return (
    <IconButton
      aria-pressed={isPrivate}
      disabled={change.isPending}
      icon={
        isPrivate ? (
          <LockSimpleIcon size={20} weight="fill" />
        ) : (
          <LockSimpleOpenIcon size={20} />
        )
      }
      label={isPrivate ? "Only you can see this. Share it" : "Make private"}
      onClick={() => {
        change.mutate(
          { id: note.id, visibility: isPrivate ? "workspace" : "private" },
          {
            onError: (error) => {
              notify({ title: error.message });
            },
          }
        );
      }}
    />
  );
};
