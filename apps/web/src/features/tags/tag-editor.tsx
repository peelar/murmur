import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useRef, useState } from "react";

import type { TaxonomyEntry } from "../../client/api.js";
import { useSaveTaxonomy } from "../../client/queries.js";
import { Button, IconButton } from "../ui/button.js";
import { useNotify } from "../ui/toasts.js";
import {
  blankTag,
  fromSaved,
  hasProblems,
  isDirty,
  MAX_DESCRIPTION,
  MAX_NAME,
  MAX_TAGS,
  move,
  problemsOf,
  toDefinitions,
} from "./draft.js";
import type { DraftTag } from "./draft.js";

import styles from "./tags-view.module.css";

export const TagEditor = ({
  saved,
}: {
  readonly saved: readonly TaxonomyEntry[];
}) => {
  const [draft, setDraft] = useState<readonly DraftTag[]>(() =>
    fromSaved(saved)
  );

  const added = useRef(0);
  const save = useSaveTaxonomy();
  const notify = useNotify();
  const problems = problemsOf(draft);
  const dirty = isDirty(draft, saved);
  const blocked = hasProblems(problems);

  const change = (
    key: string,
    patch: Partial<Pick<DraftTag, "description" | "name">>
  ) => {
    setDraft((current) =>
      current.map((tag) => (tag.key === key ? { ...tag, ...patch } : tag))
    );
  };

  const add = () => {
    added.current += 1;
    setDraft((current) => [...current, blankTag(`new:${added.current}`)]);
  };

  return (
    <>
      {draft.length === 0 ? (
        <p className={styles.empty}>
          No tags yet. Without tags, notes keep their transcript and are not
          filed.
        </p>
      ) : (
        <ul className={styles.list}>
          {draft.map((tag, index) => (
            <li className={styles.row} key={tag.key}>
              <span
                aria-hidden="true"
                className={styles.dot}
                data-tone={tag.saved?.tone ?? "none"}
              />
              <div className={styles.fields}>
                {tag.saved === null ? (
                  <input
                    aria-invalid={
                      problems[index]?.name === null ? undefined : true
                    }
                    aria-label={`Name of tag ${index + 1}`}
                    className={`${styles.field} ${styles.name}`}
                    disabled={save.isPending}
                    maxLength={MAX_NAME + 8}
                    onChange={(event) => {
                      change(tag.key, { name: event.target.value });
                    }}
                    placeholder="Name"
                    value={tag.name}
                  />
                ) : (
                  <span
                    className={styles.fixed}
                    title="A tag's name can't change. Remove it and add a new one."
                  >
                    {tag.name}
                  </span>
                )}
                {problems[index]?.name === null ? null : (
                  <span className={styles.problem}>
                    {problems[index]?.name}
                  </span>
                )}
                <textarea
                  aria-invalid={
                    problems[index]?.description === null ? undefined : true
                  }
                  aria-label={`What belongs in ${tag.name.trim() === "" ? `tag ${index + 1}` : tag.name.trim()}`}
                  className={styles.field}
                  disabled={save.isPending}
                  maxLength={MAX_DESCRIPTION + 40}
                  onChange={(event) => {
                    change(tag.key, { description: event.target.value });
                  }}
                  placeholder="What belongs in this tag"
                  value={tag.description}
                />
                {problems[index]?.description === null ? null : (
                  <span className={styles.problem}>
                    {problems[index]?.description}
                  </span>
                )}
              </div>
              <div className={styles.actions}>
                <IconButton
                  disabled={index === 0 || save.isPending}
                  icon={<ArrowUpIcon size={18} />}
                  label={`Move ${tag.name.trim() === "" ? "tag" : tag.name.trim()} up`}
                  onClick={() => {
                    setDraft((current) => move(current, index, -1));
                  }}
                  size="small"
                />
                <IconButton
                  disabled={index === draft.length - 1 || save.isPending}
                  icon={<ArrowDownIcon size={18} />}
                  label={`Move ${tag.name.trim() === "" ? "tag" : tag.name.trim()} down`}
                  onClick={() => {
                    setDraft((current) => move(current, index, 1));
                  }}
                  size="small"
                />
                <IconButton
                  disabled={save.isPending}
                  icon={<TrashIcon size={18} />}
                  label={`Remove ${tag.name.trim() === "" ? "tag" : tag.name.trim()}`}
                  onClick={() => {
                    setDraft((current) =>
                      current.filter((other) => other.key !== tag.key)
                    );
                  }}
                  size="small"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.footer}>
        <Button
          disabled={draft.length >= MAX_TAGS || save.isPending}
          onClick={add}
          tone="outline"
        >
          <PlusIcon size={18} />
          Add tag
        </Button>
        <span className={styles.status}>{dirty ? "Unsaved changes" : ""}</span>
        {save.error === null ? null : (
          <span className={styles.failure} role="alert">
            {save.error.message}
          </span>
        )}
        <Button
          disabled={!dirty || save.isPending}
          onClick={() => {
            setDraft(fromSaved(saved));
            save.reset();
          }}
        >
          Discard
        </Button>
        <Button
          disabled={!dirty || blocked || save.isPending}
          onClick={() => {
            save.mutate(toDefinitions(draft), {
              onSuccess: () => {
                notify({ title: "Tags saved" });
              },
            });
          }}
          tone="primary"
        >
          {save.isPending ? "Saving" : "Save"}
        </Button>
      </div>
    </>
  );
};
