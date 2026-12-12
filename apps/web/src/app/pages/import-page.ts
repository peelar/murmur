import { Layer, Predicate, Schema } from "effect";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";

import { NoteIdSchema } from "../../client/domain/note.js";
import type { NoteId } from "../../client/domain/note.js";
import { SessionSchema } from "../../client/domain/session.js";
import { CaptureNote } from "../../client/fonoteka-browser/commands/capture-note.js";
import { FonotekaBrowser } from "../../client/fonoteka-browser/services/fonoteka-browser.js";
import { t } from "../../client/i18n/messages.js";
import { ImportFiles } from "../import/import-files.js";
import { PrepareRecording } from "../import/prepare-recording.js";
import { ReadRecordings, RecordingSchema } from "../import/read-recordings.js";
import { UploadRecording } from "../import/upload-recording.js";
import { currentTime, momentLabel } from "../lib/time.js";
import { IdempotencyKeySchema } from "../record/keep-take.js";
import { AppRoute } from "../routes.js";

export const ACCEPTED_FILES = "audio/*,.m4a,.mp3,.wav,.ogg,.flac";

export const ImportState = UiSchema.TaggedEnum({
  AlreadyImported: { noteId: NoteIdSchema },
  Converting: {},
  Imported: { noteId: NoteIdSchema },
  Skipped: { reason: Schema.String },
  Uploading: {},
  Waiting: {},
});

const RowSchema = Schema.Struct({
  ...RecordingSchema.fields,
  state: ImportState,
});

type Row = typeof RowSchema.Type;

export const ImportPageMessage = UiSchema.TaggedEnum({
  CancelledLeave: {},
  ChoseFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  ClickedStart: {},
  ConfirmedLeave: {},
  PreparedRecording: { id: Schema.Int, key: IdempotencyKeySchema },
  ReadFiles: { recordings: Schema.Array(RecordingSchema) },
  SkippedRecording: { id: Schema.Int, reason: Schema.String },
  TriedToLeave: { attempt: Router.Attempt },
  UploadedRecording: {
    duplicate: Schema.Boolean,
    id: Schema.Int,
    noteId: NoteIdSchema,
  },
});

const isWaiting = (row: Row) => Predicate.isTagged(row.state, "Waiting");

const isUnderway = (row: Row) =>
  Predicate.isTagged(row.state, "Converting") ||
  Predicate.isTagged(row.state, "Uploading");

const isSettled = (row: Row) => !isWaiting(row) && !isUnderway(row);

const withState = (
  rows: readonly Row[],
  id: number,
  state: typeof ImportState.Type
) => rows.map((row) => (row.id === id ? { ...row, state } : row));

const prepare = (id: number, owner: string) =>
  PrepareRecording.make({ id, owner }).pipe(
    Command.match({
      onFailure: (reason) => ImportPageMessage.SkippedRecording({ id, reason }),
      onSuccess: (key) => ImportPageMessage.PreparedRecording({ id, key }),
    })
  );

const noteHref = (noteId: NoteId) =>
  AppRoute.Note.href({
    params: { noteId },
    search: { show: "all", tag: [] },
  });

