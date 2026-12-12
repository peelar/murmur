import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SetDictionary } from "../../client/fonoteka-admin/commands/set-dictionary.js";
import { SetWorkspaceSettings } from "../../client/fonoteka-admin/commands/set-workspace-settings.js";
import { GetWorkspaceSettings } from "../../client/fonoteka-admin/queries/get-workspace-settings.js";
import { ListDictionary } from "../../client/fonoteka-admin/queries/list-dictionary.js";
import { FonotekaAdmin } from "../../client/fonoteka-admin/services/fonoteka-admin.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { icon } from "../components/icon.js";
import { addition, addTerm, removeTerm } from "../dictionary/terms.js";

export const DictionarySettingsMessage = UiSchema.TaggedEnum({
  AddedTerm: {},
  ChangedCorrection: { on: Schema.Boolean },
  ChangedTerm: { value: Schema.String },
  ClickedRemove: { term: Schema.String },
  FailedSave: { reason: Schema.String },
  FailedSetting: { reason: Schema.String },
  RemovedTerm: {},
  SubmittedTerm: {},
  SucceededSetting: {},
});

const save = (
  terms: readonly string[],
  onSuccess: () => typeof DictionarySettingsMessage.Type
) =>
  SetDictionary.make({ payload: { terms } }).pipe(
    Command.match({
      onFailure: (error) =>
        DictionarySettingsMessage.FailedSave({
          reason: describeFailure(error),
        }),
      onSuccess,
    })
  );

export const DictionarySettingsNoDeps = Html.component({
  message: DictionarySettingsMessage,
  model: Schema.Struct({
    error: Schema.NullOr(Schema.String),
    term: Schema.String,
  }),
  name: "DictionarySettings",
  queries: {
    dictionary: { args: () => ({ query: {} }), query: ListDictionary },
    settings: { args: () => ({ query: {} }), query: GetWorkspaceSettings },
  },
}).make({
  head: () => [Head.title(t.dictionary.title)],
  init: () => ({ error: null, term: "" }),
  update: {
    AddedTerm: ($) => $.evolve({ term: "" }),
    ChangedCorrection: ($, { on }) =>
      $.evolve({ error: null }).run(
        SetWorkspaceSettings.make({ payload: { correctTranscripts: on } }).pipe(
          Command.match({
            onFailure: (error) =>
              DictionarySettingsMessage.FailedSetting({
                reason: describeFailure(error),
              }),
            onSuccess: () => DictionarySettingsMessage.SucceededSetting(),
          })
        )
      ),
    ChangedTerm: ($, { value }) => $.evolve({ error: null, term: value }),
    ClickedRemove: ($, { term }) =>
      AsyncResult.isSuccess($.queries.dictionary)
        ? $.evolve({ error: null }).run(
            save(removeTerm($.queries.dictionary.value.terms, term), () =>
              DictionarySettingsMessage.RemovedTerm()
            )
          )
        : $.model,
    FailedSave: ($, { reason }) =>
      $.evolve({ error: t.dictionary.saveFailed(reason) }),
    FailedSetting: ($, { reason }) =>
      $.evolve({ error: t.dictionary.correctFailed(reason) }),
    RemovedTerm: ($) => $.model,
    SubmittedTerm: ($) => {
      if (!AsyncResult.isSuccess($.queries.dictionary)) {
        return $.model;
      }

      return addition.$match(
        addTerm($.queries.dictionary.value.terms, $.model.term),
        {
          Added: ({ terms }) =>
            $.evolve({ error: null }).run(
              save(terms, () => DictionarySettingsMessage.AddedTerm())
            ),
          Refused: ({ problem }) => $.evolve({ error: problem }),
          Skipped: () => $.model,
        }
      );
    },
    SucceededSetting: ($) => $.model,
  },
  view: (h, model) =>
    h.div.class("dictionary").children(
      AsyncResult.match(h.queries.dictionary, {
        onFailure: () =>
          h.p
            .class("dictionary-note")
            .attr("role", "alert")
            .children(t.dictionary.adminOnly),
        onInitial: () =>
          h.p.class("dictionary-note").children(t.dictionary.loading),
        onSuccess: ({ value: saved }) => {
          const pending = h.isRunning(SetDictionary);

          const correction = AsyncResult.isSuccess(h.queries.settings)
            ? h.div.class("dictionary-setting").children(
                h.label.class("dictionary-toggle").children(
                  h.input
                    .attrs({
                      "aria-describedby": "correction-hint",
                      type: "checkbox",
                    })
                    .checked(
                      h.queries.settings.value.correctorModel !== null &&
                        h.queries.settings.value.correctTranscripts
                    )
                    .disabled(
                      h.queries.settings.value.correctorModel === null ||
                        h.isRunning(SetWorkspaceSettings)
                    )
                    .on("change", ({ checked }) =>
                      DictionarySettingsMessage.ChangedCorrection({
                        on: checked,
                      })
                    ),
                  h.span.children(t.dictionary.correct)
                ),
                h.p
                  .class("dictionary-note")
                  .attr("id", "correction-hint")
                  .children(
                    h.queries.settings.value.correctorModel === null
                      ? t.dictionary.correctUnavailable
                      : t.dictionary.correctHint(
                          h.queries.settings.value.correctorModel
                        )
                  )
              )
            : null;

          return h.section.class("dictionary-body").children(
            h.h2.class("visually-hidden").children(t.dictionary.title),
            h.p
              .class("dictionary-note")
              .attr("id", "dictionary-hint")
              .children(t.dictionary.hint),
            h.form
              .class("dictionary-add")
              .on("submit", DictionarySettingsMessage.SubmittedTerm())
              .children(
                h.input
                  .class("field-input dictionary-input")
                  .attrs({
                    "aria-describedby": "dictionary-hint",
                    "aria-label": t.dictionary.newTerm,
                    autocapitalize: "off",
                    autocomplete: "off",
                    enterkeyhint: "done",
                    placeholder: t.dictionary.newTerm,
                    spellcheck: "false",
                  })
                  .value(model.term)
                  .on("input", ({ value }) =>
                    DictionarySettingsMessage.ChangedTerm({ value })
                  ),
                h.button
                  .class("button primary")
                  .attr("type", "submit")
                  .disabled(pending || model.term.trim() === "")
                  .children(t.dictionary.add)
              ),
            h.p
              .class("form-error")
              .attr("role", "alert")
              .children(model.error ?? ""),
            saved.terms.length === 0
              ? h.p.class("dictionary-note").children(t.dictionary.empty)
              : h.ul
                  .class("dictionary-terms")
                  .attr("aria-label", t.dictionary.terms)
                  .children(
                    saved.terms.map((term) =>
                      h.li
                        .class("dictionary-term")
                        .key(term)
                        .children(
                          h.span.class("dictionary-term-text").children(term),
                          h.button
                            .class("icon-button")
                            .attrs({
                              "aria-label": t.dictionary.remove(term),
                              type: "button",
                            })
                            .disabled(pending)
                            .on(
                              "click",
                              DictionarySettingsMessage.ClickedRemove({ term })
                            )
                            .children(icon(h, "close", 18))
                        )
                    )
                  ),
            correction
          );
        },
      })
    ),
});

export const DictionarySettings = DictionarySettingsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetWorkspaceSettings.layer,
      ListDictionary.layer,
      SetDictionary.layer,
      SetWorkspaceSettings.layer
    ).pipe(Layer.provide(FonotekaAdmin.layer))
  )
);
