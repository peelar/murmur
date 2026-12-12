import type { Html } from "effect/ui/html";

import type { Note } from "../../client/domain/note.js";
import { t } from "../../client/i18n/messages.js";
import { icon } from "../components/icon.js";
import { headingOf } from "../lib/notes.js";
import { dayLabel, durationLabel, momentLabel } from "../lib/time.js";
import type { NoteMarks } from "../note-marks/note-marks.js";
import type { Replay, ReplayStep } from "./feed.js";
import { isNew, recorderName } from "./timeline-view.js";

export interface Listening {
  readonly noteId: string;
  readonly playing: boolean;
  readonly positionMs: number;
}

export interface FeedOptions<M> {
  readonly failed: boolean;
  readonly hrefOf: (note: Note) => string;
  readonly listening: Listening | null;
  readonly marks: NoteMarks | undefined;
  readonly now: number;
  readonly onOpen: (note: Note) => M;
  readonly onPause: () => M;
  readonly onPlay: (note: Note) => M;
  readonly top: {
    readonly family: readonly Note[];
    readonly replay: Replay | null;
  } | null;
}

export const stepLabel = (step: ReplayStep) => {
  if (step.unit === "years") {
    return t.feed.yearsAgo(step.count);
  }

  if (step.unit === "weeks") {
    return t.feed.weekAgo;
  }

  if (step.count === 6) {
    return t.feed.sixMonthsAgo;
  }

  return step.count === 3 ? t.feed.threeMonthsAgo : t.feed.monthAgo;
};

export const feed = <M>(h: Html.H<M>, options: FeedOptions<M>) => {
  const { failed, listening, marks, now, top } = options;

  if (top === null || (top.family.length === 0 && top.replay === null)) {
    return null;
  }

  const { family, replay } = top;

  const item = (note: Note, when: string, fresh: boolean) => {
    const active = listening?.noteId === note.id ? listening : null;
    const sounding = active !== null && active.playing && !failed;
    const { title } = headingOf(note);

    const length =
      note.durationMs === null ? "" : durationLabel(note.durationMs);

    const time = () => {
      if (active !== null && failed) {
        return h.span.attr("role", "alert").children(t.player.didntLoad);
      }

      return active !== null && (active.playing || active.positionMs > 0)
        ? `${durationLabel(active.positionMs)} / ${length}`
        : length;
    };

    return h.div
      .class("feed-item")
      .attr("data-playing", sounding ? "" : undefined)
      .children(
        h.button
          .class("feed-play")
          .attrs({
            "aria-label": sounding ? t.feed.pause(title) : t.feed.play(title),
            type: "button",
          })
          .on("click", sounding ? options.onPause() : options.onPlay(note))
          .children(icon(h, sounding ? "pause" : "play", 20)),
        h.div
          .class("feed-main")
          .children(
            h.h3
              .class("feed-title")
              .children(
                fresh
                  ? h.span
                      .class("new-mark")
                      .attrs({ "aria-label": t.timeline.new, role: "img" })
                  : null,
                h.a
                  .class("feed-title-text")
                  .attr("href", options.hrefOf(note))
                  .on("click", options.onOpen(note))
                  .children(title)
              ),
            h.div.class("feed-meta").children(`${recorderName(note)} · ${when}`)
          ),
        h.b.class("feed-time").children(time())
      );
  };

  return h.div.class("feed").children(
    family.length === 0
      ? null
      : h.section
          .class("feed-family")
          .attr("aria-label", t.feed.newFromFamily)
          .children(
            h.h2.class("feed-label").children(t.feed.newFromFamily),
            h.ul
              .class("feed-items")
              .children(
                family.map((note) =>
                  h.li
                    .key(note.id)
                    .children(
                      item(
                        note,
                        momentLabel(note.recordedAt, now),
                        isNew(note, marks)
                      )
                    )
                )
              )
          ),
    replay === null
      ? null
      : h.section
          .class("feed-replay")
          .attr("aria-label", t.feed.fromBefore)
          .children(
            h.h2.class("feed-label").children(stepLabel(replay.step)),
            item(replay.note, dayLabel(replay.note.recordedAt, now), false)
          )
  );
};