export const ImportPageNoDeps = Html.component({
  message: ImportPageMessage,
  model: Schema.Struct({
    leaving: Schema.NullOr(Router.Attempt),
    rows: Schema.Array(RowSchema),
    running: Schema.Boolean,
  }),
  name: "ImportPage",
  props: Schema.Struct({ viewer: SessionSchema }),
  restore: false,
}).make({
  head: () => [Head.title(t.app.importRecordings)],
  init: () => ({ leaving: null, rows: [], running: false }),
  subscriptions: ({ model }) => [
    model.running &&
      Router.blocked("import", (attempt) =>
        ImportPageMessage.TriedToLeave({ attempt })
      ),
  ],
  update: {
    CancelledLeave: ($) => $.evolve({ leaving: null }),
    ChoseFiles: ($, { files }) =>
      $.model.running || files.length === 0
        ? $.model
        : $.run(
            ReadRecordings.make({ files }).pipe(
              Command.map((recordings) =>
                ImportPageMessage.ReadFiles({ recordings })
              )
            )
          ),
    ClickedStart: ($) => {
      const next = $.model.running ? undefined : $.model.rows.find(isWaiting);

      return next === undefined
        ? $.model
        : $.evolve({
            rows: (rows) => withState(rows, next.id, ImportState.Converting()),
            running: true,
          }).run(prepare(next.id, $.props.viewer.id));
    },
    ConfirmedLeave: ($) => {
      const { leaving } = $.model;

      return leaving === null
        ? $.model
        : $.evolve({
            leaving: null,
            rows: (rows) =>
              rows.map((row) =>
                isUnderway(row) ? { ...row, state: ImportState.Waiting() } : row
              ),
            running: false,
          }).run(
            Command.interrupt(PrepareRecording),
            Command.interrupt(UploadRecording),
            Router.Retry.make({ attempt: leaving }).pipe(Command.asNoop)
          );
    },
    PreparedRecording: ($, { id, key }) => {
      const row = $.model.rows.find((candidate) => candidate.id === id);

      return row === undefined || !Predicate.isTagged(row.state, "Converting")
        ? $.model
        : $.evolve({
            rows: (rows) => withState(rows, id, ImportState.Uploading()),
          }).run(
            UploadRecording.make({ id, key, recordedAt: row.recordedAt }).pipe(
              Command.match({
                onFailure: (reason) =>
                  ImportPageMessage.SkippedRecording({ id, reason }),
                onSuccess: ({ duplicate, noteId }) =>
                  ImportPageMessage.UploadedRecording({
                    duplicate,
                    id,
                    noteId,
                  }),
              })
            )
          );
    },
    ReadFiles: ($, { recordings }) =>
      $.model.running
        ? $.model
        : $.evolve({
            rows: () =>
              recordings.map((recording) => ({
                ...recording,
                state: ImportState.Waiting(),
              })),
          }),
    SkippedRecording: ($, { id, reason }) => {
      if (!$.model.rows.some((row) => row.id === id && isUnderway(row))) {
        return $.model;
      }

      const rows = withState($.model.rows, id, ImportState.Skipped({ reason }));

      const next = rows.find(isWaiting);

      return next === undefined
        ? $.evolve({ rows: () => rows, running: false })
        : $.evolve({
            rows: () => withState(rows, next.id, ImportState.Converting()),
          }).run(prepare(next.id, $.props.viewer.id));
    },
    TriedToLeave: ($, { attempt }) => $.evolve({ leaving: () => attempt }),
    UploadedRecording: ($, { duplicate, id, noteId }) => {
      if (
        !$.model.rows.some(
          (row) => row.id === id && Predicate.isTagged(row.state, "Uploading")
        )
      ) {
        return $.model;
      }

      const rows = withState(
        $.model.rows,
        id,
        duplicate
          ? ImportState.AlreadyImported({ noteId })
          : ImportState.Imported({ noteId })
      );

      const next = rows.find(isWaiting);

      return next === undefined
        ? $.evolve({ rows: () => rows, running: false })
        : $.evolve({
            rows: () => withState(rows, next.id, ImportState.Converting()),
          }).run(prepare(next.id, $.props.viewer.id));
    },
  },
  view: (h, model) => {
    const now = currentTime();
    const settled = model.rows.filter(isSettled);

    const count = (tag: (typeof ImportState.Type)["_tag"]) =>
      model.rows.filter((row) => Predicate.isTagged(row.state, tag)).length;

    const progress = () => {
      if (model.running) {
        return t.importing.progress(
          Math.min(settled.length + 1, model.rows.length),
          model.rows.length
        );
      }

      return settled.length === 0
        ? ""
        : t.importing.summary(
            count("Imported"),
            count("AlreadyImported"),
            count("Skipped")
          );
    };

    const stateOf = (row: Row) =>
      ImportState.match(row.state, {
        AlreadyImported: ({ noteId }) =>
          h.a
            .class("import-state")
            .attr("href", noteHref(noteId))
            .children(t.importing.alreadyImported),
        Converting: () =>
          h.span.class("import-state").children(t.importing.converting),
        Imported: ({ noteId }) =>
          h.a
            .class("import-state")
            .attr("href", noteHref(noteId))
            .children(t.importing.imported),
        Skipped: () =>
          h.span.class("import-state").children(t.importing.skipped),
        Uploading: () =>
          h.span.class("import-state").children(t.importing.uploading),
        Waiting: () =>
          h.span.class("import-state").children(t.importing.waiting),
      });

    const leaveDialog = AlertDialog(h, {
      key: "leave",
      onEmit: (event) =>
        Predicate.isTagged(event, "RequestedClose")
          ? ImportPageMessage.CancelledLeave()
          : undefined,
      props: { open: model.leaving !== null },
      view: (dialog) =>
        h.div
          .class("dialog-anchor")
          .children(
            dialog
              .portal(h.div)
              ?.children(
                dialog.backdrop(h.div.class("dialog-backdrop")),
                dialog
                  .viewport(h.div.class("dialog-viewport"))
                  .children(
                    dialog
                      .popup(h.div.class("dialog"))
                      .children(
                        dialog
                          .title(h.h2.class("dialog-title"))
                          .children(t.importing.leaveTitle),
                        dialog
                          .description(h.p.class("dialog-text"))
                          .children(t.importing.leaveText),
                        h.div
                          .class("dialog-actions")
                          .children(
                            dialog
                              .initialFocus(
                                dialog.close(
                                  h.button
                                    .class("button")
                                    .attr("type", "button")
                                )
                              )
                              .children(t.importing.stay),
                            h.button
                              .class("button danger")
                              .attr("type", "button")
                              .on("click", ImportPageMessage.ConfirmedLeave())
                              .children(t.importing.leave)
                          )
                      )
                  )
              )
          ),
    });

    return h.main.class("settings").children(
      h.div.class("settings-page").children(
        h.section
          .class("settings-section")
          .attr("aria-labelledby", "import-title")
          .children(
            h.h1
              .class("settings-title")
              .attr("id", "import-title")
              .children(t.app.importRecordings),
            h.p.children(t.importing.intro),
            h.p.class("settings-note").children(t.importing.dates),
            h.div.class("import-actions").children(
              h.label
                .class("button import-choose")
                .attr("data-disabled", model.running ? "" : undefined)
                .children(
                  t.importing.choose,
                  h.input
                    .class("visually-hidden")
                    .attrs({
                      accept: ACCEPTED_FILES,
                      multiple: "",
                      type: "file",
                    })
                    .disabled(model.running)
                    .value("")
                    .on("change", ({ files }) =>
                      ImportPageMessage.ChoseFiles({ files })
                    )
                ),
              model.rows.some(isWaiting) && !model.running
                ? h.button
                    .class("button primary")
                    .attr("type", "button")
                    .on("click", ImportPageMessage.ClickedStart())
                    .children(t.importing.start)
                : null
            ),
            h.output.class("import-progress").children(progress())
          ),
        model.rows.length === 0
          ? null
          : h.section.class("settings-section").children(
              h.ul.class("import-list").children(
                model.rows.map((row) =>
                  h.li
                    .key(String(row.id))
                    .class("import-row")
                    .attr("data-state", row.state._tag)
                    .children(
                      h.span
                        .class("import-file")
                        .children(
                          h.span.class("import-name").children(row.name),
                          h.span
                            .class("import-date")
                            .children(
                              row.fromFile
                                ? `${momentLabel(row.recordedAt, now)} · ${t.importing.fileDate}`
                                : momentLabel(row.recordedAt, now)
                            )
                        ),
                      stateOf(row),
                      Predicate.isTagged(row.state, "Skipped")
                        ? h.span
                            .class("import-reason")
                            .children(row.state.reason)
                        : null
                    )
                )
              )
            ),
        leaveDialog
      )
    );
  },
});

export const ImportPage = ImportPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ReadRecordings.layer,
      PrepareRecording.layer,
      UploadRecording.layer.pipe(
        Layer.provide(
          CaptureNote.layer.pipe(Layer.provide(FonotekaBrowser.layer))
        )
      )
    ).pipe(Layer.provide(ImportFiles.layer)),
    { local: true }
  )
);
