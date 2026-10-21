import { Slider } from "@base-ui/react/slider";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { useEffect } from "react";

import { resamplePeaks } from "../../client/peaks.js";
import type { usePlayback } from "../../client/playback.js";
import { useWidth } from "../field/use-width.js";
import { durationLabel } from "../lib/time.js";
import { Button } from "../ui/button.js";

import styles from "./player.module.css";

const SPEEDS = ["1", "1.5", "2"] as const;

const BAR_PITCH = 4;

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName));

export const Player = ({
  playback,
}: {
  readonly playback: ReturnType<typeof usePlayback>;
}) => {
  const [wave, width] = useWidth<HTMLDivElement>();
  const { attach, bind, duration, position, toggle, url } = playback;
  const total = duration ?? 0;

  const bars = resamplePeaks(
    playback.peaks,
    Math.max(0, Math.floor(width / BAR_PITCH))
  );

  const playedUpTo = total === 0 ? 0 : (position / total) * bars.length;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === " " && !typingIn(event.target)) {
        event.preventDefault();
        toggle();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [toggle]);

  return (
    <section aria-label="Recording" className={styles.player}>
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- The transcript beside the player is the text alternative. */}
      <audio preload="auto" ref={attach} src={url ?? undefined} {...bind} />
      <button
        aria-label={playback.playing ? "Pause" : "Play"}
        className={styles.play}
        disabled={url === null}
        onClick={toggle}
        type="button"
      >
        {playback.playing ? (
          <PauseIcon size={22} weight="fill" />
        ) : (
          <PlayIcon size={22} weight="fill" />
        )}
      </button>
      {playback.error === null ? (
        <>
          <div className={styles.wave} ref={wave}>
            <Slider.Root
              className={styles.control}
              disabled={total === 0}
              max={Math.max(1, total)}
              onValueChange={(value) => {
                playback.seek(value);
              }}
              step={100}
              thumbAlignment="edge"
              value={Math.min(position, total)}
            >
              <Slider.Control className={styles.control}>
                <Slider.Track className={styles.track}>
                  <svg
                    aria-hidden="true"
                    className={styles.bars}
                    height="40"
                    width={width}
                  >
                    {bars.map((peak, index) => {
                      const height = Math.max(2, peak * 36);

                      return (
                        <rect
                          className={
                            index < playedUpTo ? styles.played : styles.bar
                          }
                          height={height}
                          key={index}
                          rx={1}
                          width={2}
                          x={index * BAR_PITCH + 1}
                          y={(40 - height) / 2}
                        />
                      );
                    })}
                  </svg>
                  <Slider.Thumb
                    aria-label="Position"
                    className={styles.thumb}
                    getAriaValueText={(_, value) =>
                      `${durationLabel(value)} of ${durationLabel(total)}`
                    }
                  />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </div>
          <div className={styles.meta}>
            <span>
              {durationLabel(position)}
              {duration === null ? "" : ` / ${durationLabel(duration)}`}
            </span>
            <ToggleGroup
              aria-label="Playback speed"
              className={styles.speeds}
              onValueChange={(value) => {
                const [next] = value;

                if (next !== undefined) {
                  playback.setSpeed(Number(next));
                }
              }}
              value={[String(playback.speed)]}
            >
              {SPEEDS.map((speed) => (
                <Toggle className={styles.speed} key={speed} value={speed}>
                  {speed}×
                </Toggle>
              ))}
            </ToggleGroup>
          </div>
        </>
      ) : (
        <p className={styles.problem} role="alert">
          The recording didn’t load.{" "}
          <Button
            onClick={() => {
              void playback.retry();
            }}
            size="small"
            tone="outline"
          >
            Try again
          </Button>
        </p>
      )}
    </section>
  );
};
