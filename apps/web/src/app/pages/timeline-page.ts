import { Layer, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Mount, Router, UiSchema } from "effect/ui";
import { Html, HtmlCommand, HtmlMount } from "effect/ui/html";

import type { Note } from "../../client/domain/note.js";
import { SessionSchema } from "../../client/domain/session.js";
import { ListNotePages } from "../../client/murmur-browser/queries/list-note-pages.js";
import { ListTaxonomy } from "../../client/murmur-browser/queries/list-taxonomy.js";
import { SearchNotes } from "../../client/murmur-browser/queries/search-notes.js";
import { MurmurBrowser } from "../../client/murmur-browser/services/murmur-browser.js";
import { headingOf, progressLabel } from "../../features/lib/notes.js";
import { buildTags, displayName } from "../../features/lib/tags.js";
import {
  currentTime,
  durationLabel,
  timeLabel,
} from "../../features/lib/time.js";
import { icon } from "../components/icon.js";
import { segmented } from "../components/segmented.js";
import { GetNoteMarks } from "../note-marks/get-note-marks.js";
import { NoteMarksStore } from "../note-marks/note-marks-store.js";
import { NotePane } from "../note/note-pane.js";
import { audienceOf } from "../note/note-view.js";
import { AppRoute, ShowSchema, TimelineRoute } from "../routes.js";
import type { TimelineSearch } from "../routes.js";
import {
  filterNotes,
  groupByMonth,
  isNew,
  recorderName,
  recordersOf,
} from "../timeline/timeline-view.js";

const SEARCH_LIMIT = 100;

const QUERY_LIMIT = 200;

const MonthHead = Html.ref("MonthHead", "header");

const AppNavigation = Router.navigable(AppRoute);

export const searchText = (search: TimelineSearch) =>
  (search.q ?? "").trim().slice(0, QUERY_LIMIT);

export const TimelinePageMessage = UiSchema.TaggedEnum({
  ChangedBottom: { visible: Schema.Boolean },
  ClickedLoadMore: {},
  DeletedNote: {},
  JumpedToMonth: { key: Schema.String },
  PickedRecorder: { by: Schema.String },
  PickedShow: { show: ShowSchema },
  ToggledTag: { tag: Schema.String },
});

const successValue = <A, E>(result: AsyncResult.AsyncResult<A, E>) =>
  AsyncResult.isSuccess(result) ? result.value : undefined;

const loadState = <A, E>(result: AsyncResult.AsyncResult<A, E>) => ({
  failed: AsyncResult.isFailure(result),
  initial: AsyncResult.isInitial(result),
  waiting: result.waiting,
});

const listOf = <E1, E2, M>(
  searching: boolean,
  searched: AsyncResult.AsyncResult<{ readonly notes: readonly Note[] }, E1>,
  paged: AsyncResult.AsyncResult<
    {
      readonly items: readonly Note[];
      readonly more: M;
      readonly pages: readonly unknown[];
    },
    E2
  >
) => {
  const pages = successValue(paged);

  return {
    loaded: searching
      ? (successValue(searched)?.notes ?? [])
      : (pages?.items ?? []),
    more: pages?.more,
    pageCount: pages?.pages.length ?? 0,
    source: searching ? loadState(searched) : loadState(paged),
  };
};

const recorderLabelOf = (
  by: string | undefined,
  recorders: readonly { readonly id: string; readonly name: string }[]
) =>
  by === undefined
    ? "Recorded by anyone"
    : `Recorded by ${recorders.find((recorder) => recorder.id === by)?.name ?? "someone"}`;

const SHOWS = [
  { label: "All", value: "all" as const },
  { label: "Private", value: "private" as const },
  { label: "Shared", value: "shared" as const },
];

const quietWave = <M>(h: Html.H<M>) =>
  h.svg
    .class("empty-wave")
    .attrs({ "aria-hidden": "true", viewBox: "0 0 108 36" })
    .children(
      Array.from({ length: 36 }, (_, index) => {
        const height =
          6 +
          Math.round(
            Math.abs(Math.sin(index * 1.7) * Math.cos(index * 0.6)) * 22
          );

        return h.rect.attrs({
          height: String(height),
          rx: "1",
          width: "2",
          x: String(index * 3),
          y: String((36 - height) / 2),
        });
      })
    );

