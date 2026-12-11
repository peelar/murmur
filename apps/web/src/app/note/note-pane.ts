import { Layer, Option, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog, Menu } from "effect/ui/kit";

import { NoteIdSchema } from "../../client/domain/note.js";
import type { Note } from "../../client/domain/note.js";
import { SessionSchema } from "../../client/domain/session.js";
import type { Session } from "../../client/domain/session.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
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
  ClosedShare: {},
  ConfirmedDelete: {},
  FailedDelete: { reason: Schema.String },
  FailedVisibility: { reason: Schema.String },
  OpenedDeleteDialog: {},
  OpenedShare: {},
  PickedShare: { visibility: VisibilitySchema },
  SucceededDelete: {},
  SucceededVisibility: {},
});

export const NotePaneEvents = UiSchema.TaggedEnum({
  ChangedVisibility: { noteId: NoteIdSchema },
  Deleted: {},
});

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
    shareOpen: Schema.Boolean,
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
        : t.note.title
    ),
  ],
  init: ($) =>
    $.set({
      confirming: false,
      deleting: false,
      error: null,
      shareOpen: false,
    }).run(MarkNoteOpened.make({ noteId: $.props.noteId })),
  update: {
    ClosedDeleteDialog: ($) =>
      $.model.deleting ? $.model : $.evolve({ confirming: false }),
    ClosedShare: ($) => $.evolve({ shareOpen: false }),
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
                  NotePaneMessage.FailedDelete({
                    reason: describeFailure(error),
                  }),
                onSuccess: () => NotePaneMessage.SucceededDelete(),
              })
            )
          ),
    FailedDelete: ($, { reason }) =>
      $.evolve({
        confirming: false,
        deleting: false,
        error: t.note.deleteFailed(reason),
      }),
    FailedVisibility: ($, { reason }) =>
      $.evolve({ error: t.note.visibilityFailed(reason) }),
    OpenedDeleteDialog: ($) => $.evolve({ confirming: true, error: null }),
    OpenedShare: ($) => $.evolve({ error: null, shareOpen: true }),
    PickedShare: ($, { visibility }) => {
      const current = AsyncResult.isSuccess($.queries.note)
        ? $.queries.note.value.visibility
        : null;

      if (current === visibility) {
        return $.evolve({ error: null, shareOpen: false });
      }

      return $.evolve({ error: null, shareOpen: false })
        .emit(NotePaneEvents.ChangedVisibility({ noteId: $.props.noteId }))
        .run(
          SetNoteVisibility.make({
            params: { noteId: $.props.noteId },
            payload: { visibility },
          }).pipe(
            Command.match({
              onFailure: (error) =>
                NotePaneMessage.FailedVisibility({
                  reason: describeFailure(error),
                }),
              onSuccess: () => NotePaneMessage.SucceededVisibility(),
            })
          )
        );
    },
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
                  .attrs({ "aria-label": t.note.deleteNote, type: "button" })
              )
              .children(icon(h, "trash", 22)),
            dialog.portal(h.div)?.children(
              dialog.backdrop(h.div.class("dialog-backdrop")),
              dialog.viewport(h.div.class("dialog-viewport")).children(
                dialog.popup(h.div.class("dialog")).children(
                  dialog
                    .title(h.h2.class("dialog-title"))
                    .children(t.note.deleteTitle),
                  dialog
                    .description(h.p.class("dialog-text"))
                    .children(t.note.deleteText),
                  h.div.class("dialog-actions").children(
                    dialog
                      .initialFocus(
                        dialog.close(
                          h.button.class("button").attr("type", "button")
                        )
                      )
                      .children(t.common.cancel),
                    h.button
                      .class("button danger")
                      .attr("type", "button")
                      .disabled(model.deleting)
                      .on("click", NotePaneMessage.ConfirmedDelete())
                      .children(
                        model.deleting ? t.note.deleting : t.note.delete
                      )
                  )
                )
              )
            )
          ),
      });

    const shareControl = (note: Note) => {
      if (!canChangeAudience(note, viewer)) {
        return h.span
          .class("audience-label")
          .children(icon(h, audienceOf(note).icon, 16), audienceOf(note).label);
      }

      const shared = note.visibility === "workspace";

      const items = AUDIENCES.map((option) => ({
        checked: option.value === note.visibility,
        disabled: option.value === "link",
        label: option.menuLabel,
        value: option.value,
      }));

      return Menu(h, {
        key: "share",
        onEmit: (event) => {
          if (Predicate.isTagged(event, "Picked")) {
            return event.value === "private" || event.value === "workspace"
              ? NotePaneMessage.PickedShare({ visibility: event.value })
              : NotePaneMessage.ClosedShare();
          }

          if (Predicate.isTagged(event, "RequestedOpen")) {
            return NotePaneMessage.OpenedShare();
          }

          return Predicate.isTagged(event, "RequestedClose")
            ? NotePaneMessage.ClosedShare()
            : undefined;
        },
        props: {
          align: "end",
          disabled: h.isRunning(SetNoteVisibility),
          items,
          open: model.shareOpen,
        },
        view: (menu) =>
          h.div.class("share-anchor").children(
            menu
              .trigger({
                element: h.button.class("pill share-button").attrs({
                  "aria-label": shared
                    ? t.note.shareSharedToFamily
                    : t.note.share,
                  "data-active": shared ? "" : undefined,
                  type: "button",
                }),
              })
              .children(
                icon(h, shared ? "users" : "lock", 16),
                h.span
                  .class("pill-text")
                  .children(shared ? t.note.family : t.note.share),
                icon(h, "caret", 15)
              ),
            menu.positioner(h.div.class("menu-positioner")).children(
              menu.popup(h.div.class("menu share-menu")).children(
                h.div
                  .class("share-menu-head")
                  .children(
                    shared ? t.note.sharedToFamily : t.note.privateNote
                  ),
                menu.radioGroup(h.div.class("share-menu-group")).children(
                  AUDIENCES.map((option) =>
                    menu
                      .radioItem({
                        element: h.div.class("menu-item share-item"),
                        value: option.value,
                      })
                      .children(
                        h.span
                          .class("share-item-icon")
                          .children(icon(h, option.icon, 18)),
                        h.span
                          .class("share-item-copy")
                          .children(
                            h.span
                              .class("share-item-title")
                              .children(option.menuLabel),
                            h.span
                              .class("share-item-desc")
                              .children(option.description)
                          ),
                        menu
                          .radioItemIndicator({
                            element: h.span.class("share-item-check"),
                            value: option.value,
                          })
                          ?.children(icon(h, "check", 18))
                      )
                  )
                )
              )
            )
          ),
      });
    };

    const noteHead = (meta: string, note: Note | null) =>
      h.header.class("note-head").children(
        h.a
          .class("icon-button back")
          .attrs({ "aria-label": t.note.backToNotes, href: h.props.closeHref })
          .children(icon(h, "back", 22)),
        h.span.class("note-meta").children(meta),
        h.span.class("spacer"),
        note === null ? null : shareControl(note),
        note !== null && canDelete(note, viewer) ? deleteDialog() : null,
        h.a
          .class("icon-button close")
          .attrs({ "aria-label": t.note.close, href: h.props.closeHref })
          .children(icon(h, "close", 22))
      );

    const transcript = (note: Note) => {
      const progress = progressLabel(note);

      if (progress !== null) {
        return h.p.class("transcript-quiet").children(`${progress}…`);
      }

      const paragraphs = paragraphsOf(note.transcript ?? "");

      return paragraphs.length === 0
        ? h.p.class("transcript-quiet").children(t.note.noWords)
        : h.div
            .class("transcript")
            .children(paragraphs.map((text) => h.p(text)));
    };

    return AsyncResult.match(h.queries.note, {
      onFailure: (failure) =>
        h.article.class("note").children(
          noteHead("", null),
          h.p
            .class("note-missing")
            .attr("role", "alert")
            .children(
              Option.exists(
                AsyncResult.error(failure),
                Predicate.isTagged("NoteNotFound")
              )
                ? t.note.gone
                : t.note.didntLoad
            )
        ),
      onInitial: () =>
        h.article
          .class("note loading")
          .attr("aria-busy", "true")
          .children(
            noteHead("", null),
            h.div.class("note-title-skeleton"),
            h.div.class("player-skeleton")
          ),
      onSuccess: ({ value: note }) =>
        h.article.class("note").children(
          noteHead(
            `${momentLabel(note.recordedAt, currentTime())} · ${recorderName(note)}`,
            note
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
          note.tags.length === 0
            ? null
            : h.div.class("note-under").children(
                h.ul
                  .class("note-tags")
                  .attr("aria-label", t.note.tags)
                  .children(
                    note.tags.map((tag) =>
                      h.li
                        .key(tag)
                        .class("tag")
                        .attr("data-tone", toneOf(tag, taxonomy))
                        .children(displayName(tag))
                    )
                  )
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
