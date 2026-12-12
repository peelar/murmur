import { Layer, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Mount, Router, UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html, HtmlCommand, HtmlMount } from "effect/ui/html";
import { Menu } from "effect/ui/kit";

import { NoteIdSchema } from "../../client/domain/note.js";
import type {
  Excerpt,
  Note,
  NoteId,
  SearchHit,
} from "../../client/domain/note.js";
import { SessionSchema } from "../../client/domain/session.js";
import {
  GetNotePlayback,
  PlaybackSource,
} from "../../client/fonoteka-browser/queries/get-note-playback.js";
import { ListNotePages } from "../../client/fonoteka-browser/queries/list-note-pages.js";
import { ListTaxonomy } from "../../client/fonoteka-browser/queries/list-taxonomy.js";
import { SearchNotes } from "../../client/fonoteka-browser/queries/search-notes.js";
import { FonotekaBrowser } from "../../client/fonoteka-browser/services/fonoteka-browser.js";
import { FonotekaShared } from "../../client/fonoteka-shared/services/fonoteka-shared.js";
import { t } from "../../client/i18n/messages.js";
import { icon } from "../components/icon.js";
import { segmented } from "../components/segmented.js";
import { headingOf, progressLabel } from "../lib/notes.js";
import { buildTags, displayName } from "../lib/tags.js";
import type { TagInfo } from "../lib/tags.js";
import {
  currentTime,
  durationLabel,
  momentLabel,
  timeLabel,
} from "../lib/time.js";
import { GetNoteMarks } from "../note-marks/get-note-marks.js";
import { MarkNoteOpened } from "../note-marks/mark-note-opened.js";
import { NoteMarksStore } from "../note-marks/note-marks-store.js";
import type { NoteMarks } from "../note-marks/note-marks.js";
import { AttachAudio, AudioReport } from "../note/attach-audio.js";
import { NotePane } from "../note/note-pane.js";
import { audienceOf } from "../note/note-view.js";
import { AppRoute, ShowSchema, TimelineRoute } from "../routes.js";
import type { TimelineSearch } from "../routes.js";
import { feed } from "../timeline/feed-view.js";
import { familyNews, feedOf } from "../timeline/feed.js";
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

export const ALL_TAGS = ":all";

export const TimelinePageMessage = UiSchema.TaggedEnum({
  ChangedBottom: { visible: Schema.Boolean },
  ChangedNoteVisibility: { noteId: NoteIdSchema },
  ClearedFilters: {},
  ClickedListen: { noteId: NoteIdSchema },
  ClickedListenPause: {},
  ClickedLoadMore: {},
  ClosedTags: {},
  DeletedNote: {},
  JumpedToMonth: { key: Schema.String },
  OpenedNote: { noteId: NoteIdSchema },
  OpenedTags: {},
  PickedRecorder: { by: Schema.String },
  PickedShow: { show: ShowSchema },
  PickedTag: { checked: Schema.optional(Schema.Boolean), value: Schema.String },
  ReportedAudio: { noteId: NoteIdSchema, report: AudioReport },
});

const ListeningSchema = Schema.Struct({
  noteId: NoteIdSchema,
  playing: Schema.Boolean,
  positionMs: Schema.Finite,
  seekRequest: Schema.Int,
});

type Listening = typeof ListeningSchema.Type;

const afterReport = (
  listening: Listening,
  report: typeof AudioReport.Type
): Listening =>
  AudioReport.match(report, {
    Ended: () => ({
      ...listening,
      playing: false,
      positionMs: 0,
      seekRequest: listening.seekRequest + 1,
    }),
    Measured: () => listening,
    Paused: () => ({ ...listening, playing: false }),
    Playing: () => ({ ...listening, playing: true }),
    Progressed: ({ ms }) => ({ ...listening, positionMs: ms }),
  });

const paused = (listening: Listening | null) =>
  listening === null ? null : { ...listening, playing: false };

const inPlaceAudio = (
  h: Html.H<typeof TimelinePageMessage.Type>,
  listening: Listening | null,
  playback: { readonly url: string } | undefined,
  audible: boolean
) =>
  listening === null || playback === undefined
    ? null
    : h.audio
        .key(listening.noteId)
        .class("player-audio")
        .attr("preload", "auto")
        .onMount(
          AttachAudio({
            playing: listening.playing && audible,
            rate: 1,
            seekMs: 0,
            seekRequest: listening.seekRequest,
            src: playback.url,
          }).pipe(
            Mount.map((report) =>
              TimelinePageMessage.ReportedAudio({
                noteId: listening.noteId,
                report,
              })
            )
          )
        );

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

