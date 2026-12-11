import { Drawer } from "@base-ui/react/drawer";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useNavigate } from "react-router";

import { t } from "../../client/i18n/messages.js";
import { useCapture } from "../../client/queries.js";
import type { useRecorder } from "../../client/recorder.js";
import { durationLabel } from "../lib/time.js";
import { Button } from "../ui/button.js";

import styles from "./record-sheet.module.css";

type Recorder = ReturnType<typeof useRecorder>;

export interface RecordSheetProps {
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly recorder: Recorder;
}

const Recording = ({ recorder }: { readonly recorder: Recorder }) => {
  const { attachMeter, seconds, stop } = recorder;

  return (
    <>
      <div aria-hidden="true" className={styles.stage}>
        <div className={styles.halo} />
        <div className={styles.orb} ref={attachMeter} />
      </div>
      <p aria-live="off" className={styles.clock}>
        {durationLabel(seconds * 1000)}
      </p>
      <button
        aria-label={t.record.stopRecording}
        className={styles.stop}
        onClick={() => {
          stop();
        }}
        type="button"
      >
        <span />
      </button>
    </>
  );
};

const Resting = ({ status }: { readonly status?: string }) => (
  <>
    <div aria-hidden="true" className={styles.stage}>
      <div className={styles.resting} />
    </div>
    {status === undefined ? null : (
      <output className={styles.status}>{status}</output>
    )}
  </>
);

export const RecordSheet = ({
  onOpenChange,
  open,
  recorder,
}: RecordSheetProps) => {
  const capture = useCapture();
  const navigate = useNavigate();
  const [privately, setPrivately] = useState(true);
  const { state } = recorder;

  const holding =
    state.phase === "recording" ||
    state.phase === "preparing" ||
    state.phase === "ready" ||
    capture.isPending;

  const close = () => {
    setPrivately(true);
    capture.reset();
    recorder.reset();
    onOpenChange(false);
  };

  const keep = () => {
    if (state.phase !== "ready") {
      return;
    }

    capture.mutate(
      {
        draft: state.draft,
        visibility: privately ? "private" : "workspace",
      },
      {
        onSuccess: ({ note }) => {
          close();
          void navigate(`/n/${note.id}`);
        },
      }
    );
  };

  return (
    <Drawer.Root
      onOpenChange={(next) => {
        if (next) {
          onOpenChange(true);
        } else if (!holding) {
          close();
        }
      }}
      open={open}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className={styles.backdrop} />
        <Drawer.Viewport className={styles.viewport}>
          <Drawer.Popup className={styles.popup}>
            <div aria-hidden="true" className={styles.handle} />
            <Drawer.Content className={styles.content}>
              <Drawer.Title className={styles.title}>
                {state.phase === "ready"
                  ? t.record.keepThisNote
                  : t.record.newNote}
              </Drawer.Title>
              {state.phase === "recording" ? (
                <Recording recorder={recorder} />
              ) : null}
              {state.phase === "requesting" ? (
                <Resting status={t.record.waitingForMicrophone} />
              ) : null}
              {state.phase === "preparing" ? (
                <Resting status={t.record.preparing} />
              ) : null}
              {state.phase === "idle" ? (
                <>
                  <Resting />
                  <div className={styles.actions}>
                    <Button
                      onClick={() => {
                        void recorder.start();
                      }}
                      tone="primary"
                    >
                      {t.record.startRecording}
                    </Button>
                  </div>
                </>
              ) : null}
              {state.phase === "ready" ? (
                <>
                  {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- The transcript is produced after the note is kept. */}
                  <audio
                    aria-label={t.record.listenBack}
                    className={styles.preview}
                    controls
                    preload="metadata"
                    src={state.url}
                  />
                  <label className={styles.privacy}>
                    <input
                      checked={privately}
                      disabled={capture.isPending}
                      onChange={(event) => {
                        setPrivately(event.target.checked);
                      }}
                      type="checkbox"
                    />
                    <LockSimpleIcon size={14} />
                    {t.record.onlyMe}
                  </label>
                  {capture.error === null ? null : (
                    <p className={styles.error} role="alert">
                      {t.record.captureFailed(capture.error.message)}
                    </p>
                  )}
                  <div className={styles.actions}>
                    <Button
                      disabled={capture.isPending}
                      onClick={close}
                      tone="outline"
                    >
                      {t.common.discard}
                    </Button>
                    <Button
                      disabled={capture.isPending}
                      onClick={keep}
                      tone="primary"
                    >
                      {capture.isPending ? t.common.saving : t.record.keep}
                    </Button>
                  </div>
                </>
              ) : null}
              {state.phase === "failed" ? (
                <>
                  <p className={styles.error} role="alert">
                    {state.message}
                  </p>
                  {state.rescue === null ? null : (
                    <a
                      className={styles.rescue}
                      download="murmur-recording"
                      href={state.rescue}
                    >
                      {t.record.downloadOriginal}
                    </a>
                  )}
                  <div className={styles.actions}>
                    <Button onClick={close} tone="outline">
                      {t.common.close}
                    </Button>
                    <Button
                      onClick={() => {
                        void recorder.start();
                      }}
                      tone="primary"
                    >
                      {t.common.tryAgain}
                    </Button>
                  </div>
                </>
              ) : null}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
