import { Layer, Option, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { NoteIdSchema } from "../../client/domain/note.js";
import type { Note } from "../../client/domain/note.js";
import { SessionSchema } from "../../client/domain/session.js";
import type { Session } from "../../client/domain/session.js";
import { DeleteNote } from "../../client/murmur-browser/commands/delete-note.js";
import { SetNoteVisibility } from "../../client/murmur-browser/commands/set-note-visibility.js";
import { GetNote } from "../../client/murmur-browser/queries/get-note.js";
import { ListTaxonomy } from "../../client/murmur-browser/queries/list-taxonomy.js";
import { MurmurBrowser } from "../../client/murmur-browser/services/murmur-browser.js";
import {
  headingOf,
  paragraphsOf,
  progressLabel,
} from "../../features/lib/notes.js";
import { displayName } from "../../features/lib/tags.js";
import { currentTime, momentLabel } from "../../features/lib/time.js";
import { icon } from "../components/icon.js";
import { segmented } from "../components/segmented.js";
import { MarkNoteOpened } from "../note-marks/mark-note-opened.js";
import { NoteMarksStore } from "../note-marks/note-marks-store.js";
import { recorderName } from "../timeline/timeline-view.js";
import {
  AUDIENCES,
  audienceOf,
  canChangeAudience,
  canDelete,
} from "./note-view.js";
import { Player } from "./player.js";

const VisibilitySchema = Schema.Literals(["private", "workspace"]);

export const NotePaneMessage = UiSchema.TaggedEnum({
  ClosedDeleteDialog: {},
  ConfirmedDelete: {},
  FailedDelete: { reason: Schema.String },
  FailedVisibility: { reason: Schema.String },
  OpenedDeleteDialog: {},
  PickedAudience: { visibility: VisibilitySchema },
  SucceededDelete: {},
  SucceededVisibility: {},
});

export const NotePaneEvents = UiSchema.TaggedEnum({ Deleted: {} });

const toneOf = (
  tag: string,
  taxonomy: readonly { readonly tag: string; readonly tone: string }[]
) => taxonomy.find((entry) => entry.tag === tag)?.tone ?? "none";

export const NotePaneNoDeps = Html.component({
  events: NotePaneEvents,
  message: NotePaneMessage,
  model: Schema.Struct({
    confirming: Schema.Boolean,
    deleting: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
  }),
  name: "NotePane",
  props: Schema.Struct({
    closeHref: Schema.String,
    noteId: NoteIdSchema,
    viewer: SessionSchema,
  }),
  queries: {
    note: {
      args: ({ props }) => ({ params: { noteId: props.noteId }, query: {} }),
      query: GetNote,
    },
    taxonomy: { args: () => ({ query: {} }), query: ListTaxonomy },
  },
}).make({
  head: ({ queries }) => [
    Head.title(
      AsyncResult.isSuccess(queries.note)
        ? headingOf(queries.note.value).title
        : "Note"
    ),
  ],
  init: ($) =>
    $.set({ confirming: false, deleting: false, error: null }).run(
      MarkNoteOpened.make({ noteId: $.props.noteId })
    ),
  update: {
    ClosedDeleteDialog: ($) =>
      $.model.deleting ? $.model : $.evolve({ confirming: false }),
    ConfirmedDelete: ($) =>
      $.model.deleting
        ? $.model
        : $.evolve({ deleting: true, error: null }).run(
            DeleteNote.make({
              params: { noteId: $.props.noteId },
              query: {},
            }).pipe(
              Command.match({
                onFailure: (error) =>
                  NotePaneMessage.FailedDelete({ reason: error.message }),
                onSuccess: () => NotePaneMessage.SucceededDelete(),
              })
            )
          ),
    FailedDelete: ($, { reason }) =>
      $.evolve({
        confirming: false,
        deleting: false,
        error: `The note wasn't deleted: ${reason}`,
      }),
    FailedVisibility: ($, { reason }) =>
      $.evolve({ error: `Who can hear this note didn't change: ${reason}` }),
    OpenedDeleteDialog: ($) => $.evolve({ confirming: true, error: null }),
    PickedAudience: ($, { visibility }) =>
      $.evolve({ error: null }).run(
        SetNoteVisibility.make({
          params: { noteId: $.props.noteId },
          payload: { visibility },
        }).pipe(
          Command.match({
            onFailure: (error) =>
              NotePaneMessage.FailedVisibility({ reason: error.message }),
            onSuccess: () => NotePaneMessage.SucceededVisibility(),
          })
        )
      ),
    SucceededDelete: ($) =>
      $.evolve({ confirming: false, deleting: false }).emit(
        NotePaneEvents.Deleted()
      ),
    SucceededVisibility: ($) => $.model,
  },
  view: (h, model) => {
    const viewer: Session = h.props.viewer;

    const taxonomy = AsyncResult.isSuccess(h.queries.taxonomy)
      ? h.queries.taxonomy.value.tags
      : [];

    const deleteDialog = () =>
      AlertDialog(h, {
        key: "delete",
        onEmit: (event) => {
          if (Predicate.isTagged(event, "RequestedOpen")) {
            return NotePaneMessage.OpenedDeleteDialog();
          }

          return Predicate.isTagged(event, "RequestedClose")
            ? NotePaneMessage.ClosedDeleteDialog()
            : undefined;
        },
        props: { open: model.confirming },
        view: (dialog) =>
          h.div.class("dialog-anchor").children(
            dialog
              .trigger(
                h.button
                  .class("icon-button danger")
                  .attrs({ "aria-label": "Delete note", type: "button" })
              )
              .children(icon(h, "trash", 22)),
            dialog.portal(h.div)?.children(
              dialog.backdrop(h.div.class("dialog-backdrop")),
              dialog.viewport(h.div.class("dialog-viewport")).children(
                dialog.popup(h.div.class("dialog")).children(
                  dialog
                    .title(h.h2.class("dialog-title"))
                    .children("Delete this note?"),
                  dialog
                    .description(h.p.class("dialog-text"))
                    .children(
                      "The recording and its transcript are removed for everyone. This can't be undone."
                    ),
                  h.div.class("dialog-actions").children(
                    dialog
                      .initialFocus(
                        dialog.close(
                          h.button.class("button").attr("type", "button")
                        )
                      )
                      .children("Cancel"),
                    h.button
                      .class("button danger")
                      .attr("type", "button")
                      .disabled(model.deleting)
                      .on("click", NotePaneMessage.ConfirmedDelete())
                      .children(model.deleting ? "Deleting" : "Delete")
                  )
                )
              )
            )
          ),
      });

    const closeLinks = (meta: string, deletable: boolean) =>
      h.header.class("note-head").children(
        h.a
          .class("icon-button back")
          .attrs({ "aria-label": "Back to notes", href: h.props.closeHref })
          .children(icon(h, "back", 22)),
        h.span.class("note-meta").children(meta),
        h.span.class("spacer"),
        deletable ? deleteDialog() : null,
        h.a
          .class("icon-button close")
          .attrs({ "aria-label": "Close note", href: h.props.closeHref })
          .children(icon(h, "close", 22))
      );

    const audience = (note: Note) =>
      canChangeAudience(note, viewer)
        ? segmented(h, {
            className: "audience",
            disabled: h.isRunning(SetNoteVisibility),
            key: "audience",
            label: "Who can hear this note",
            onPick: (value) =>
              value === "link"
                ? NotePaneMessage.SucceededVisibility()
                : NotePaneMessage.PickedAudience({ visibility: value }),
            segments: AUDIENCES.map((option) => ({
              disabled: option.value === "link",
              icon: option.icon,
              label: option.label,
              short: option.short,
              value: option.value,
            })),
            value: note.visibility,
          })
        : h.span
            .class("audience-label")
            .children(
              icon(h, audienceOf(note).icon, 18),
              audienceOf(note).label
            );

    const transcript = (note: Note) => {
      const progress = progressLabel(note);

      if (progress !== null) {
        return h.p.class("transcript-quiet").children(`${progress}…`);
      }

      const paragraphs = paragraphsOf(note.transcript ?? "");

      return paragraphs.length === 0
        ? h.p.class("transcript-quiet").children("No words in this recording.")
        : h.div
            .class("transcript")
            .children(paragraphs.map((text) => h.p(text)));
    };

    return AsyncResult.match(h.queries.note, {
      onFailure: (failure) =>
        h.article.class("note").children(
          closeLinks("", false),
          h.p
            .class("note-missing")
            .attr("role", "alert")
            .children(
              Option.exists(
                AsyncResult.error(failure),
                Predicate.isTagged("NoteNotFound")
              )
                ? "This note isn't here. It may have been deleted."
                : "The note didn't load. Check the connection and try again."
            )
        ),
      onInitial: () =>
        h.article
          .class("note loading")
          .attr("aria-busy", "true")
          .children(
            closeLinks("", false),
            h.div.class("note-title-skeleton"),
            h.div.class("player-skeleton")
          ),
      onSuccess: ({ value: note }) =>
        h.article.class("note").children(
          closeLinks(
            `${momentLabel(note.recordedAt, currentTime())} · ${recorderName(note)}`,
            canDelete(note, viewer)
          ),
          model.error === null
            ? null
            : h.p
                .class("note-error")
                .attr("role", "alert")
                .children(model.error),
          h.h1.class("note-title").children(headingOf(note).title),
          Player(h, {
            key: note.id,
            props: { durationMs: note.durationMs, noteId: note.id },
          }),
          h.div.class("note-under").children(
            h.ul
              .class("note-tags")
              .attr("aria-label", "Tags")
              .children(
                note.tags.map((tag) =>
                  h.li
                    .key(tag)
                    .class("tag")
                    .attr("data-tone", toneOf(tag, taxonomy))
                    .children(displayName(tag))
                )
              ),
            audience(note)
          ),
          transcript(note)
        ),
    });
  },
});

export const NotePane = NotePaneNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      DeleteNote.layer,
      GetNote.layer,
      ListTaxonomy.layer,
      SetNoteVisibility.layer
    ).pipe(Layer.provide(MurmurBrowser.layer))
  ),
  Component.provide(
    MarkNoteOpened.layer.pipe(Layer.provide(NoteMarksStore.layer))
  )
);