const excerptsOf = <E>(
  searching: boolean,
  searched: AsyncResult.AsyncResult<{ readonly notes: readonly SearchHit[] }, E>
) =>
  new Map(
    searching
      ? (successValue(searched)?.notes ?? []).map((hit) => [
          hit.id,
          hit.excerpt,
        ])
      : []
  );

const excerptView = <M>(h: Html.H<M>, excerpt: Excerpt | null | undefined) =>
  excerpt === null || excerpt === undefined
    ? null
    : h.p
        .class("row-excerpt")
        .children(
          excerpt.map((part) =>
            part.match ? h.mark.children(part.text) : part.text
          )
        );

const whenLabel = (note: Note, searching: boolean, now: number) =>
  searching ? momentLabel(note.recordedAt, now) : timeLabel(note.recordedAt);

const emptyText = (query: string) =>
  query === "" ? t.timeline.noNotesYet : t.timeline.noMatchQuery(query);

const waitingStatus = <M>(h: Html.H<M>, searching: boolean) =>
  h.p
    .class("list-status")
    .attrs({ "aria-busy": "true", role: "status" })
    .children(searching ? t.timeline.searching : "");

const hitsCount = <M>(h: Html.H<M>, count: number) =>
  count === 0
    ? null
    : h.p
        .class("hits-count")
        .attr("role", "status")
        .children(t.timeline.searchCount(count));

const resultsView = <M, A extends View.Children<M>, B extends View.Children<M>>(
  h: Html.H<M>,
  searching: boolean,
  rows: A,
  months: B
) =>
  searching
    ? h.section
        .class("hits")
        .attr("aria-label", t.timeline.search)
        .children(hitsCount(h, rows.length), h.ul.class("rows").children(rows))
    : months;

const pickedRecorderOf = (
  by: string | undefined,
  recorders: readonly { readonly id: string; readonly name: string }[]
) =>
  by === undefined
    ? undefined
    : (recorders.find((recorder) => recorder.id === by) ?? {
        id: by,
        name: t.timeline.someone,
      });

const firstName = (name: string) => name.trim().split(/\s+/u)[0] ?? name;

const menuTagsOf = (tags: readonly TagInfo[], selected: readonly string[]) => [
  ...tags,
  ...selected.flatMap((tag): TagInfo[] =>
    tags.some((info) => info.tag === tag)
      ? []
      : [
          {
            count: 0,
            description: null,
            name: displayName(tag),
            tag,
            tone: "none",
          },
        ]
  ),
];

export const tagsLabelOf = (picked: readonly TagInfo[]) => {
  const [only] = picked;

  if (only === undefined) {
    return t.timeline.tags;
  }

  return picked.length === 1 ? only.name : t.timeline.tagsCount(picked.length);
};

const nextTags = (
  selected: readonly string[],
  value: string,
  checked: boolean
) => {
  if (value === ALL_TAGS) {
    return [];
  }

  const others = selected.filter((tag) => tag !== value);

  return checked ? [...others, value] : others;
};

const keptNoteId = (
  openId: string | null,
  kept: { readonly noteId: string; readonly show: string } | null,
  show: string
) =>
  openId !== null &&
  kept !== null &&
  kept.noteId === openId &&
  kept.show === show
    ? openId
    : null;

const holding = (
  held: readonly NoteId[],
  noteId: NoteId,
  shown: {
    readonly marks: NoteMarks | undefined;
    readonly notes: readonly Note[];
    readonly viewerId: string;
  }
) =>
  held.includes(noteId) ||
  !familyNews(shown.notes, { ...shown, held }).some(
    (note) => note.id === noteId
  )
    ? held
    : [...held, noteId];

const shownTo = <E1, E2>($: {
  readonly props: { readonly viewer: { readonly id: string } };
  readonly queries: {
    readonly marks: AsyncResult.AsyncResult<NoteMarks, E1>;
    readonly pages: AsyncResult.AsyncResult<
      { readonly items: readonly Note[] },
      E2
    >;
  };
}) => ({
  marks: successValue($.queries.marks),
  notes: successValue($.queries.pages)?.items ?? [],
  viewerId: $.props.viewer.id,
});

