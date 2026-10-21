import { Effect } from "effect";
import { Migrator, SqlClient } from "effect/sql";

export const migrations = Migrator.fromRecord({
  "0001_create_notes": Effect.gen(function* createNotes() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`
      CREATE TABLE notes (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        device_id TEXT,
        recorded_at INTEGER NOT NULL,
        received_at INTEGER NOT NULL,
        audio_key TEXT NOT NULL,
        content_type TEXT NOT NULL,
        byte_length INTEGER NOT NULL,
        sha256 TEXT NOT NULL
      )
    `;
    yield* sql`CREATE INDEX notes_by_received ON notes (received_at DESC, id DESC)`;
    yield* sql`
      CREATE TABLE note_states (
        note_id TEXT NOT NULL REFERENCES notes (id),
        seq INTEGER NOT NULL,
        state TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        failure TEXT,
        changed_at INTEGER NOT NULL,
        PRIMARY KEY (note_id, seq)
      )
    `;
  }),
  "0002_create_devices": Effect.gen(function* createDevices() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`
      CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        token_sha256 TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        revoked_at INTEGER
      )
    `;
  }),
  "0003_create_derivations": Effect.gen(function* createDerivations() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`
      CREATE TABLE transcripts (
        note_id TEXT PRIMARY KEY REFERENCES notes (id),
        text TEXT NOT NULL,
        language TEXT,
        model TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
    yield* sql`
      CREATE TABLE classifications (
        note_id TEXT PRIMARY KEY REFERENCES notes (id),
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        model TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
    yield* sql`
      CREATE TABLE note_tags (
        note_id TEXT NOT NULL REFERENCES notes (id),
        tag TEXT NOT NULL,
        PRIMARY KEY (note_id, tag)
      )
    `;
    yield* sql`CREATE INDEX note_tags_by_tag ON note_tags (tag, note_id)`;
    yield* sql`
      CREATE VIRTUAL TABLE notes_fts USING fts5(
        note_id UNINDEXED, title, summary, transcript, tags,
        tokenize = 'porter unicode61'
      )
    `;
  }),
  "0004_add_note_duration": Effect.gen(function* addNoteDuration() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`ALTER TABLE notes ADD COLUMN duration_ms INTEGER`;
  }),
  "0005_create_taxonomy": Effect.gen(function* createTaxonomy() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`
      CREATE TABLE taxonomy (
        tag TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        tone TEXT NOT NULL,
        position INTEGER NOT NULL
      )
    `;
    yield* sql`CREATE INDEX taxonomy_by_position ON taxonomy (position)`;
  }),
});