export const TimelinePageNoDeps = Html.component({
  message: TimelinePageMessage,
  model: Schema.Struct({}),
  name: "TimelinePage",
  props: Schema.Struct({ route: TimelineRoute, viewer: SessionSchema }),
  queries: {
    marks: { args: () => ({}), query: GetNoteMarks },
    pages: {
      args: ({ props }) =>
        searchText(props.route.search) === "" ? {} : undefined,
      query: ListNotePages,
    },
    search: {
      args: ({ props }) => {
        const query = searchText(props.route.search);

        return query === ""
          ? undefined
          : { query: { limit: SEARCH_LIMIT, query } };
      },
      debounce: "250 millis",
      query: SearchNotes,
    },
    taxonomy: { args: () => ({ query: {} }), query: ListTaxonomy },
  },
}).make({
  head: ({ props }) => [
    Head.title(searchText(props.route.search) === "" ? "Notes" : "Search"),
  ],
  init: () => ({}),
  update: {
    ChangedBottom: ($, { visible }) => {
      const { pages } = $.queries;

      return visible &&
        AsyncResult.isSuccess(pages) &&
        Predicate.isTagged(pages.value.more, "Available")
        ? $.loadMore("pages")
        : $.model;
    },
    ClickedLoadMore: ($) => $.loadMore("pages"),
    DeletedNote: ($) =>
      $.run(
        AppNavigation.Home.replace({ search: $.props.route.search }).pipe(
          Command.asNoop
        )
      ),
    JumpedToMonth: ($, { key }) =>
      $.run(
        HtmlCommand.ScrollIntoView.make({
          options: { block: "start" },
          ref: MonthHead.at(key),
        }).pipe(Command.asNoop)
      ),
    PickedRecorder: ($, { by }) =>
      $.run(
        Router.patchSearch(AppRoute, $.props.route, {
          by: by === "" ? undefined : by,
        }).pipe(Command.asNoop)
      ),
    PickedShow: ($, { show }) =>
      $.run(
        Router.patchSearch(AppRoute, $.props.route, { show }).pipe(
          Command.asNoop
        )
      ),
    ToggledTag: ($, { tag }) => {
      const tags = $.props.route.search.tag;

      return $.run(
        Router.patchSearch(AppRoute, $.props.route, {
          tag: tags.includes(tag)
            ? tags.filter((selected) => selected !== tag)
            : [...tags, tag],
        }).pipe(Command.asNoop)
      );
    },
  },
  view: (h) => {
    const { route, viewer } = h.props;
    const { search } = route;
    const searching = searchText(search) !== "";
    const now = currentTime();

    const marks = successValue(h.queries.marks);

    const taxonomy = successValue(h.queries.taxonomy)?.tags ?? [];

    const { loaded, more, pageCount, source } = listOf(
      searching,
      h.queries.search,
      h.queries.pages
    );

    const notes = filterNotes(loaded, {
      by: search.by,
      show: search.show,
      tags: search.tag,
    });

    const months = groupByMonth(notes, now);
    const recorders = recordersOf(loaded);
    const tags = buildTags(loaded, taxonomy);

    const openId = Predicate.isTagged(route, "Note")
      ? route.params.noteId
      : null;

    const recorderLabel = recorderLabelOf(search.by, recorders);

    const row = (note: Note) => {
      const opened = note.id === openId;
      const audience = audienceOf(note);
      const progress = progressLabel(note);

      return h.li.key(note.id).children(
        h.a
          .class(opened ? "row open" : "row")
          .attrs({
            "aria-current": opened ? "page" : undefined,
            href: AppRoute.Note.href({ params: { noteId: note.id }, search }),
          })
          .children(
            h.div.class("row-main").children(
              h.h3
                .class("row-title")
                .children(
                  !opened && isNew(note, marks)
                    ? h.span
                        .class("new-mark")
                        .attrs({ "aria-label": "New", role: "img" })
                    : null,
                  h.span.class("row-title-text").children(headingOf(note).title)
                ),
              h.div.class("row-meta").children(
                h.span.children(
                  `${recorderName(note)} · ${timeLabel(note.recordedAt)}`
                ),
                progress === null
                  ? note.tags.map((tag) =>
                      h.span
                        .key(tag)
                        .class("tag small")
                        .attr(
                          "data-tone",
                          tags.find((info) => info.tag === tag)?.tone ?? "none"
                        )
                        .children(displayName(tag))
                    )
                  : h.span.class("row-progress").children(`${progress}…`)
              )
            ),
            h.div
              .class("row-side")
              .children(
                h.b.children(
                  note.durationMs === null ? "" : durationLabel(note.durationMs)
                ),
                h.span
                  .class("row-audience")
                  .children(icon(h, audience.icon, 16), audience.short)
              )
          )
      );
    };

    const status = () => {
      if (source.failed) {
        return h.p
          .class("list-status")
          .attr("role", "alert")
          .children(
            "The notes didn't load. Check the connection; murmur tries again on its own."
          );
      }

      if (source.initial) {
        return h.p.class("list-status").attr("aria-busy", "true").children("");
      }

      if (notes.length === 0) {
        return h.p
          .class("list-status")
          .children(
            loaded.length === 0 && !searching
              ? "No notes yet. Press Record to make the first one."
              : "No notes match."
          );
      }

      if (more !== undefined && Predicate.isTagged(more, "Failed")) {
        return h.p
          .class("list-status")
          .children(
            "Older notes didn't load. ",
            h.button
              .class("text-button")
              .attr("type", "button")
              .on("click", TimelinePageMessage.ClickedLoadMore())
              .children("Try again")
          );
      }

      return h.p
        .class("list-status")
        .children(
          !searching &&
            more !== undefined &&
            Predicate.isTagged(more, "Loading")
            ? "Loading older notes…"
            : ""
        );
    };

    const list = h.section
      .class("list")
      .attr("aria-label", "Notes")
      .children(
        h.div.class("list-head").children(
          h.div.class("list-filters").children(
            segmented(h, {
              className: "show",
              key: "show",
              label: "Show",
              onPick: (show) => TimelinePageMessage.PickedShow({ show }),
              segments: SHOWS,
              value: search.show,
            }),
            h.label.class("pill select-pill recorder").children(
              h.span.class("pill-text").children(recorderLabel),
              icon(h, "caret", 16),
              h.select
                .class("select-native")
                .attr("aria-label", "Recorded by")
                .value(search.by ?? "")
                .on("change", ({ value }) =>
                  TimelinePageMessage.PickedRecorder({ by: value })
                )
                .children(
                  h.option.attr("value", "").children("Anyone"),
                  recorders.map((recorder) =>
                    h.option
                      .key(recorder.id)
                      .attr("value", recorder.id)
                      .children(recorder.name)
                  ),
                  search.by !== undefined &&
                    !recorders.some((recorder) => recorder.id === search.by)
                    ? h.option.attr("value", search.by).children("Someone")
                    : null
                )
            )
          ),
          h.div
            .class("chips")
            .attr("aria-label", "Tags")
            .attr("role", "group")
            .children(
              tags.map((tag) =>
                h.button
                  .key(tag.tag)
                  .class("tag chip")
                  .attrs({
                    "aria-pressed": search.tag.includes(tag.tag)
                      ? "true"
                      : "false",
                    "data-tone": tag.tone,
                    type: "button",
                  })
                  .on("click", TimelinePageMessage.ToggledTag({ tag: tag.tag }))
                  .children(tag.name)
              )
            )
        ),
        h.div
          .class("list-scroll")
          .attr("aria-busy", source.waiting ? "true" : "false")
          .children(
            months.map((month) =>
              h.section
                .key(month.key)
                .class("month")
                .children(
                  h.header
                    .ref(MonthHead.at(month.key))
                    .class("month-head")
                    .children(
                      h.h2.children(month.label),
                      h.label.class("pill select-pill jump").children(
                        icon(h, "calendar", 18),
                        h.span
                          .class("pill-text")
                          .children(month.key.slice(0, 4)),
                        icon(h, "caret", 16),
                        h.select
                          .class("select-native")
                          .attr("aria-label", "Jump to month")
                          .value(month.key)
                          .on("change", ({ value }) =>
                            TimelinePageMessage.JumpedToMonth({ key: value })
                          )
                          .children(
                            months.map((option) =>
                              h.option
                                .key(option.key)
                                .attr("value", option.key)
                                .children(option.longLabel)
                            )
                          )
                      )
                    ),
                  month.days.map((day) =>
                    h.div
                      .key(day.key)
                      .class("day")
                      .children(
                        h.div
                          .class("day-gutter")
                          .children(
                            h.b.children(day.day),
                            h.span.children(day.weekday)
                          ),
                        h.ul.class("rows").children(day.notes.map(row))
                      )
                  )
                )
            ),
            searching || source.initial
              ? h.div.class("list-end").children(status())
              : h.div
                  .key(`end-${pageCount}-${notes.length}`)
                  .class("list-end")
                  .onMount(
                    HtmlMount.OnScreen({ rootMargin: "400px" }).pipe(
                      Mount.map((visible) =>
                        TimelinePageMessage.ChangedBottom({ visible })
                      )
                    )
                  )
                  .children(status())
          )
      );

    const pane = Predicate.isTagged(route, "Note")
      ? h.section
          .class("read")
          .attr("aria-label", "Note")
          .children(
            NotePane(h, {
              fallback: () =>
                h.p
                  .class("note-missing")
                  .children("This note couldn't be shown."),
              key: route.params.noteId,
              onEmit: { Deleted: () => TimelinePageMessage.DeletedNote() },
              props: {
                closeHref: AppRoute.Home.href({ search }),
                noteId: route.params.noteId,
                viewer,
              },
            })
          )
      : h.section
          .class("read empty")
          .children(
            h.div
              .class("empty-prompt")
              .children(quietWave(h), h.p.children("Choose a note to listen."))
          );

    return h.div
      .class("panes")
      .attr("data-open", Predicate.isTagged(route, "Note") ? "" : undefined)
      .children(list, pane);
  },
});

export const TimelinePage = TimelinePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListNotePages.layer,
      ListTaxonomy.layer,
      SearchNotes.layer
    ).pipe(Layer.provide(MurmurBrowser.layer))
  ),
  Component.provide(
    GetNoteMarks.layer.pipe(Layer.provide(NoteMarksStore.layer))
  )
);
