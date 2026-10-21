import { useState } from "react";

import { useSignIn } from "../../client/account.js";
import { Button } from "../ui/button.js";
import { Field, FormError } from "../ui/field.js";

import styles from "./auth.module.css";

export const SignIn = () => {
  const login = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.wordmark}>murmur</h1>
        <p className={styles.lede}>Sign in to your notes.</p>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            login.mutate({ email: email.trim(), password });
          }}
        >
          <Field
            autoComplete="email"
            label="Email"
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            required
            type="email"
            value={email}
          />
          <Field
            autoComplete="current-password"
            label="Password"
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            required
            type="password"
            value={password}
          />
          <FormError message={login.error?.message ?? null} />
          <Button
            className={styles.submit}
            disabled={login.isPending}
            tone="primary"
            type="submit"
          >
            {login.isPending ? "Signing in" : "Sign in"}
          </Button>
        </form>
        <p className={styles.lede}>
          No account? Ask whoever runs this Murmur for an invitation link.
        </p>
      </div>
    </div>
  );
};
