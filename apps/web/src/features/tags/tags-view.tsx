import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Link } from "react-router";

import { t } from "../../client/i18n/messages.js";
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
      <nav aria-label={t.tags.navigation} className={styles.nav}>
        <IconButton
          icon={<ArrowLeftIcon size={20} />}
          label={t.tags.backToNotes}
          render={<Link to="/" />}
        />
      </nav>
      <header className={styles.head}>
        <h1 className={styles.title}>{t.tags.title}</h1>
        <p className={styles.lede}>{t.tags.lede}</p>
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
            {t.common.tryAgain}
          </Button>
        </div>
      ) : null}
      {taxonomy.isPending ? <output>{t.tags.loading}</output> : null}
      {taxonomy.data === undefined ? null : (
        <TagEditor key={fingerprint(taxonomy.data)} saved={taxonomy.data} />
      )}
    </div>
  );
};
