import { Toggle } from "@base-ui/react/toggle";
import { Link } from "react-router";

import type { TagInfo, Tone } from "../lib/tags.js";

import styles from "./tag.module.css";

export const TagDot = ({ tone }: { readonly tone: Tone }) => (
  <span aria-hidden="true" className={styles.dot} data-tone={tone} />
);

export const TagDots = ({ tags }: { readonly tags: readonly TagInfo[] }) =>
  tags.length === 0 ? null : (
    <span className={styles.dots}>
      {tags.map((tag) => (
        <TagDot key={tag.tag} tone={tag.tone} />
      ))}
      <span className="visually-hidden">
        {tags.map((tag) => tag.name).join(", ")}
      </span>
    </span>
  );

export const TagLink = ({ tag }: { readonly tag: TagInfo }) => (
  <Link
    className={styles.label}
    data-tone={tag.tone}
    to={{ pathname: "/", search: `?${new URLSearchParams({ tag: tag.tag })}` }}
  >
    <span aria-hidden="true" className={styles.dot} />
    {tag.name}
  </Link>
);

export interface TagToggleProps {
  readonly onPressedChange: (pressed: boolean) => void;
  readonly pressed: boolean;
  readonly showCount?: boolean;
  readonly tag: TagInfo;
}

export const TagToggle = ({
  onPressedChange,
  pressed,
  showCount = true,
  tag,
}: TagToggleProps) => (
  <Toggle
    aria-label={
      showCount
        ? `${tag.name}, ${tag.count} ${tag.count === 1 ? "note" : "notes"}`
        : tag.name
    }
    className={styles.toggle}
    data-empty={tag.count === 0 ? "" : undefined}
    data-tone={tag.tone}
    onPressedChange={onPressedChange}
    pressed={pressed}
    title={tag.description ?? undefined}
  >
    <span aria-hidden="true" className={styles.dot} />
    <span className={styles.name}>{tag.name}</span>
    {showCount ? <span className={styles.count}>{tag.count}</span> : null}
  </Toggle>
);
