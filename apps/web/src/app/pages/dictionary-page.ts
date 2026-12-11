import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { describeFailure, t } from "../../client/i18n/messages.js";
import { SetDictionary } from "../../client/murmur-admin/commands/set-dictionary.js";
import { ListDictionary } from "../../client/murmur-admin/queries/list-dictionary.js";
import { MurmurAdmin } from "../../client/murmur-admin/services/murmur-admin.js";
import { icon } from "../components/icon.js";
import { addition, addTerm, removeTerm } from "../dictionary/terms.js";

export const DictionaryPageMessage = UiSchema.TaggedEnum({
  AddedTerm: {},
  ChangedTerm: { value: Schema.String },
  ClickedRemove: { term: Schema.String },
  FailedSave: { reason: Schema.String },
  RemovedTerm: {},
  SubmittedTerm: {},
});

const save = (
  terms: readonly string[],
  onSuccess: () => typeof DictionaryPageMessage.Type
) =>
  SetDictionary.make({ payload: { terms } }).pipe(
    Command.match({
      onFailure: (error) =>
        DictionaryPageMessage.FailedSave({ reason: describeFailure(error) }),
      onSuccess,
    })
  );

export const DictionaryPageNoDeps = Html.component({
  message: DictionaryPageMessage,
  model: Schema.Struct({
    error: Schema.NullOr(Schema.String),
    term: Schema.String,
  }),
  name: "DictionaryPage",
  queries: {
    dictionary: { args: () => ({ query: {} }), query: ListDictionary },
  },
}).make({
  head: () => [Head.title(t.dictionary.title)],
  init: () => ({ error: null, term: "" }),
  update: {
    AddedTerm: ($) => $.evolve({ term: "" }),
    ChangedTerm: ($, { value }) => $.evolve({ error: null, term: value }),
    ClickedRemove: ($, { term }) =>
      AsyncResult.isSuccess($.queries.dictionary)
        ? $.evolve({ error: null }).run(
            save(removeTerm($.queries.dictionary.value.terms, term), () =>
              DictionaryPageMessage.RemovedTerm()
            )
          )
        : $.model,
    FailedSave: ($, { reason }) =>
      $.evolve({ error: t.dictionary.saveFailed(reason) }),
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
              save(terms, () => DictionaryPageMessage.AddedTerm())
            ),
          Refused: ({ problem }) => $.evolve({ error: problem }),
          Skipped: () => $.model,
        }
      );
    },
  },
  view: (h, model) =>
    h.main.class("dictionary").children(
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

          return h.section.class("dictionary-body").children(
            h.h1.class("dictionary-title").children(t.dictionary.title),
            h.p
              .class("dictionary-note")
              .attr("id", "dictionary-hint")
              .children(t.dictionary.hint),
            h.form
              .class("dictionary-add")
              .on("submit", DictionaryPageMessage.SubmittedTerm())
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
                    DictionaryPageMessage.ChangedTerm({ value })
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
                              DictionaryPageMessage.ClickedRemove({ term })
                            )
                            .children(icon(h, "close", 18))
                        )
                    )
                  )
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
