import { listTaxonomyContract } from "@fonoteka/core/contracts";
import { Cause, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { TaxonomyEntry } from "../../client/domain/taxonomy.js";
import { SetTaxonomy } from "../../client/fonoteka-admin/commands/set-taxonomy.js";
import { FonotekaAdmin } from "../../client/fonoteka-admin/services/fonoteka-admin.js";
import { ListTaxonomy } from "../../client/fonoteka-browser/queries/list-taxonomy.js";
import { FonotekaBrowser } from "../../client/fonoteka-browser/services/fonoteka-browser.js";
import { describeFailure, t } from "../../client/i18n/messages.js";
import { icon } from "../components/icon.js";
import {
  blankTag,
  fromSaved,
  hasProblems,
  isDirty,
  MAX_DESCRIPTION,
  MAX_NAME,
  MAX_TAGS,
  move,
  problemsOf,
  toDefinitions,
} from "../tags/draft.js";
import type { DraftTag } from "../tags/draft.js";

const DraftTagSchema = Schema.Struct({
  description: Schema.String,
  key: Schema.String,
  name: Schema.String,
  saved: Schema.NullOr(listTaxonomyContract.output.fields.tags.value),
});

export const RetryTaxonomy = Command.make("RetryTaxonomy", {}, () =>
  ListTaxonomy.invalidate()
);

export const TagsSettingsMessage = UiSchema.TaggedEnum({
  AddedTag: {},
  ChangedDescription: { key: Schema.String, value: Schema.String },
  ChangedName: { key: Schema.String, value: Schema.String },
  ClickedDiscard: {},
  ClickedSave: {},
  ClickedTryAgain: {},
  FailedSave: { reason: Schema.String },
  MovedTag: { delta: Schema.Int, index: Schema.Int },
  RemovedTag: { key: Schema.String },
  SucceededSave: {},
});

const labelOf = (tag: DraftTag) =>
  tag.name.trim() === "" ? t.tags.tag : tag.name.trim();

const savedOf = (
  result: AsyncResult.AsyncResult<
    { readonly tags: readonly TaxonomyEntry[] },
    unknown
  >
): readonly TaxonomyEntry[] =>
  AsyncResult.isSuccess(result) ? result.value.tags : [];

const loadFailure = (cause: Cause.Cause<{ readonly _tag: string }>) =>
  Option.match(Cause.findErrorOption(cause), {
    onNone: () => t.errors.outOfReach,
    onSome: describeFailure,
  });

export const TagsSettingsNoDeps = Html.component({
  message: TagsSettingsMessage,
  model: Schema.Struct({
    added: Schema.Int,
    draft: Schema.NullOr(Schema.Array(DraftTagSchema)),
    error: Schema.NullOr(Schema.String),
    saved: Schema.Boolean,
  }),
  name: "TagsSettings",
  queries: {
    taxonomy: { args: () => ({ query: {} }), query: ListTaxonomy },
  },
}).make({
  head: () => [Head.title(t.tags.title)],
  init: () => ({ added: 0, draft: null, error: null, saved: false }),
  update: ($, message) => {
    const saved = savedOf($.queries.taxonomy);
    const draft = $.model.draft ?? fromSaved(saved);

    const edit = (next: readonly DraftTag[]) =>
      $.evolve({ draft: () => next, error: null, saved: false });

    return TagsSettingsMessage.match(message, {
      AddedTag: () =>
        draft.length >= MAX_TAGS
          ? $.model
          : $.evolve({
              added: (added) => added + 1,
              draft: () => [...draft, blankTag(`new:${$.model.added + 1}`)],
              error: null,
              saved: false,
            }),
      ChangedDescription: ({ key, value }) =>
        edit(
          draft.map((tag) =>
            tag.key === key ? { ...tag, description: value } : tag
          )
        ),
      ChangedName: ({ key, value }) =>
        edit(
          draft.map((tag) =>
            tag.key === key && tag.saved === null
              ? { ...tag, name: value }
              : tag
          )
        ),
      ClickedDiscard: () =>
        $.evolve({ draft: null, error: null, saved: false }),
      ClickedSave: () =>
        !isDirty(draft, saved) || hasProblems(problemsOf(draft))
          ? $.model
          : $.evolve({ error: null }).run(
              SetTaxonomy.make({
                payload: { tags: toDefinitions(draft) },
              }).pipe(
                Command.match({
                  onFailure: (error) =>
                    TagsSettingsMessage.FailedSave({
                      reason: describeFailure(error),
                    }),
                  onSuccess: () => TagsSettingsMessage.SucceededSave(),
                }),
                Command.afterRefetch("10 seconds")
              )
            ),
      ClickedTryAgain: () => $.run(RetryTaxonomy.make().pipe(Command.asNoop)),
      FailedSave: ({ reason }) =>
        $.evolve({ error: t.tags.saveFailed(reason) }),
      MovedTag: ({ delta, index }) => edit(move(draft, index, delta)),
      RemovedTag: ({ key }) => edit(draft.filter((tag) => tag.key !== key)),
      SucceededSave: () => $.evolve({ draft: null, saved: true }),
    });
  },
  view: (h, model) =>
    h.section
      .class("tags-settings")
      .attr("aria-labelledby", "tags-title")
      .children(
        h.header
          .class("tags-head")
          .children(
            h.h2
              .class("visually-hidden")
              .attr("id", "tags-title")
              .children(t.tags.title),
            h.p.class("tags-lede").children(t.tags.lede)
          ),
        AsyncResult.match(h.queries.taxonomy, {
          onFailure: ({ cause }) =>
            h.div
              .class("tags-empty")
              .attr("role", "alert")
              .children(
                h.p(loadFailure(cause)),
                h.button
                  .class("button")
                  .attr("type", "button")
                  .on("click", TagsSettingsMessage.ClickedTryAgain())
                  .children(t.common.tryAgain)
              ),
          onInitial: () =>
            h.output.class("tags-loading").children(t.tags.loading),
          onSuccess: ({ value }) => {
            const draft = model.draft ?? fromSaved(value.tags);
            const problems = problemsOf(draft);
            const dirty = isDirty(draft, value.tags);
            const blocked = hasProblems(problems);
            const pending = h.isRunning(SetTaxonomy);

            const status = () => {
              if (dirty) {
                return t.tags.unsaved;
              }

              return model.saved ? t.tags.saved : "";
            };

            return h.div.class("tags-editor").children(
              draft.length === 0
                ? h.p.class("tags-empty").children(t.tags.empty)
                : h.ul.class("tags-list").children(
                    draft.map((tag, index) => {
                      const problem = problems[index];
                      const nameProblem = problem?.name ?? null;
                      const descriptionProblem = problem?.description ?? null;

                      return h.li
                        .key(tag.key)
                        .class("tags-row")
                        .children(
                          h.span.class("tags-dot").attrs({
                            "aria-hidden": "true",
                            "data-tone": tag.saved?.tone ?? "none",
                          }),
                          h.div.class("tags-fields").children(
                            tag.saved === null
                              ? h.input
                                  .class("tags-field tags-name")
                                  .attrs({
                                    "aria-invalid":
                                      nameProblem === null ? undefined : "true",
                                    "aria-label": t.tags.nameOf(index + 1),
                                    maxlength: String(MAX_NAME + 8),
                                    placeholder: t.tags.namePlaceholder,
                                  })
                                  .disabled(pending)
                                  .value(tag.name)
                                  .on("input", ({ value: name }) =>
                                    TagsSettingsMessage.ChangedName({
                                      key: tag.key,
                                      value: name,
                                    })
                                  )
                              : h.span
                                  .class("tags-fixed")
                                  .attr("title", t.tags.nameFixed)
                                  .children(tag.name),
                            nameProblem === null
                              ? null
                              : h.span
                                  .class("tags-problem")
                                  .children(nameProblem),
                            h.textarea
                              .class("tags-field")
                              .attrs({
                                "aria-invalid":
                                  descriptionProblem === null
                                    ? undefined
                                    : "true",
                                "aria-label": t.tags.describe(
                                  tag.name.trim() === ""
                                    ? t.tags.tagAt(index + 1)
                                    : tag.name.trim()
                                ),
                                maxlength: String(MAX_DESCRIPTION + 40),
                                placeholder: t.tags.describePlaceholder,
                              })
                              .disabled(pending)
                              .value(tag.description)
                              .on("input", ({ value: description }) =>
                                TagsSettingsMessage.ChangedDescription({
                                  key: tag.key,
                                  value: description,
                                })
                              ),
                            descriptionProblem === null
                              ? null
                              : h.span
                                  .class("tags-problem")
                                  .children(descriptionProblem)
                          ),
                          h.div.class("tags-actions").children(
                            h.button
                              .class("icon-button")
                              .attrs({
                                "aria-label": t.tags.moveUp(labelOf(tag)),
                                type: "button",
                              })
                              .disabled(index === 0 || pending)
                              .on(
                                "click",
                                TagsSettingsMessage.MovedTag({
                                  delta: -1,
                                  index,
                                })
                              )
                              .children(icon(h, "arrowUp", 18)),
                            h.button
                              .class("icon-button")
                              .attrs({
                                "aria-label": t.tags.moveDown(labelOf(tag)),
                                type: "button",
                              })
                              .disabled(index === draft.length - 1 || pending)
                              .on(
                                "click",
                                TagsSettingsMessage.MovedTag({
                                  delta: 1,
                                  index,
                                })
                              )
                              .children(icon(h, "arrowDown", 18)),
                            h.button
                              .class("icon-button")
                              .attrs({
                                "aria-label": t.tags.remove(labelOf(tag)),
                                type: "button",
                              })
                              .disabled(pending)
                              .on(
                                "click",
                                TagsSettingsMessage.RemovedTag({ key: tag.key })
                              )
                              .children(icon(h, "trash", 18))
                          )
                        );
                    })
                  ),
              h.div.class("tags-footer").children(
                h.button
                  .class("button tags-add")
                  .attr("type", "button")
                  .disabled(draft.length >= MAX_TAGS || pending)
                  .on("click", TagsSettingsMessage.AddedTag())
                  .children(icon(h, "plus", 18), t.tags.addTag),
                h.output.class("tags-status").children(status()),
                h.p
                  .class("tags-failure")
                  .attr("role", "alert")
                  .children(model.error ?? ""),
                h.button
                  .class("button")
                  .attr("type", "button")
                  .disabled(!dirty || pending)
                  .on("click", TagsSettingsMessage.ClickedDiscard())
                  .children(t.common.discard),
                h.button
                  .class("button primary")
                  .attr("type", "button")
                  .disabled(!dirty || blocked || pending)
                  .on("click", TagsSettingsMessage.ClickedSave())
                  .children(pending ? t.common.saving : t.common.save)
              )
            );
          },
        })
      ),
});

export const TagsSettings = TagsSettingsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListTaxonomy.layer.pipe(Layer.provide(FonotekaBrowser.layer)),
      SetTaxonomy.layer.pipe(Layer.provide(FonotekaAdmin.layer))
    )
  )
);
