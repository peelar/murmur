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
import {
  chooseLocale,
  chosenLocale,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
} from "../../client/i18n/locale.js";
import { t } from "../../client/i18n/messages.js";
import { currentTime, dayLabel } from "../lib/time.js";
import { Button } from "../ui/button.js";
import { Field, FormError } from "../ui/field.js";
import { RemovePerson } from "./remove-person.js";

import styles from "./settings.module.css";

const AccountSection = ({ session }: { readonly session: Session }) => {
  const logout = useSignOut();

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{t.settings.account}</h2>
      <p>
        {session.name} · {session.email}
        <span className={styles.badge}>{t.roles[session.role]}</span>
      </p>
      <Button
        className={styles.action}
        disabled={logout.isPending}
        onClick={() => {
          logout.mutate();
        }}
        tone="outline"
      >
        {t.settings.signOut}
      </Button>
    </section>
  );
};

const LanguageSection = () => (
  <section className={styles.section}>
    <h2 className={styles.heading}>{t.settings.language}</h2>
    <label className={styles.select}>
      <span className="visually-hidden">{t.settings.language}</span>
      <select
        onChange={(event) => {
          const { value } = event.target;

          chooseLocale(isLocale(value) ? value : null);
          window.location.reload();
        }}
        value={chosenLocale() ?? ""}
      >
        <option value="">{t.settings.languageAutomatic}</option>
        {LOCALES.map((option) => (
          <option key={option} lang={option} value={option}>
            {LOCALE_NAMES[option]}
          </option>
        ))}
      </select>
    </label>
    <p className={styles.note}>{t.settings.languageNote}</p>
  </section>
);

const DevicesSection = ({ session }: { readonly session: Session }) => {
  const devices = useDevices();
  const issue = useIssueDevice();
  const revoke = useRevokeDevice();
  const [name, setName] = useState("");

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{t.settings.devices}</h2>
      <p className={styles.note}>
        {t.settings.devicesNote}
        {session.role === "admin" ? t.settings.devicesAdminNote : ""}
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
          label={t.settings.newDeviceName}
          maxLength={64}
          onChange={(event) => {
            setName(event.target.value);
          }}
          placeholder={t.settings.deviceNamePlaceholder}
          required
          value={name}
        />
        <Button disabled={issue.isPending} tone="primary" type="submit">
          {t.settings.addDevice}
        </Button>
      </form>
      <FormError message={issue.error?.message ?? null} />
      {issue.data === undefined ? null : (
        <div className={styles.secret}>
          <p>{t.settings.deviceToken}</p>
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
                {t.settings.added(dayLabel(device.createdAt, currentTime()))}
                {device.revokedAt === null ? "" : ` · ${t.settings.revoked}`}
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
                {t.settings.revoke}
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
      <h2 className={styles.heading}>{t.settings.people}</h2>
      <p className={styles.note}>{t.settings.peopleNote}</p>
      <form
        className={styles.inline}
        onSubmit={(event) => {
          event.preventDefault();
          const address = email.trim();

          invite.mutate(address === "" ? { role } : { email: address, role });
        }}
      >
        <Field
          hint={t.settings.inviteEmailHint}
          label={t.settings.email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          type="email"
          value={email}
        />
        <label className={styles.select}>
          <span>{t.settings.role}</span>
          <select
            onChange={(event) => {
              setRole(event.target.value === "admin" ? "admin" : "member");
            }}
            value={role}
          >
            <option value="member">{t.settings.member}</option>
            <option value="admin">{t.settings.admin}</option>
          </select>
        </label>
        <Button disabled={invite.isPending} tone="primary" type="submit">
          {t.settings.createInvitation}
        </Button>
      </form>
      <FormError message={invite.error?.message ?? null} />
      {invite.data === undefined ? null : (
        <div className={styles.secret}>
          <p>{t.settings.inviteLink}</p>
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
          <p>{t.settings.resetLink}</p>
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
                {person.email} · {t.roles[person.role]}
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
              {t.settings.resetPassword}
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
      <h1 className={styles.title}>{t.settings.title}</h1>
      <AccountSection session={session.data} />
      <LanguageSection />
      <DevicesSection session={session.data} />
      {session.data.role === "admin" ? (
        <PeopleSection session={session.data} />
      ) : null}
    </div>
  );
};
