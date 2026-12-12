import { Layer, Option, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { PlaybackSource } from "../../client/fonoteka-browser/queries/get-note-playback.js";
import { GetSharedNote } from "../../client/fonoteka-shared/queries/get-shared-note.js";
import { FonotekaShared } from "../../client/fonoteka-shared/services/fonoteka-shared.js";
import { t } from "../../client/i18n/messages.js";
import { headingOf, paragraphsOf, progressLabel } from "../lib/notes.js";
import { currentTime, momentLabel } from "../lib/time.js";
import { Player } from "../note/player.js";

export const SharedNotePageNoDeps = Html.component({
  message: UiSchema.TaggedEnum({}),
  model: Schema.Struct({}),
  name: "SharedNotePage",
  props: Schema.Struct({ token: Schema.String }),
  queries: {
    note: {
      args: ({ props }) => ({ params: { token: props.token }, query: {} }),
      query: GetSharedNote,
    },
  },
}).make({
  head: ({ queries }) => [
    Head.title(
      AsyncResult.isSuccess(queries.note)
        ? headingOf(queries.note.value).title
        : t.shared.title
    ),
  ],
  init: () => ({}),
  update: {},
  view: (h) => {
    const body = AsyncResult.match(h.queries.note, {
      onFailure: (failure) =>
        h.p
          .class("note-missing")
          .attr("role", "alert")
          .children(
            Option.exists(
              AsyncResult.error(failure),
              Predicate.isTagged("ShareLinkNotFound")
            )
              ? t.errors.shareLinkNotFound
              : t.note.didntLoad
          ),
      onInitial: () =>
        h.div
          .class("shared-note loading")
          .attr("aria-busy", "true")
          .children(
            h.div.class("note-title-skeleton"),
            h.div.class("player-skeleton")
          ),
      onSuccess: ({ value: note }) => {
        const progress = progressLabel(note);
        const paragraphs = paragraphsOf(note.transcript ?? "");

        const words =
          paragraphs.length === 0
            ? h.p.class("transcript-quiet").children(t.note.noWords)
            : h.div
                .class("transcript")
                .children(paragraphs.map((text) => h.p(text)));

        return h.article.class("shared-note").children(
          h.p
            .class("shared-from")
            .children(
              note.recordedBy === null
                ? t.shared.fromSomeone
                : t.shared.from(note.recordedBy)
            ),
          h.h1.class("note-title").children(headingOf(note).title),
          h.p
            .class("shared-when")
            .children(momentLabel(note.recordedAt, currentTime())),
          Player(h, {
            key: h.props.token,
            props: {
              durationMs: note.durationMs,
              source: PlaybackSource.ShareLink({ token: h.props.token }),
            },
          }),
          progress === null
            ? words
            : h.p.class("transcript-quiet").children(`${progress}…`)
        );
      },
    });

    return h.main
      .class("shared")
      .children(
        h.p.class("wordmark shared-wordmark").children("Fonoteka"),
        body,
        h.p.class("shared-foot").children(t.shared.kept)
      );
  },
});

export const SharedNotePage = SharedNotePageNoDeps.pipe(
  Component.provide(
    GetSharedNote.layer.pipe(Layer.provide(FonotekaShared.layer))
  )
);
