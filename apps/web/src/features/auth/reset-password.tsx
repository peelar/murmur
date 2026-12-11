import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import { useResetPassword } from "../../client/account.js";
import { t } from "../../client/i18n/messages.js";
import { Button } from "../ui/button.js";
import { Field, FormError } from "../ui/field.js";

import styles from "./auth.module.css";

const MIN_PASSWORD = 12;

export const ResetPassword = () => {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const reset = useResetPassword();
  const [password, setPassword] = useState("");

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.wordmark}>murmur</h1>
        <p className={styles.lede}>{t.auth.resetLede}</p>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            reset.mutate(
              { password, token },
              {
                onSuccess: () => {
                  void navigate("/", { replace: true });
                },
              }
            );
          }}
        >
          <Field
            autoComplete="new-password"
            hint={t.auth.passwordHint(MIN_PASSWORD)}
            label={t.auth.newPassword}
            maxLength={128}
            minLength={MIN_PASSWORD}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            required
            type="password"
            value={password}
          />
          <FormError message={reset.error?.message ?? null} />
          <Button
            className={styles.submit}
            disabled={reset.isPending}
            tone="primary"
            type="submit"
          >
            {reset.isPending ? t.auth.saving : t.auth.setPassword}
          </Button>
        </form>
      </div>
    </div>
  );
};
