import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SetDictionary } from "../../client/murmur-admin/commands/set-dictionary.js";
import { ListDictionary } from "../../client/murmur-admin/queries/list-dictionary.js";
import { MurmurAdmin } from "../../client/murmur-admin/services/murmur-admin.js";
import {
  termsFromText,
  termsProblem,
  textFromTerms,
} from "../dictionary/terms.js";

export const DictionaryPageMessage = UiSchema.TaggedEnum({
  ChangedText: { value: Schema.String },
  FailedSave: { reason: Schema.String },
  SubmittedForm: {},
  SucceededSave: { terms: Schema.Array(Schema.String) },
});

export const DictionaryPageNoDeps = Html.component({
  message: DictionaryPageMessage,
  model: Schema.Struct({
    changed: Schema.Boolean,
    draft: Schema.NullOr(Schema.String),
    error: Schema.NullOr(Schema.String),
    saved: Schema.Boolean,
  }),
  name: "DictionaryPage",
  queries: {
    dictionary: { args: () => ({ query: {} }), query: ListDictionary },
  },
}).make({
  head: () => [Head.title("Dictionary")],
  init: () => ({ changed: false, draft: null, error: null, saved: false }),
  update: {
    ChangedText: ($, { value }) =>
      $.evolve({ changed: true, draft: value, error: null, saved: false }),
    FailedSave: ($, { reason }) =>
      $.evolve({ error: `The dictionary wasn't saved: ${reason}` }),
    SubmittedForm: ($) => {
      if ($.model.draft === null || !$.model.changed) {
        return $.model;
      }

      const terms = termsFromText($.model.draft);
      const problem = termsProblem(terms);

      return problem === null
        ? $.evolve({ error: null }).run(
            SetDictionary.make({ payload: { terms } }).pipe(
              Command.match({
                onFailure: (error) =>
                  DictionaryPageMessage.FailedSave({ reason: error.message }),
                onSuccess: (result) =>
                  DictionaryPageMessage.SucceededSave({ terms: result.terms }),
              })
            )
          )
        : $.evolve({ error: problem });
    },
    SucceededSave: ($, { terms }) =>
      $.evolve({
        changed: false,
        draft: textFromTerms(terms),
        saved: true,
      }),
  },
  view: (h, model) =>
    h.main.class("dictionary").children(
      AsyncResult.match(h.queries.dictionary, {
        onFailure: () =>
          h.p
            .class("dictionary-note")
            .attr("role", "alert")
            .children(
              "Only admins can see the dictionary. If you are one, reload the page."
            ),
        onInitial: () => h.p.class("dictionary-note").children("Loading…"),
        onSuccess: ({ value: saved }) => {
          const text = model.draft ?? textFromTerms(saved.terms);
          const pending = h.isRunning(SetDictionary);

          return h.form
            .class("dictionary-form")
            .on("submit", DictionaryPageMessage.SubmittedForm())
            .children(
              h.header.class("dictionary-head").children(
                h.h1.class("dictionary-title").children("Dictionary"),
                h.button
                  .class("button primary")
                  .attr("type", "submit")
                  .disabled(!model.changed || pending)
                  .children(pending ? "Saving" : "Save")
              ),
              h.p
                .class("dictionary-note")
                .attr("id", "dictionary-hint")
                .children(
                  "Names and words transcripts should spell exactly as written, one per line. Reprocess a note to apply them to it."
                ),
              h.textarea
                .class("dictionary-input")
                .attrs({
                  "aria-describedby": "dictionary-hint",
                  "aria-label": "Dictionary terms",
                  autocapitalize: "off",
                  autocomplete: "off",
                  placeholder: "Ignaś\nPilarczyk",
                  spellcheck: "false",
                })
                .value(text)
                .on("input", ({ value }) =>
                  DictionaryPageMessage.ChangedText({ value })
                ),
              h.p
                .class("form-error")
                .attr("role", "alert")
                .children(model.error ?? ""),
              h.output
                .class("dictionary-status")
                .children(model.saved ? "Saved." : "")
            );
        },
      })
    ),
});

export const DictionaryPage = DictionaryPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(ListDictionary.layer, SetDictionary.layer).pipe(
      Layer.provide(MurmurAdmin.layer)
    )
  )
);
