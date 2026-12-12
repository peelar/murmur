import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  GetNotePlayback,
  PlaybackSource,
} from "../../client/fonoteka-browser/queries/get-note-playback.js";
import { FonotekaBrowser } from "../../client/fonoteka-browser/services/fonoteka-browser.js";
import { FonotekaShared } from "../../client/fonoteka-shared/services/fonoteka-shared.js";
import { t } from "../../client/i18n/messages.js";
import { resamplePeaks } from "../../client/peaks.js";
import { icon } from "../components/icon.js";
import { segmented } from "../components/segmented.js";
import { durationLabel } from "../lib/time.js";
import { AttachAudio, AudioReport } from "./attach-audio.js";

export const BARS = 96;

export const SPEEDS = ["1", "1.5", "2"] as const;

const SpeedSchema = Schema.Literals(SPEEDS);

type Speed = typeof SpeedSchema.Type;

const nextSpeed = (speed: Speed): Speed =>
  SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? "1";

export const PlayerMessage = UiSchema.TaggedEnum({
  ClickedPause: {},
  ClickedPlay: {},
  ClickedSpeed: {},
  EndedAudio: {},
  MeasuredAudio: { ms: Schema.Finite },
  MovedPosition: { ms: Schema.Finite },
  PausedAudio: {},
  PickedSpeed: { speed: SpeedSchema },
  ProgressedAudio: { ms: Schema.Finite },
  StartedAudio: {},
});

const fromAudio = (report: typeof AudioReport.Type) =>
  AudioReport.match(report, {
    Ended: () => PlayerMessage.EndedAudio(),
    Measured: ({ ms }) => PlayerMessage.MeasuredAudio({ ms }),
    Paused: () => PlayerMessage.PausedAudio(),
    Playing: () => PlayerMessage.StartedAudio(),
    Progressed: ({ ms }) => PlayerMessage.ProgressedAudio({ ms }),
  });

export const playedBars = (positionMs: number, durationMs: number | null) =>
  durationMs === null || durationMs <= 0
    ? 0
    : Math.round(Math.min(1, positionMs / durationMs) * BARS);

const QUIET = Array.from({ length: BARS }, () => 0);

export const PlayerNoDeps = Html.component({
  message: PlayerMessage,
  model: Schema.Struct({
    measuredMs: Schema.NullOr(Schema.Finite),
    playing: Schema.Boolean,
    positionMs: Schema.Finite,
    seekMs: Schema.Finite,
    seekRequest: Schema.Int,
    speed: SpeedSchema,
  }),
  name: "Player",
  props: Schema.Struct({
    durationMs: Schema.NullOr(Schema.Finite),
    source: PlaybackSource,
  }),
  queries: {
    playback: {
      args: ({ props }) => ({ source: props.source }),
      query: GetNotePlayback,
    },
  },
}).make({
  init: () => ({
    measuredMs: null,
    playing: false,
    positionMs: 0,
    seekMs: 0,
    seekRequest: 0,
    speed: "1" as const,
  }),
  update: {
    ClickedPause: ($) => $.evolve({ playing: false }),
    ClickedPlay: ($) => $.evolve({ playing: true }),
    ClickedSpeed: ($) => $.evolve({ speed: nextSpeed }),
    EndedAudio: ($) =>
      $.evolve({
        playing: false,
        positionMs: 0,
        seekMs: 0,
        seekRequest: (request) => request + 1,
      }),
    MeasuredAudio: ($, { ms }) => $.evolve({ measuredMs: ms }),
    MovedPosition: ($, { ms }) =>
      $.evolve({
        positionMs: ms,
        seekMs: ms,
        seekRequest: (request) => request + 1,
      }),
    PausedAudio: ($) => $.evolve({ playing: false }),
    PickedSpeed: ($, { speed }) => $.evolve({ speed }),
    ProgressedAudio: ($, { ms }) => $.evolve({ positionMs: ms }),
    StartedAudio: ($) => $.evolve({ playing: true }),
  },
  view: (h, model) => {
    const playback = AsyncResult.isSuccess(h.queries.playback)
      ? h.queries.playback.value
      : null;

    const failed = AsyncResult.isFailure(h.queries.playback);

    const durationMs =
      model.measuredMs ?? playback?.durationMs ?? h.props.durationMs;

    const peaks =
      playback === null || playback.peaks.length === 0
        ? QUIET
        : resamplePeaks(playback.peaks, BARS);

    const played = playedBars(model.positionMs, durationMs);

    return h.div
      .class("player")
      .attr("data-playing", model.playing ? "" : undefined)
      .children(
        playback === null
          ? null
          : h.audio
              .class("player-audio")
              .attr("preload", "auto")
              .onMount(
                AttachAudio({
                  playing: model.playing,
                  rate: Number(model.speed),
                  seekMs: model.seekMs,
                  seekRequest: model.seekRequest,
                  src: playback.url,
                }).pipe(Mount.map(fromAudio))
              ),
        h.button
          .class("play")
          .attrs({
            "aria-label": model.playing ? t.player.pause : t.player.play,
            type: "button",
          })
          .disabled(playback === null)
          .on(
            "click",
            model.playing
              ? PlayerMessage.ClickedPause()
              : PlayerMessage.ClickedPlay()
          )
          .children(icon(h, model.playing ? "pause" : "play", 26)),
        h.div.class("wave").children(
          h.svg
            .class("wave-bars")
            .attrs({
              "aria-hidden": "true",
              preserveAspectRatio: "none",
              viewBox: `0 0 ${BARS * 3} 100`,
            })
            .children(
              peaks.map((peak, index) => {
                const height = Math.max(8, Math.round(peak * 100));

                return h.rect
                  .class(index < played ? "wave-bar played" : "wave-bar")
                  .attrs({
                    height: String(height),
                    rx: "1",
                    width: "2",
                    x: String(index * 3),
                    y: String((100 - height) / 2),
                  });
              })
            ),
          h.input
            .class("scrub")
            .attrs({
              "aria-label": t.player.position,
              "aria-valuetext": durationLabel(model.positionMs),
              max: String(durationMs ?? 0),
              min: "0",
              step: "100",
              type: "range",
            })
            .disabled(playback === null)
            .value(String(Math.round(model.positionMs)))
            .on("input", ({ value }) =>
              PlayerMessage.MovedPosition({ ms: Number(value) })
            )
        ),
        failed
          ? h.span
              .class("time")
              .attr("role", "alert")
              .children(t.player.didntLoad)
          : h.span
              .class("time")
              .children(
                h.b(durationLabel(model.positionMs)),
                ` / ${durationMs === null ? "–:––" : durationLabel(durationMs)}`
              ),
        segmented(h, {
          className: "speed",
          key: "speed",
          label: t.player.speed,
          onPick: (speed) => PlayerMessage.PickedSpeed({ speed }),
          segments: SPEEDS.map((speed) => ({
            label: `${speed}×`,
            value: speed,
          })),
          value: model.speed,
        }),
        h.button
          .class("speed-cycle")
          .attrs({ "aria-label": `Speed ${model.speed}×`, type: "button" })
          .on("click", PlayerMessage.ClickedSpeed())
          .children(`${model.speed}×`)
      );
  },
});

export const Player = PlayerNoDeps.pipe(
  Component.provide(
    GetNotePlayback.layer.pipe(
      Layer.provide(Layer.mergeAll(FonotekaBrowser.layer, FonotekaShared.layer))
    )
  )
);
