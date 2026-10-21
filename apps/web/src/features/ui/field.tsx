import type { InputHTMLAttributes } from "react";
import { useId } from "react";

import styles from "./field.module.css";

export interface FieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "className" | "id"
> {
  readonly hint?: string | undefined;
  readonly label: string;
}

export const Field = ({ hint, label, ...input }: FieldProps) => {
  const id = useId();

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input className={styles.input} id={id} {...input} />
      {hint === undefined ? null : <p className={styles.hint}>{hint}</p>}
    </div>
  );
};

export const FormError = ({ message }: { readonly message: string | null }) =>
  message === null ? null : (
    <p className={styles.error} role="alert">
      {message}
    </p>
  );
