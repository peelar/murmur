import { useState } from "react";
import { useNavigate, useParams } from "react-router";

import { useAcceptInvitation } from "../../client/account.js";
import { t } from "../../client/i18n/messages.js";
import { Button } from "../ui/button.js";
import { Field, FormError } from "../ui/field.js";

import styles from "./auth.module.css";

const MIN_PASSWORD = 12;

export const Welcome = () => {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const accept = useAcceptInvitation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.wordmark}>murmur</h1>
        <p className={styles.lede}>{t.auth.invited}</p>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            accept.mutate(
              { email: email.trim(), name: name.trim(), password, token },
              {
                onSuccess: () => {
                  void navigate("/", { replace: true });
                },
              }
            );
          }}
        >
          <Field
            autoComplete="name"
            label={t.auth.name}
            maxLength={80}
            onChange={(event) => {
              setName(event.target.value);
            }}
            required
            value={name}
          />
          <Field
            autoComplete="email"
            label={t.auth.email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            required
            type="email"
            value={email}
          />
          <Field
            autoComplete="new-password"
            hint={t.auth.passwordHint(MIN_PASSWORD)}
            label={t.auth.password}
            maxLength={128}
            minLength={MIN_PASSWORD}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            required
            type="password"
            value={password}
          />
          <FormError message={accept.error?.message ?? null} />
          <Button
            className={styles.submit}
            disabled={accept.isPending}
            tone="primary"
            type="submit"
          >
            {accept.isPending ? t.auth.creatingAccount : t.auth.createAccount}
          </Button>
        </form>
      </div>
    </div>
  );
};
