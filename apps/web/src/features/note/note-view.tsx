import {
  ArrowLeftIcon,
  CaretLeftIcon,
  CaretRightIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";

import type { Note } from "../../client/api.js";
import { usePlayback } from "../../client/playback.js";
import {
  isSettled,
  useNote,
  useTaxonomy,
  useVault,
} from "../../client/queries.js";
import { headingOf, paragraphsOf, progressLabel } from "../lib/notes.js";
import { buildTags, relatedNotes } from "../lib/tags.js";
import type { TagInfo } from "../lib/tags.js";
import {
  currentTime,
  dayLabel,
  durationLabel,
  machineTime,
  momentLabel,
} from "../lib/time.js";
import { Button, IconButton } from "../ui/button.js";
import { TagDots, TagLink } from "../ui/tag.js";
import { useNotify } from "../ui/toasts.js";
import { DeleteNote } from "./delete-note.js";
import { NoteVisibility } from "./note-visibility.js";
import { Player } from "./player.js";

import styles from "./note-view.module.css";

const RELATED_LIMIT = 5;

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

const Transcript = ({ note }: { readonly note: Note }) => {
  const notify = useNotify();

  if (note.transcript === null || note.transcript.trim() === "") {
    return note.state === "failed" ? null : (
      <p className={styles.pending}>
        {note.state === "ready"
          ? "No speech was recognized in this recording."
          : "The transcript appears here once it’s ready."}
      </p>
    );
  }

  const text = note.transcript;

  // @effect-diagnostics-next-line asyncFunction:off -- Clipboard access is a native browser promise.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notify({ title: "Transcript copied" });
    } catch {
      notify({ title: "Select the text to copy it" });
    }
  };

  return (
    <section aria-labelledby="transcript-label">
      <div className={styles.transcriptHead}>
        <h2 className={styles.sectionLabel} id="transcript-label">
          Transcript
        </h2>
        <Button
          onClick={() => {
            void copy();
          }}
          size="small"
        >
          Copy
        </Button>
      </div>
      <div className={styles.transcript}>
        {paragraphsOf(text).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
};

const Related = ({
  note,
  notes,
  now,
  tagsByName,
}: {
  readonly note: Note;
  readonly notes: readonly Note[];
  readonly now: number;
  readonly tagsByName: ReadonlyMap<string, TagInfo>;
}) => {
  const relations = useMemo(
    () => relatedNotes(note, notes, RELATED_LIMIT),
    [note, notes]
  );

  if (relations.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="related-label">
      <h2 className={styles.sectionLabel} id="related-label">
        Related
      </h2>
      <ul className={styles.related}>
        {relations.map((relation) => (
          <li key={relation.note.id}>
            <Link className={styles.relation} to={`/n/${relation.note.id}`}>
              <span className={styles.relationTitle}>
                {headingOf(relation.note).title}
              </span>
              <span className={styles.relationMeta}>
                <TagDots
                  tags={relation.shared.flatMap(
                    (tag) => tagsByName.get(tag) ?? []
                  )}
                />
                {dayLabel(relation.note.recordedAt, now)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const NoteDetail = ({ id }: { readonly id: string }) => {
  const vault = useVault();
  const taxonomy = useTaxonomy();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useMemo(() => currentTime(), []);
  const index = vault.notes.findIndex((note) => note.id === id);
  const query = useNote(id, vault.notes[index]);
  const playback = usePlayback(id);
  const note = query.data;
  const newer = index > 0 ? vault.notes[index - 1] : undefined;
  const older = index === -1 ? undefined : vault.notes[index + 1];

  const tags = useMemo(
    () => buildTags(vault.notes, taxonomy.data ?? []),
    [vault.notes, taxonomy.data]
  );

  const tagsByName = useMemo(
    () => new Map(tags.map((tag) => [tag.tag, tag])),
    [tags]
  );

  const back = () => {
    if (location.key === "default") {
      void navigate("/");
    } else {
      void navigate(-1);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        typingIn(event.target) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      if (event.key === "Escape") {
        back();
      } else if (event.key === "j" && older !== undefined) {
        void navigate(`/n/${older.id}`, { replace: true });
      } else if (event.key === "k" && newer !== undefined) {
        void navigate(`/n/${newer.id}`, { replace: true });
      }
    };

    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
    };
  });

  if (note === undefined) {
    return query.error === null ? (
      <div
        aria-busy="true"
        aria-label="Loading note"
        className={styles.skeleton}
      >
        <span />
        <span />
        <span />
      </div>
    ) : (
      <div className={styles.missing} role="alert">
        <p>{query.error.message}</p>
        <Button onClick={back} tone="outline">
          Back to notes
        </Button>
      </div>
    );
  }

  const heading = headingOf(note);
  const progress = progressLabel(note);
  const noteTags = note.tags.flatMap((tag) => tagsByName.get(tag) ?? []);
  const duration = note.durationMs ?? playback.duration;

  return (
    <article className={styles.page}>
      <nav aria-label="Note navigation" className={styles.nav}>
        <IconButton
          icon={<ArrowLeftIcon size={20} />}
          label="Back to notes"
          onClick={back}
        />
        <div className={styles.step}>
          <NoteVisibility note={note} />
          <DeleteNote
            noteId={id}
            onDeleted={() => {
              void navigate("/", { replace: true });
            }}
          />
          <IconButton
            disabled={newer === undefined}
            icon={<CaretLeftIcon size={20} />}
            label="Newer note"
            onClick={() => {
              if (newer !== undefined) {
                void navigate(`/n/${newer.id}`, { replace: true });
              }
            }}
          />
          <IconButton
            disabled={older === undefined}
            icon={<CaretRightIcon size={20} />}
            label="Older note"
            onClick={() => {
              if (older !== undefined) {
                void navigate(`/n/${older.id}`, { replace: true });
              }
            }}
          />
        </div>
      </nav>
      <header className={styles.head}>
        <p className={styles.meta}>
          <time dateTime={machineTime(note.recordedAt)}>
            {momentLabel(note.recordedAt, now)}
          </time>
          {duration === null ? null : <span>{durationLabel(duration)}</span>}
          {note.deviceName === null ? null : <span>{note.deviceName}</span>}
          {note.ownerName === null ? null : <span>{note.ownerName}</span>}
          {note.visibility === "private" ? <span>Only you</span> : null}
        </p>
        <h1 className={styles.title}>{heading.title}</h1>
        {note.summary === null || note.summary.trim() === "" ? null : (
          <p className={styles.summary}>{note.summary}</p>
        )}
      </header>
      <div className={styles.body}>
        <Player playback={playback} />
        {progress === null || note.state === "failed" ? null : (
          <output aria-live="polite" className={styles.progress}>
            {progress}
          </output>
        )}
        {note.state === "failed" ? (
          <p className={styles.failure} role="alert">
            <strong>Murmur couldn’t process this note.</strong>
            The recording is kept and still plays.
          </p>
        ) : null}
        <Transcript note={note} />
      </div>
      <aside className={styles.aside}>
        {noteTags.length > 0 ? (
          <section aria-labelledby="tags-label">
            <h2 className={styles.sectionLabel} id="tags-label">
              Tags
            </h2>
            <div className={styles.tags}>
              {noteTags.map((tag) => (
                <TagLink key={tag.tag} tag={tag} />
              ))}
            </div>
          </section>
        ) : null}
        {isSettled(note) ? (
          <Related
            note={note}
            notes={vault.notes}
            now={now}
            tagsByName={tagsByName}
          />
        ) : null}
      </aside>
    </article>
  );
};

export const NoteView = () => {
  const { id = "" } = useParams();

  return <NoteDetail id={id} key={id} />;
};
