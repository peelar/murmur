import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Link } from "react-router";

import { useTaxonomy } from "../../client/queries.js";
import { Button, IconButton } from "../ui/button.js";
import { TagEditor } from "./tag-editor.js";

import styles from "./tags-view.module.css";

const fingerprint = (
  tags: readonly { readonly description: string; readonly tag: string }[]
) => JSON.stringify(tags);

export const TagsView = () => {
  const taxonomy = useTaxonomy();

  return (
    <div className={styles.page}>
      <nav aria-label="Tags navigation" className={styles.nav}>
        <IconButton
          icon={<ArrowLeftIcon size={20} />}
          label="Back to notes"
          render={<Link to="/" />}
        />
      </nav>
      <header className={styles.head}>
        <h1 className={styles.title}>Tags</h1>
        <p className={styles.lede}>
          Notes are filed under these tags once they are transcribed. Say what
          belongs in each so the right notes land in it.
        </p>
      </header>
      {taxonomy.data === undefined && taxonomy.error !== null ? (
        <div className={styles.empty} role="alert">
          <p>{taxonomy.error.message}</p>
          <Button
            onClick={() => {
              void taxonomy.refetch();
            }}
            tone="outline"
          >
            Try again
          </Button>
        </div>
      ) : null}
      {taxonomy.isPending ? <output>Loading tags…</output> : null}
      {taxonomy.data === undefined ? null : (
        <TagEditor key={fingerprint(taxonomy.data)} saved={taxonomy.data} />
      )}
    </div>
  );
};
