import { useState } from "react";

import {
  useDevices,
  useInvitePerson,
  useIssueDevice,
  useIssuePasswordReset,
  usePeople,
  useRevokeDevice,
  useSession,
  useSignOut,
} from "../../client/account.js";
import type { Role, Session } from "../../client/api.js";
import { currentTime, dayLabel } from "../lib/time.js";
import { Button } from "../ui/button.js";
import { Field, FormError } from "../ui/field.js";
import { RemovePerson } from "./remove-person.js";

import styles from "./settings.module.css";

const AccountSection = ({ session }: { readonly session: Session }) => {
  const logout = useSignOut();

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Account</h2>
      <p>
        {session.name} · {session.email}
        <span className={styles.badge}>{session.role}</span>
      </p>
      <Button
        className={styles.action}
        disabled={logout.isPending}
        onClick={() => {
          logout.mutate();
        }}
        tone="outline"
      >
        Sign out
      </Button>
    </section>
  );
};

const DevicesSection = ({ session }: { readonly session: Session }) => {
  const devices = useDevices();
  const issue = useIssueDevice();
  const revoke = useRevokeDevice();
  const [name, setName] = useState("");

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Devices</h2>
      <p className={styles.note}>
        A device token lets a recorder upload notes as you.
        {session.role === "admin" ? " You see everyone’s devices." : ""}
      </p>
      <form
        className={styles.inline}
        onSubmit={(event) => {
          event.preventDefault();
          issue.mutate(name.trim(), {
            onSuccess: () => {
              setName("");
            },
          });
        }}
      >
        <Field
          label="New device name"
          maxLength={64}
          onChange={(event) => {
            setName(event.target.value);
          }}
          placeholder="Kitchen dictaphone"
          required
          value={name}
        />
        <Button disabled={issue.isPending} tone="primary" type="submit">
          Add device
        </Button>
      </form>
      <FormError message={issue.error?.message ?? null} />
      {issue.data === undefined ? null : (
        <div className={styles.secret}>
          <p>Token for this device. Copy it now; Murmur can’t show it again.</p>
          <code className={styles.code}>{issue.data.token}</code>
        </div>
      )}
      <FormError
        message={devices.error?.message ?? revoke.error?.message ?? null}
      />
      <ul className={styles.list}>
        {(devices.data ?? []).map((device) => (
          <li className={styles.row} key={device.id}>
            <span className={styles.grow}>
              {device.name}
              <span className={styles.meta}>
                Added {dayLabel(device.createdAt, currentTime())}
                {device.revokedAt === null ? "" : " · revoked"}
              </span>
            </span>
            {device.revokedAt === null ? (
              <Button
                disabled={revoke.isPending}
                onClick={() => {
                  revoke.mutate(device.id);
                }}
                size="small"
                tone="outline"
              >
                Revoke
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
};

const PeopleSection = ({ session }: { readonly session: Session }) => {
  const people = usePeople(true);
  const invite = useInvitePerson();
  const reset = useIssuePasswordReset();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>People</h2>
      <p className={styles.note}>
        Everyone sees shared notes; a private note is only for whoever recorded
        it. Admins invite and remove people and reset passwords.
      </p>
      <form
        className={styles.inline}
        onSubmit={(event) => {
          event.preventDefault();
          const address = email.trim();

          invite.mutate(address === "" ? { role } : { email: address, role });
        }}
      >
        <Field
          hint="Optional. Only this address can accept."
          label="Email"
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          type="email"
          value={email}
        />
        <label className={styles.select}>
          <span>Role</span>
          <select
            onChange={(event) => {
              setRole(event.target.value === "admin" ? "admin" : "member");
            }}
            value={role}
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <Button disabled={invite.isPending} tone="primary" type="submit">
          Create invitation
        </Button>
      </form>
      <FormError message={invite.error?.message ?? null} />
      {invite.data === undefined ? null : (
        <div className={styles.secret}>
          <p>Send this link. It works once, for seven days.</p>
          <code className={styles.code}>
            {`${window.location.origin}${invite.data.path}`}
          </code>
        </div>
      )}
      <FormError
        message={people.error?.message ?? reset.error?.message ?? null}
      />
      {reset.data === undefined ? null : (
        <div className={styles.secret}>
          <p>
            Send this password reset link. It works once, for 24 hours, and
            signs that person out everywhere.
          </p>
          <code className={styles.code}>
            {`${window.location.origin}${reset.data.path}`}
          </code>
        </div>
      )}
      <ul className={styles.list}>
        {(people.data ?? []).map((person) => (
          <li className={styles.row} key={person.id}>
            <span className={styles.grow}>
              {person.name}
              <span className={styles.meta}>
                {person.email} · {person.role}
              </span>
            </span>
            <Button
              disabled={reset.isPending}
              onClick={() => {
                reset.mutate(person.id);
              }}
              size="small"
              tone="outline"
            >
              Reset password
            </Button>
            {person.id === session.id ? null : <RemovePerson person={person} />}
          </li>
        ))}
      </ul>
    </section>
  );
};

export const SettingsView = () => {
  const session = useSession();

  if (session.data === undefined || session.data === null) {
    return null;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Settings</h1>
      <AccountSection session={session.data} />
      <DevicesSection session={session.data} />
      {session.data.role === "admin" ? (
        <PeopleSection session={session.data} />
      ) : null}
    </div>
  );
};
