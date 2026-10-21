import { Drawer } from "@base-ui/react/drawer";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useNavigate } from "react-router";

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
        aria-label="Stop recording"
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
  const [privately, setPrivately] = useState(false);
  const { state } = recorder;

  const holding =
    state.phase === "recording" ||
    state.phase === "preparing" ||
    state.phase === "ready" ||
    capture.isPending;

  const close = () => {
    setPrivately(false);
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
                {state.phase === "ready" ? "Keep this note?" : "New note"}
              </Drawer.Title>
              {state.phase === "recording" ? (
                <Recording recorder={recorder} />
              ) : null}
              {state.phase === "requesting" ? (
                <Resting status="Waiting for the microphone" />
              ) : null}
              {state.phase === "preparing" ? (
                <Resting status="Preparing" />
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
                      Start recording
                    </Button>
                  </div>
                </>
              ) : null}
              {state.phase === "ready" ? (
                <>
                  {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- The transcript is produced after the note is kept. */}
                  <audio
                    aria-label="Listen back"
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
                    Only me
                  </label>
                  {capture.error === null ? null : (
                    <p className={styles.error} role="alert">
                      {capture.error.message} Your recording is still here; keep
                      it again to retry.
                    </p>
                  )}
                  <div className={styles.actions}>
                    <Button
                      disabled={capture.isPending}
                      onClick={close}
                      tone="outline"
                    >
                      Discard
                    </Button>
                    <Button
                      disabled={capture.isPending}
                      onClick={keep}
                      tone="primary"
                    >
                      {capture.isPending ? "Saving" : "Keep"}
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
                      Download the original audio
                    </a>
                  )}
                  <div className={styles.actions}>
                    <Button onClick={close} tone="outline">
                      Close
                    </Button>
                    <Button
                      onClick={() => {
                        void recorder.start();
                      }}
                      tone="primary"
                    >
                      Try again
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