const SHOWS = [
  { label: t.timeline.showAll, value: "all" as const },
  { label: t.timeline.showPrivate, value: "private" as const },
  { label: t.timeline.showShared, value: "shared" as const },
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
  model: Schema.Struct({
    held: Schema.Array(NoteIdSchema),
    kept: Schema.NullOr(
      Schema.Struct({ noteId: NoteIdSchema, show: ShowSchema })
    ),
    listening: Schema.NullOr(ListeningSchema),
    replayed: Schema.NullOr(NoteIdSchema),
    tagsOpen: Schema.Boolean,
  }),
  name: "TimelinePage",
  props: Schema.Struct({
    quiet: Schema.optional(Schema.Boolean),
    route: TimelineRoute,
    viewer: SessionSchema,
  }),
  queries: {
    marks: { args: () => ({}), query: GetNoteMarks },
    pages: {
      args: ({ props }) =>
        searchText(props.route.search) === "" ? {} : undefined,
      query: ListNotePages,
    },
    playback: {
      args: ({ model }) =>
        model.listening === null
          ? undefined
          : { source: PlaybackSource.Note({ noteId: model.listening.noteId }) },
      dropPrevious: true,
      query: GetNotePlayback,
      restore: false,
    },
    search: {
      args: ({ props }) => {
        const query = searchText(props.route.search);

        return query === ""
          ? undefined
          : { query: { limit: SEARCH_LIMIT, query } };
      },
      debounce: "150 millis",
      query: SearchNotes,
    },
    taxonomy: { args: () => ({ query: {} }), query: ListTaxonomy },
  },
  restore: (model) => ({
    ...model,
    held: [],
    listening: null,
    replayed: null,
  }),
}).make({
  head: ({ props }) => [
    Head.title(
      searchText(props.route.search) === ""
        ? t.timeline.notes
        : t.timeline.search
    ),
  ],
  init: () => ({
    held: [],
    kept: null,
    listening: null,
    replayed: null,
    tagsOpen: false,
  }),
  update: {
    ChangedBottom: ($, { visible }) => {
      const { pages } = $.queries;

      return visible &&
        AsyncResult.isSuccess(pages) &&
        Predicate.isTagged(pages.value.more, "Available")
        ? $.loadMore("pages")
        : $.model;
    },
    ChangedNoteVisibility: ($, { noteId }) =>
      $.evolve({
        kept: () => ({ noteId, show: $.props.route.search.show }),
      }),
    ClearedFilters: ($) =>
      $.evolve({ kept: null }).run(
        Router.patchSearch(AppRoute, $.props.route, {
          by: undefined,
          show: "all",
          tag: [],
        }).pipe(Command.asNoop)
      ),
    ClickedListen: ($, { noteId }) => {
      const held = holding($.model.held, noteId, shownTo($));

      return $.evolve({
        held: () => held,
        listening: (listening) =>
          listening?.noteId === noteId
            ? { ...listening, playing: true }
            : { noteId, playing: true, positionMs: 0, seekRequest: 0 },
        replayed: (replayed) => (held.includes(noteId) ? replayed : noteId),
      }).run(MarkNoteOpened.make({ noteId }));
    },
    ClickedListenPause: ($) => $.evolve({ listening: paused }),
    ClickedLoadMore: ($) => $.loadMore("pages"),
    ClosedTags: ($) => $.evolve({ tagsOpen: false }),
    DeletedNote: ($) =>
      $.evolve({ kept: null }).run(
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
    OpenedNote: ($, { noteId }) =>
      $.evolve({
        held: (held) => holding(held, noteId, shownTo($)),
        listening: paused,
      }),
    OpenedTags: ($) => $.evolve({ tagsOpen: true }),
    PickedRecorder: ($, { by }) =>
      $.evolve({ kept: null }).run(
        Router.patchSearch(AppRoute, $.props.route, {
          by: by === "" ? undefined : by,
        }).pipe(Command.asNoop)
      ),
    PickedShow: ($, { show }) =>
      $.evolve({ kept: null }).run(
        Router.patchSearch(AppRoute, $.props.route, { show }).pipe(
          Command.asNoop
        )
      ),
    PickedTag: ($, { checked, value }) =>
      $.evolve({ kept: null }).run(
        Router.patchSearch(AppRoute, $.props.route, {
          tag: nextTags($.props.route.search.tag, value, checked === true),
        }).pipe(Command.asNoop)
      ),
    ReportedAudio: ($, { noteId, report }) =>
      $.evolve({
        listening: (listening) =>
          listening?.noteId === noteId
            ? afterReport(listening, report)
            : listening,
      }),
  },
  view: (h, model) => {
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

    const openId = Predicate.isTagged(route, "Note")
      ? route.params.noteId
      : null;

    const notes = filterNotes(loaded, {
      by: search.by,
      keepId: keptNoteId(openId, model.kept, search.show),
      show: search.show,
      tags: search.tag,
    });

    const months = groupByMonth(notes, now);
    const recorders = recordersOf(loaded);
    const tags = buildTags(loaded, taxonomy);
    const menuTags = menuTagsOf(tags, search.tag);

    const pickedTags = search.tag.flatMap((tag) =>
      menuTags.filter((info) => info.tag === tag)
    );

    const filtered =
      search.show !== "all" || search.by !== undefined || search.tag.length > 0;

    const recorder = pickedRecorderOf(search.by, recorders);
    const plain = !searching && !filtered;

    const top = plain
      ? feedOf(loaded, {
          held: model.held,
          marks,
          now,
          replayed: model.replayed,
          viewerId: viewer.id,
        })
      : null;

    const playback = successValue(h.queries.playback);
    const { listening } = model;

    const noteHref = (note: Note) =>
      AppRoute.Note.href({ params: { noteId: note.id }, search });

    const excerpts = excerptsOf(searching, h.queries.search);

    const row = (note: Note) => {
      const opened = note.id === openId;
      const audience = audienceOf(note);
      const progress = progressLabel(note);

      return h.li.key(note.id).children(
        h.a
          .class(opened ? "row open" : "row")
          .attrs({
            "aria-current": opened ? "page" : undefined,
            href: noteHref(note),
          })
          .on("click", TimelinePageMessage.OpenedNote({ noteId: note.id }))
          .children(
            h.div.class("row-main").children(
              h.h3
                .class("row-title")
                .children(
                  !opened && isNew(note, marks)
                    ? h.span
                        .class("new-mark")
                        .attrs({ "aria-label": t.timeline.new, role: "img" })
                    : null,
                  h.span.class("row-title-text").children(headingOf(note).title)
                ),
              h.div.class("row-meta").children(
                h.span.children(
                  `${recorderName(note)} · ${whenLabel(note, searching, now)}`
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
              ),
              excerptView(h, excerpts.get(note.id))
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
          .children(t.timeline.notesFailed);
      }

      if (source.initial) {
        return waitingStatus(h, searching);
      }

      if (notes.length === 0 && loaded.length > 0 && filtered) {
        return h.p
          .class("list-status")
          .children(
            t.timeline.noMatchFilters,
            h.button
              .class("text-button")
              .attr("type", "button")
              .on("click", TimelinePageMessage.ClearedFilters())
              .children(t.timeline.clearFilters)
          );
      }

      if (notes.length === 0) {
        return h.p.class("list-status").children(emptyText(searchText(search)));
      }

      if (more !== undefined && Predicate.isTagged(more, "Failed")) {
        return h.p
          .class("list-status")
          .children(
            t.timeline.olderFailed,
            h.button
              .class("text-button")
              .attr("type", "button")
              .on("click", TimelinePageMessage.ClickedLoadMore())
              .children(t.common.tryAgain)
          );
      }

      return h.p
        .class("list-status")
        .children(
          !searching &&
            more !== undefined &&
            Predicate.isTagged(more, "Loading")
            ? t.timeline.loadingOlder
            : ""
        );
    };

    const list = h.section
      .class("list")
      .attr("aria-label", t.timeline.notes)
      .children(
        inPlaceAudio(h, listening, playback, plain && h.props.quiet !== true),
        h.div.class("list-head").children(
          h.div.class("filters").children(
            segmented(h, {
              className: "show",
              key: "show",
              label: t.timeline.show,
              onPick: (show) => TimelinePageMessage.PickedShow({ show }),
              segments: SHOWS,
              value: search.show,
            }),
            h.label
              .class("pill select-pill people")
              .attr("data-active", recorder === undefined ? undefined : "")
              .children(
                h.span
                  .class("pill-avatar")
                  .children(
                    recorder === undefined
                      ? icon(h, "users", 16)
                      : recorder.name.slice(0, 1).toUpperCase()
                  ),
                h.span
                  .class("pill-text")
                  .children(
                    recorder === undefined
                      ? t.timeline.anyone
                      : firstName(recorder.name)
                  ),
                icon(h, "caret", 16),
                h.select
                  .class("select-native")
                  .attr("aria-label", t.timeline.recordedBy)
                  .value(search.by ?? "")
                  .on("change", ({ value }) =>
                    TimelinePageMessage.PickedRecorder({ by: value })
                  )
                  .children(
                    h.option.attr("value", "").children(t.timeline.anyone),
                    recorders.map((option) =>
                      h.option
                        .key(option.id)
                        .attr("value", option.id)
                        .children(option.name)
                    ),
                    recorder !== undefined &&
                      !recorders.some((option) => option.id === recorder.id)
                      ? h.option
                          .attr("value", recorder.id)
                          .children(t.timeline.someone)
                      : null
                  )
              ),
            Menu(h, {
              key: "tags",
              onEmit: (event) => {
                if (Predicate.isTagged(event, "Picked")) {
                  return TimelinePageMessage.PickedTag({
                    checked: event.checked,
                    value: event.value,
                  });
                }

                if (Predicate.isTagged(event, "RequestedOpen")) {
                  return TimelinePageMessage.OpenedTags();
                }

                return Predicate.isTagged(event, "RequestedClose")
                  ? TimelinePageMessage.ClosedTags()
                  : undefined;
              },
              props: {
                align: "end",
                items: [
                  { label: t.timeline.allTags, value: ALL_TAGS },
                  ...menuTags.map((tag) => ({
                    checked: search.tag.includes(tag.tag),
                    label: tag.name,
                    value: tag.tag,
                  })),
                ],
                open: model.tagsOpen,
              },
              view: (menu) =>
                h.div.class("tags-filter").children(
                  menu
                    .trigger({
                      element: h.button.class("pill tags-pill").attrs({
                        "aria-label":
                          pickedTags.length === 0
                            ? t.timeline.tags
                            : t.timeline.tagsSelected(pickedTags.length),
                        "data-active": pickedTags.length === 0 ? undefined : "",
                        type: "button",
                      }),
                    })
                    .children(
                      pickedTags.length === 0
                        ? icon(h, "tag", 16)
                        : h.span
                            .class("tone-dots")
                            .children(
                              pickedTags
                                .slice(0, 3)
                                .map((tag) =>
                                  h.span
                                    .key(tag.tag)
                                    .class("tone-dot")
                                    .attr("data-tone", tag.tone)
                                )
                            ),
                      h.span
                        .class("pill-text")
                        .children(tagsLabelOf(pickedTags)),
                      icon(h, "caret", 16)
                    ),
                  menu.positioner(h.div.class("menu-positioner")).children(
                    menu.popup(h.div.class("menu tags-menu")).children(
                      menu
                        .item({
                          element: h.div.class("menu-item"),
                          value: ALL_TAGS,
                        })
                        .children(t.timeline.allTags),
                      menuTags.map((tag) =>
                        menu
                          .checkboxItem({
                            element: h.div.class("menu-item tag-item"),
                            value: tag.tag,
                          })
                          .children(
                            h.span
                              .class("tone-dot")
                              .attr("data-tone", tag.tone),
                            h.span.class("tag-item-name").children(tag.name),
                            menu
                              .checkboxItemIndicator({
                                element: h.span.class("tag-item-check"),
                                value: tag.tag,
                              })
                              ?.children(icon(h, "check", 18))
                          )
                      )
                    )
                  )
                ),
            })
          )
        ),
        h.div
          .class("list-scroll")
          .attr("aria-busy", source.waiting ? "true" : "false")
          .children(
            feed(h, {
              failed: AsyncResult.isFailure(h.queries.playback),
              hrefOf: noteHref,
              listening,
              marks,
              onOpen: (note) =>
                TimelinePageMessage.OpenedNote({ noteId: note.id }),
              onPause: () => TimelinePageMessage.ClickedListenPause(),
              onPlay: (note) =>
                TimelinePageMessage.ClickedListen({ noteId: note.id }),
              top,
            }),
            resultsView(
              h,
              searching,
              notes.map(row),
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
                            .attr("aria-label", t.timeline.jumpToMonth)
                            .value(month.key)
                            .on("change", ({ value }) =>
                              TimelinePageMessage.JumpedToMonth({
                                key: value,
                              })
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
          .attr("aria-label", t.timeline.note)
          .children(
            NotePane(h, {
              fallback: () =>
                h.p.class("note-missing").children(t.timeline.noteCouldntShow),
              key: route.params.noteId,
              onEmit: {
                ChangedVisibility: ({ noteId }) =>
                  TimelinePageMessage.ChangedNoteVisibility({ noteId }),
                Deleted: () => TimelinePageMessage.DeletedNote(),
              },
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
              .children(quietWave(h), h.p.children(t.timeline.chooseNote))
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
    ).pipe(Layer.provide(FonotekaBrowser.layer))
  ),
  Component.provide(
    GetNotePlayback.layer.pipe(
      Layer.provide(Layer.mergeAll(FonotekaBrowser.layer, FonotekaShared.layer))
    )
  ),
  Component.provide(
    Layer.mergeAll(GetNoteMarks.layer, MarkNoteOpened.layer).pipe(
      Layer.provide(NoteMarksStore.layer)
    )
  )
);
