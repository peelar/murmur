import type { TagInfo } from "../lib/tags.js";
import { TagToggle } from "../ui/tag.js";

import styles from "./tag-filter.module.css";

export interface TagFilterProps {
  readonly onChange: (tags: readonly string[]) => void;
  readonly selected: readonly string[];
  readonly tags: readonly TagInfo[];
}

export const TagFilter = ({ onChange, selected, tags }: TagFilterProps) => (
  <nav aria-label="Filter by tag" className={styles.filter}>
    <h2 className={styles.heading}>Tags</h2>
    {tags.map((tag) => (
      <TagToggle
        key={tag.tag}
        onPressedChange={(pressed) => {
          onChange(
            pressed
              ? [...selected, tag.tag]
              : selected.filter((value) => value !== tag.tag)
          );
        }}
        pressed={selected.includes(tag.tag)}
        tag={tag}
      />
    ))}
  </nav>
);
