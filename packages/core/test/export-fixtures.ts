import { Schema } from "effect";

import { NoteSchema } from "../src/note.js";
import type { Note } from "../src/note.js";

const decodeNote = Schema.decodeUnknownSync(NoteSchema);

const uuid = (index: number, version: number) =>
  `0199a3b2-6f1e-${version}c3d-8a4b-${String(index).padStart(12, "0")}`;

export const RECORDED_AT = 1_796_890_320_000;

export const makeNote = (index: number, patch: Partial<Note> = {}): Note =>
  decodeNote({
    byteLength: 8,
    contentType: "audio/wav",
    deviceId: null,
    deviceName: null,
    durationMs: 11_000,
    id: uuid(index, 7),
    idempotencyKey: uuid(index, 4),
    newTranscript: null,
    ownerId: null,
    ownerName: null,
    receivedAt: RECORDED_AT + index,
    recordedAt: RECORDED_AT + index * 60_000,
    sha256: "0".repeat(64),
    sharedByLink: false,
    state: "ready",
    summary: null,
    tags: [],
    title: `Note ${index}`,
    transcript: `Words of note ${index}.`,
    visibility: "workspace",
    ...patch,
  });

const ESCAPES = new Map([
  ['"', '"'],
  ["/", "/"],
  ["\\", "\\"],
  ["b", "\b"],
  ["f", "\f"],
  ["n", "\n"],
  ["r", "\r"],
  ["t", "\t"],
]);

const DOUBLE_QUOTED = /^"(?:[^"\\\n]|\\u[0-9a-f]{4}|\\["/\\bfnrt])*"$/u;

const PLAIN = /^[A-Za-z0-9][A-Za-z0-9.:+_-]*$/u;

export const readYamlScalar = (scalar: string): string => {
  if (PLAIN.test(scalar)) {
    return scalar;
  }

  if (!DOUBLE_QUOTED.test(scalar)) {
    throw new Error(`not a YAML scalar this reader accepts: ${scalar}`);
  }

  return scalar
    .slice(1, -1)
    .replaceAll(
      /\\(?:u(?<hex>[0-9a-f]{4})|(?<short>.))/gu,
      (_match, hex: string | undefined, short: string | undefined) =>
        hex === undefined
          ? (ESCAPES.get(short ?? "") ?? "")
          : String.fromCodePoint(Number.parseInt(hex, 16))
    );
};

export interface ReadDocument {
  readonly body: string;
  readonly frontMatter: ReadonlyMap<string, string | readonly string[]>;
}

const OPENING = "---\n";

const CLOSING = "\n---\n";

export const readDocument = (markdown: string): ReadDocument => {
  const end = markdown.indexOf(CLOSING);

  if (!markdown.startsWith(OPENING) || end === -1) {
    throw new Error("the document has no front matter");
  }

  const frontMatter = new Map<string, string | readonly string[]>();
  let list: string[] = [];

  for (const line of markdown.slice(OPENING.length, end).split("\n")) {
    const item = /^ {2}- (?<value>.+)$/u.exec(line);
    const entry = /^(?<key>[a-z_]+):(?: (?<value>.+))?$/u.exec(line);

    if (item?.groups?.value !== undefined) {
      list.push(readYamlScalar(item.groups.value));
    } else if (entry?.groups?.key === undefined) {
      throw new Error(`not a front-matter line: ${JSON.stringify(line)}`);
    } else if (entry.groups.value === undefined) {
      list = [];
      frontMatter.set(entry.groups.key, list);
    } else if (entry.groups.value === "[]") {
      frontMatter.set(entry.groups.key, []);
    } else {
      frontMatter.set(entry.groups.key, readYamlScalar(entry.groups.value));
    }
  }

  return { body: markdown.slice(end + CLOSING.length), frontMatter };
};
