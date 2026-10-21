import { Link } from "react-router";

import { Button } from "../ui/button.js";

import styles from "./lost.module.css";

export const Lost = ({ message }: { readonly message: string }) => (
  <div className={styles.lost}>
    <p className={styles.title}>{message}</p>
    <Button render={<Link to="/" />} tone="outline">
      Back to notes
    </Button>
  </div>
);

export const NotFound = () => <Lost message="This page doesn't exist." />;

export const Broken = () => (
  <Lost message="Something went wrong showing this page." />
);
