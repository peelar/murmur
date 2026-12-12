import { Clock, Context, Effect, Layer, Option } from "effect";
import { KeyValueStore } from "effect/persistence";

import { markOpened, NoteMarksSchema } from "./note-marks.js";
import type { NoteMarks } from "./note-marks.js";

const STORAGE_KEY = "fonoteka/note-marks";

export class NoteMarksStore extends Context.Service<
  NoteMarksStore,
  {
    readonly open: (noteId: string) => Effect.Effect<void>;
    readonly read: Effect.Effect<NoteMarks>;
  }
>()("@fonoteka/web/note-marks-store") {
  static readonly layer = Layer.effect(
    NoteMarksStore,
    Effect.gen(function* noteMarksStore() {
      const store = KeyValueStore.toSchemaStore(
        yield* KeyValueStore.KeyValueStore,
        NoteMarksSchema
      );

      const fresh = Clock.currentTimeMillis.pipe(
        Effect.map((since): NoteMarks => ({ opened: [], since }))
      );

      const stored = (found: Option.Option<NoteMarks>) =>
        Option.isSome(found)
          ? Effect.succeed(found.value)
          : fresh.pipe(Effect.tap((marks) => store.set(STORAGE_KEY, marks)));

      const read = store.get(STORAGE_KEY).pipe(
        Effect.flatMap(stored),
        Effect.catchTags({
          KeyValueStoreError: () => fresh,
          SchemaError: () => fresh,
        })
      );

      return NoteMarksStore.of({
        open: (noteId) =>
          read.pipe(
            Effect.flatMap((marks) =>
              store.set(STORAGE_KEY, markOpened(marks, noteId))
            ),
            Effect.ignore
          ),
        read,
      });
    })
  );
}
