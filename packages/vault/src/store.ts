import {
  DeviceIdSchema,
  DeviceRecordSchema,
  DeviceSchema,
  MAX_TAXONOMY_TAGS,
  NoteIdSchema,
  NoteSchema,
  planTaxonomy,
  TaxonomyEntrySchema,
  TagListSchema,
} from "@murmur/core";
import type {
  TagDefinition,
  DeviceId,
  DeviceRecord,
  Classification,
  IdempotencyKey,
  NewCapture,
  NoteId,
  NoteCursor,
  NotePage,
  NoteStateChange,
  Transcription,
} from "@murmur/core";
import { Array as Arr, Context, Effect, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";

const PAGE_PROBE = 1;

const noteColumns = (sql: SqlClient.SqlClient) => sql`
  n.id AS "id",
  n.idempotency_key AS "idempotencyKey",
  n.device_id AS "deviceId",
  (SELECT d.name FROM devices d WHERE d.id = n.device_id) AS "deviceName",
  n.duration_ms AS "durationMs",
  n.recorded_at AS "recordedAt",
  n.received_at AS "receivedAt",
  n.content_type AS "contentType",
  n.byte_length AS "byteLength",
  n.sha256 AS "sha256",
  (
    SELECT s.state FROM note_states s
    WHERE s.note_id = n.id
    ORDER BY s.seq DESC
    LIMIT 1
  ) AS "state",
  (SELECT c.summary FROM classifications c WHERE c.note_id = n.id) AS "summary",
  (
    SELECT json_group_array(g.tag)
    FROM (SELECT t.tag FROM note_tags t WHERE t.note_id = n.id ORDER BY t.tag) g
  ) AS "tags",
  (SELECT c.title FROM classifications c WHERE c.note_id = n.id) AS "title",
  (SELECT t.text FROM transcripts t WHERE t.note_id = n.id) AS "transcript"
`;

const NoteRowSchema = Schema.Struct({
  ...NoteSchema.fields,
  tags: Schema.fromJsonString(Schema.Array(Schema.String)),
});

const searchPattern = (query: string): string | null => {
  const words = query.match(/[\p{L}\p{N}]+/gu) ?? [];

  return words.length === 0
    ? null
    : words
        .map((word, index) =>
          index === words.length - 1 ? `"${word}"*` : `"${word}"`
        )
        .join(" ");
};

const makeWorkspaceStore = Effect.gen(function* makeWorkspaceStore() {
  const sql = yield* SqlClient.SqlClient;

  const findById = SqlSchema.findOneOption({
    Request: NoteIdSchema,
    Result: NoteRowSchema,
    execute: (id) =>
      sql`SELECT ${noteColumns(sql)} FROM notes n WHERE n.id = ${id}`,
  });

  const findByKey = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: NoteRowSchema,
    execute: (key) =>
      sql`SELECT ${noteColumns(sql)} FROM notes n WHERE n.idempotency_key = ${key}`,
  });

  const firstPage = SqlSchema.findAll({
    Request: Schema.Int,
    Result: NoteRowSchema,
    execute: (limit) => sql`
      SELECT ${noteColumns(sql)} FROM notes n
      ORDER BY n.received_at DESC, n.id DESC
      LIMIT ${limit}
    `,
  });

  const pageAfter = SqlSchema.findAll({
    Request: Schema.Struct({
      id: Schema.String,
      limit: Schema.Int,
      receivedAt: Schema.Int,
    }),
    Result: NoteRowSchema,
    execute: ({ id, limit, receivedAt }) => sql`
      SELECT ${noteColumns(sql)} FROM notes n
      WHERE n.received_at < ${receivedAt}
         OR (n.received_at = ${receivedAt} AND n.id < ${id})
      ORDER BY n.received_at DESC, n.id DESC
      LIMIT ${limit}
    `,
  });

  const findDeviceById = SqlSchema.findOneOption({
    Request: DeviceIdSchema,
    Result: DeviceRecordSchema,
    execute: (id) => sql`
      SELECT id, name, created_at AS "createdAt", revoked_at AS "revokedAt",
             token_sha256 AS "tokenSha256"
      FROM devices WHERE id = ${id}
    `,
  });

  const allDevices = SqlSchema.findAll({
    Request: Schema.Void,
    Result: DeviceSchema,
    execute: () => sql`
      SELECT id, name, created_at AS "createdAt", revoked_at AS "revokedAt"
      FROM devices ORDER BY created_at DESC, id DESC LIMIT 100
    `,
  });

  const audioKeyOf = SqlSchema.findOneOption({
    Request: NoteIdSchema,
    Result: Schema.Struct({ audioKey: Schema.String }),
    execute: (id) =>
      sql`SELECT audio_key AS "audioKey" FROM notes WHERE id = ${id}`,
  });

  const registerDevice = (device: Omit<DeviceRecord, "revokedAt">) => sql`
    INSERT INTO devices (id, name, token_sha256, created_at, revoked_at)
    VALUES (${device.id}, ${device.name}, ${device.tokenSha256}, ${device.createdAt}, NULL)
  `;

  const revokeDevice = (id: DeviceId, at: number) =>
    sql<{ readonly id: string }>`
      UPDATE devices SET revoked_at = ${at}
      WHERE id = ${id} AND revoked_at IS NULL
      RETURNING id
    `.pipe(Effect.map(Arr.isReadonlyArrayNonEmpty));

  const matchingNotes = SqlSchema.findAll({
    Request: Schema.Struct({ limit: Schema.Int, match: Schema.String }),
    Result: NoteRowSchema,
    execute: ({ limit, match }) => sql`
      SELECT ${noteColumns(sql)}
      FROM (
        SELECT note_id, bm25(notes_fts) AS rank FROM notes_fts
        WHERE notes_fts MATCH ${match} ORDER BY rank LIMIT ${limit}
      ) f
      JOIN notes n ON n.id = f.note_id
      ORDER BY f.rank
    `,
  });

  const unfinishedIds = SqlSchema.findAll({
    Request: Schema.Int,
    Result: Schema.Struct({ id: NoteIdSchema }),
    execute: (limit) => sql`
      SELECT n.id AS "id" FROM notes n
      WHERE (
        SELECT s.state FROM note_states s
        WHERE s.note_id = n.id ORDER BY s.seq DESC LIMIT 1
      ) IN ('captured', 'transcribing', 'classifying', 'retrying')
      ORDER BY n.received_at ASC
      LIMIT ${limit}
    `,
  });

  const recordState = (id: NoteId, change: NoteStateChange) => sql`
    INSERT INTO note_states (note_id, seq, state, attempt, failure, changed_at)
    VALUES (
      ${id},
      COALESCE((SELECT MAX(s.seq) FROM note_states s WHERE s.note_id = ${id}), -1) + 1,
      ${change.state}, ${change.attempt}, ${change.failure}, ${change.at}
    )
  `;

  const reindex = (id: NoteId) =>
    Effect.gen(function* reindexNote() {
      yield* sql`DELETE FROM notes_fts WHERE note_id = ${id}`;
      yield* sql`
        INSERT INTO notes_fts (note_id, title, summary, transcript, tags)
        SELECT n.id, COALESCE(c.title, ''), COALESCE(c.summary, ''),
               COALESCE(t.text, ''),
               COALESCE((SELECT group_concat(g.tag, ' ') FROM note_tags g WHERE g.note_id = n.id), '')
        FROM notes n
        LEFT JOIN classifications c ON c.note_id = n.id
        LEFT JOIN transcripts t ON t.note_id = n.id
        WHERE n.id = ${id}
      `;
    });

  const saveTranscript = (
    id: NoteId,
    transcription: Transcription,
    at: number
  ) =>
    Effect.gen(function* saveTranscriptRow() {
      yield* sql`
        INSERT INTO transcripts (note_id, text, language, model, created_at)
        VALUES (${id}, ${transcription.text}, ${transcription.language}, ${transcription.model}, ${at})
        ON CONFLICT (note_id) DO UPDATE SET
          text = excluded.text, language = excluded.language,
          model = excluded.model, created_at = excluded.created_at
      `;
      yield* reindex(id);
    }).pipe(sql.withTransaction);

  const saveClassification = (
    id: NoteId,
    classification: Classification,
    at: number
  ) =>
    Effect.gen(function* saveClassificationRows() {
      yield* sql`
        INSERT INTO classifications (note_id, title, summary, model, created_at)
        VALUES (${id}, ${classification.title}, ${classification.summary}, ${classification.model}, ${at})
        ON CONFLICT (note_id) DO UPDATE SET
          title = excluded.title, summary = excluded.summary,
          model = excluded.model, created_at = excluded.created_at
      `;
      yield* sql`DELETE FROM note_tags WHERE note_id = ${id}`;
      yield* Effect.all(
        classification.tags.map(
          (tag) =>
            sql`INSERT OR IGNORE INTO note_tags (note_id, tag) VALUES (${id}, ${tag})`
        )
      );
      yield* reindex(id);
    }).pipe(sql.withTransaction);

  const deleteNote = (id: NoteId) =>
    Effect.gen(function* deleteNoteRows() {
      const audioKey = yield* audioKeyOf(id);

      if (Option.isNone(audioKey)) {
        return Option.none<string>();
      }

      yield* sql`DELETE FROM notes_fts WHERE note_id = ${id}`;
      yield* sql`DELETE FROM note_tags WHERE note_id = ${id}`;
      yield* sql`DELETE FROM classifications WHERE note_id = ${id}`;
      yield* sql`DELETE FROM transcripts WHERE note_id = ${id}`;
      yield* sql`DELETE FROM note_states WHERE note_id = ${id}`;
      yield* sql`DELETE FROM notes WHERE id = ${id}`;

      return Option.some(audioKey.value.audioKey);
    }).pipe(sql.withTransaction);

  const currentTaxonomy = SqlSchema.findAll({
    Request: Schema.Void,
    Result: TaxonomyEntrySchema,
    execute: () => sql`
      SELECT tag, name, description, tone FROM taxonomy
      ORDER BY position
      LIMIT ${MAX_TAXONOMY_TAGS}
    `,
  });

  const replaceTaxonomy = (definitions: readonly TagDefinition[]) =>
    Effect.gen(function* replaceTaxonomyRows() {
      const validated =
        yield* Schema.decodeUnknownEffect(TagListSchema)(definitions);

      const planned = planTaxonomy(yield* currentTaxonomy(), validated);

      yield* sql`DELETE FROM taxonomy`;
      yield* Effect.all(
        planned.map(
          (entry, position) => sql`
            INSERT INTO taxonomy (tag, name, description, tone, position)
            VALUES (${entry.tag}, ${entry.name}, ${entry.description}, ${entry.tone}, ${position})
          `
        )
      );

      return planned;
    }).pipe(sql.withTransaction);

  const search = (query: string, limit: number) => {
    const match = searchPattern(query);

    return match === null
      ? Effect.succeed([])
      : matchingNotes({ limit, match });
  };

  const insertCapture = (capture: NewCapture) =>
    sql<{ readonly id: string }>`
      INSERT INTO notes (
        id, idempotency_key, device_id, recorded_at, received_at,
        audio_key, content_type, byte_length, sha256, duration_ms
      ) VALUES (
        ${capture.id}, ${capture.idempotencyKey}, ${capture.deviceId},
        ${capture.recordedAt}, ${capture.receivedAt}, ${capture.audioKey},
        ${capture.contentType}, ${capture.byteLength}, ${capture.sha256},
        ${capture.durationMs}
      )
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id
    `;

  const insertCapturedState = (capture: NewCapture) => sql`
    INSERT INTO note_states (note_id, seq, state, attempt, failure, changed_at)
    VALUES (${capture.id}, 0, 'captured', 0, NULL, ${capture.receivedAt})
  `;

  const record = (capture: NewCapture) =>
    Effect.gen(function* recordInTransaction() {
      const inserted = yield* insertCapture(capture);

      if (Arr.isReadonlyArrayNonEmpty(inserted)) {
        yield* insertCapturedState(capture);
      }

      const note = yield* findByKey(capture.idempotencyKey).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.die(
                new Error(
                  `note for idempotency key ${capture.idempotencyKey} vanished inside its own transaction`
                )
              ),
            onSome: Effect.succeed,
          })
        )
      );

      return { inserted: Arr.isReadonlyArrayNonEmpty(inserted), note };
    }).pipe(sql.withTransaction);

  const listNotes = (limit: number, after: Option.Option<NoteCursor>) =>
    Option.match(after, {
      onNone: () => firstPage(limit + PAGE_PROBE),
      onSome: (cursor) =>
        pageAfter({
          id: cursor.id,
          limit: limit + PAGE_PROBE,
          receivedAt: cursor.receivedAt,
        }),
    }).pipe(
      Effect.map((rows): NotePage => {
        const notes = rows.slice(0, limit);
        const last = notes.at(-1);

        return {
          next:
            rows.length > limit && last !== undefined
              ? { id: last.id, receivedAt: last.receivedAt }
              : null,
          notes,
        };
      })
    );

  return {
    allDevices: () => allDevices(),
    deleteNote,
    findAudioKey: (id: NoteId) =>
      audioKeyOf(id).pipe(Effect.map(Option.map(({ audioKey }) => audioKey))),
    findById,
    findByKey: (key: IdempotencyKey) => findByKey(key),
    findDevice: (id: DeviceId) => findDeviceById(id),
    findUnfinished: (limit: number) =>
      unfinishedIds(limit).pipe(Effect.map((rows) => rows.map(({ id }) => id))),
    getTaxonomy: () => currentTaxonomy(),
    listNotes,
    recordCapture: record,
    recordState,
    registerDevice,
    revokeDevice,
    saveClassification,
    saveTranscript,
    search,
    setTaxonomy: replaceTaxonomy,
  } as const;
});

export class WorkspaceStore extends Context.Service<
  WorkspaceStore,
  Effect.Success<typeof makeWorkspaceStore>
>()("@murmur/vault/WorkspaceStore", { make: makeWorkspaceStore }) {}
