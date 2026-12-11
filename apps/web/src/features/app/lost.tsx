import { Link } from "react-router";

import { t } from "../../client/i18n/messages.js";
import { Button } from "../ui/button.js";

import styles from "./lost.module.css";

export const Lost = ({ message }: { readonly message: string }) => (
  <div className={styles.lost}>
    <p className={styles.title}>{message}</p>
    <Button render={<Link to="/" />} tone="outline">
      {t.common.backToNotes}
    </Button>
  </div>
);

export const NotFound = () => <Lost message={t.app.notFound} />;

export const Broken = () => <Lost message={t.app.somethingWentWrong} />;
