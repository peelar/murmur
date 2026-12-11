import {
  GearSixIcon,
  MagnifyingGlassIcon,
  MicrophoneIcon,
  TagIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";

import { useSession } from "../../client/account.js";
import { t } from "../../client/i18n/messages.js";
import { useRecorder } from "../../client/recorder.js";
import { filtersToParams, parseFilters } from "../field/filters.js";
import { RecordSheet } from "../record/record-sheet.js";
import { Button, IconButton } from "../ui/button.js";
import { Toaster } from "../ui/toasts.js";

import styles from "./shell.module.css";

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

const SearchField = () => {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const urlQuery = location.pathname === "/" ? (params.get("q") ?? "") : "";
  const [text, setText] = useState(urlQuery);
  const [synced, setSynced] = useState(urlQuery);
  const input = useRef<HTMLInputElement>(null);

  if (synced !== urlQuery) {
    setSynced(urlQuery);

    if (text.trim() !== urlQuery.trim()) {
      setText(urlQuery);
    }
  }

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !typingIn(event.target) &&
        !event.metaKey &&
        !event.ctrlKey
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    };

    window.addEventListener("keydown", focus);

    return () => {
      window.removeEventListener("keydown", focus);
    };
  }, []);

  const apply = (value: string) => {
    const filters = {
      ...parseFilters(
        location.pathname === "/" ? params : new URLSearchParams()
      ),
      query: value.trim(),
    };

    void navigate(
      { pathname: "/", search: `?${filtersToParams(filters)}` },
      { replace: location.pathname === "/" }
    );
  };

  return (
    <search className={styles.search}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          apply(text);
          input.current?.blur();
        }}
      >
        <MagnifyingGlassIcon size={18} />
        <label className="visually-hidden" htmlFor="search">
          {t.app.searchNotes}
        </label>
        <input
          autoComplete="off"
          className={styles.input}
          enterKeyHint="search"
          id="search"
          onChange={(event) => {
            setText(event.target.value);

            if (location.pathname === "/") {
              apply(event.target.value);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setText("");
              apply("");
              event.currentTarget.blur();
            }
          }}
          placeholder={t.app.search}
          ref={input}
          type="search"
          value={text}
        />
        <kbd className={styles.kbd}>/</kbd>
      </form>
    </search>
  );
};

export const Shell = () => {
  const session = useSession();
  const recorder = useRecorder();
  const [recording, setRecording] = useState(false);

  return (
    <div className={styles.shell}>
      <header className={styles.bar}>
        <Link className={styles.wordmark} to="/">
          murmur
        </Link>
        <SearchField />
        {session.data?.role === "admin" ? (
          <IconButton
            icon={<TagIcon size={20} />}
            label={t.app.tags}
            render={<Link to="/tags" />}
          />
        ) : null}
        <Button
          aria-label={t.app.recordNote}
          className={styles.record}
          onClick={() => {
            setRecording(true);

            if (
              recorder.state.phase === "idle" ||
              recorder.state.phase === "failed"
            ) {
              void recorder.start();
            }
          }}
          tone="primary"
        >
          <MicrophoneIcon size={18} weight="fill" />
          <span className={styles.recordLabel}>{t.app.record}</span>
        </Button>
        <IconButton
          icon={<GearSixIcon size={20} />}
          label={t.app.settings}
          render={<Link to="/settings" />}
        />
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
      <RecordSheet
        onOpenChange={setRecording}
        open={recording}
        recorder={recorder}
      />
      <Toaster />
    </div>
  );
};
