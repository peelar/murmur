import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber, Layer, Ref, Stream } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { TestQuery } from "effect/ui/testing";

import type { Note } from "../src/client/domain/note.js";
import { GetNote } from "../src/client/fonoteka-browser/queries/get-note.js";
import { FonotekaBrowser } from "../src/client/fonoteka-browser/services/fonoteka-browser.js";
import { makeNote } from "./fixtures.js";

const transcribing = makeNote(1, {
  recordedAt: 1_765_000_000_000,
  state: "transcribing",
});

const ready = makeNote(1, {
  recordedAt: 1_765_000_000_000,
  transcript: "More blueberries please.",
});

const serving = (answers: Ref.Ref<readonly Note[]>) =>
  GetNote.layer.pipe(
    Layer.provide(FonotekaBrowser.layer),
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Ref.modify(answers, ([next, ...rest]) => [
            next ?? ready,
            rest.length === 0 ? [next ?? ready] : rest,
          ]).pipe(
            Effect.map((note) =>
              HttpClientResponse.fromWeb(request, Response.json(note))
            )
          )
        )
      )
    ),
    Layer.merge(TestQuery.layer())
  );

describe("an open note", () => {
  it.effect("follows its processing until the transcript arrives", () =>
    Effect.gen(function* follows() {
      const answers = yield* Ref.make<readonly Note[]>([
        transcribing,
        transcribing,
        ready,
      ]);

      const fetchCount = TestQuery.fetches.pipe(
        Effect.map((fetches) => fetches.length)
      );

      yield* Effect.gen(function* watching() {
        const watcher = yield* GetNote.changes({
          params: { noteId: transcribing.id },
          query: {},
        }).pipe(Stream.runDrain, Effect.forkScoped);

        yield* TestClock.adjust("1 second");
        expect(yield* fetchCount).toBe(1);

        yield* TestClock.adjust("3 seconds");
        yield* TestClock.adjust("3 seconds");
        expect(yield* fetchCount).toBe(3);

        yield* TestClock.adjust("1 minute");
        expect(yield* fetchCount).toBe(3);

        yield* Fiber.interrupt(watcher);
      }).pipe(Effect.scoped, Effect.provide(serving(answers)));
    })
  );
});
