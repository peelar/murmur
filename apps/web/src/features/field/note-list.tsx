import { LockSimpleIcon } from "@phosphor-icons/react";
import { Link } from "react-router";

import type { Note } from "../../client/api.js";
import { headingOf, previewOf, progressLabel } from "../lib/notes.js";
import type { TagInfo } from "../lib/tags.js";
import { durationLabel, groupByDay, timeLabel } from "../lib/time.js";
import { TagDots } from "../ui/tag.js";

import styles from "./note-list.module.css";

export interface NoteListProps {
  readonly now: number;
  readonly notes: readonly Note[];
  readonly tagsByName: ReadonlyMap<string, TagInfo>;
}

const NoteRow = ({
  note,
  tagsByName,
}: {
  readonly note: Note;
  readonly tagsByName: ReadonlyMap<string, TagInfo>;
}) => {
  const heading = headingOf(note);
  const preview = previewOf(note);
  const progress = progressLabel(note);
  const tags = note.tags.flatMap((tag) => tagsByName.get(tag) ?? []);

  return (
    <li>
      <Link className={styles.row} to={`/n/${note.id}`}>
        <span
          className={
            note.transcript === null && note.title === null
              ? styles.untitled
              : styles.title
          }
        >
          {heading.title}
        </span>
        {preview === null ? null : (
          <span className={styles.preview}>{preview}</span>
        )}
        <span className={styles.meta}>
          <TagDots tags={tags} />
          <span>{timeLabel(note.recordedAt)}</span>
          {note.durationMs === null ? null : (
            <span>{durationLabel(note.durationMs)}</span>
          )}
          {note.deviceName === null ? null : <span>{note.deviceName}</span>}
          {note.visibility === "private" ? (
            <LockSimpleIcon aria-label="Private" size={12} weight="fill" />
          ) : null}
          {progress === null ? null : (
            <span
              className={
                note.state === "failed" ? styles.failed : styles.progress
              }
            >
              {progress}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
};

export const NoteList = ({ now, notes, tagsByName }: NoteListProps) => (
  <div className={styles.list}>
    {groupByDay(notes, now).map((group) => (
      <section aria-label={group.label} className={styles.day} key={group.key}>
        <h2 className={styles.dayLabel}>{group.label}</h2>
        <ul>
          {group.items.map((note) => (
            <NoteRow key={note.id} note={note} tagsByName={tagsByName} />
          ))}
        </ul>
      </section>
    ))}
  </div>
);

export const NoteListSkeleton = () => (
  <div aria-busy="true" aria-label="Loading notes" className={styles.list}>
    {[0, 1, 2, 3].map((row) => (
      <div className={styles.skeleton} key={row}>
        <span />
        <span />
        <span />
      </div>
    ))}
  </div>
);
