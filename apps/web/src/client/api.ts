import type {
  captureNoteContract,
  deleteNoteContract,
  getNoteContract,
  listNotesContract,
  listTaxonomyContract,
  searchNotesContract,
} from "@murmur/core/contracts";
import { Predicate } from "effect";

export type Note = typeof getNoteContract.output.Type;

export type NotePage = typeof listNotesContract.output.Type;

export type NoteCursor = NonNullable<NotePage["next"]>;

export type SearchResult = typeof searchNotesContract.output.Type;

export type Taxonomy = typeof listTaxonomyContract.output.Type;

export type TaxonomyEntry = Taxonomy["tags"][number];

export interface TagDefinition {
  readonly description: string;
  readonly name: string;
}

export type Capture = typeof captureNoteContract.output.Type;

export type Removal = typeof deleteNoteContract.output.Type;

export interface Draft {
  readonly audio: Blob;
  readonly key: string;
  readonly recordedAt: number;
}

export const PAGE_SIZE = 100;

const NAMED_FAILURES = new Map([
  [
    "ArchiveUnavailable",
    "Murmur's recordings aren't answering. Try again in a moment.",
  ],
  ["AudioTooLarge", "This recording is larger than Murmur accepts (32 MiB)."],
  ["EmptyAudio", "No sound was recorded. Try again."],
  ["NoteNotFound", "This note is no longer in the vault."],
  [
    "VaultUnavailable",
    "Murmur's notes aren't answering. Try again in a moment.",
  ],
]);

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// @effect-diagnostics-next-line asyncFunction:off -- Reading a native response body is a browser promise.
const failureTag = async (response: Response) => {
  try {
    const body: unknown = await response.json();

    return Predicate.hasProperty(body, "_tag") && Predicate.isString(body._tag)
      ? body._tag
      : null;
  } catch {
    return null;
  }
};

const failureMessage = (status: number) => {
  if (status === 400) {
    return "Murmur couldn't accept that. Check the tag names and descriptions.";
  }

  if (status === 401) {
    return "Murmur could not confirm it's you. Open it through its Tailscale address.";
  }

  if (status === 404) {
    return "This note is no longer in the vault.";
  }

  if (status === 413) {
    return "This recording is larger than Murmur accepts (32 MiB).";
  }

  return `Murmur couldn't answer just now (HTTP ${status}). Try again in a moment.`;
};

// @effect-diagnostics-next-line asyncFunction:off -- The browser calls its own server's capability projections without shipping an Effect runtime.
const send = async (path: string, init: RequestInit, signal?: AbortSignal) => {
  try {
    // @effect-diagnostics-next-line globalFetch:off -- Native fetch is the browser's transport to the capability projections.
    return await fetch(`/browser${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type":
          init.body instanceof Blob ? init.body.type : "application/json",
      },
      signal: signal ?? null,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    throw new Error(
      "Murmur is out of reach. Check your connection and try again.",
      {
        cause: error,
      }
    );
  }
};

// @effect-diagnostics-next-line asyncFunction:off -- The browser calls its own server's capability projections without shipping an Effect runtime.
const request = async (
  path: string,
  init: RequestInit,
  signal?: AbortSignal
) => {
  const response = await send(path, init, signal);

  if (!response.ok) {
    const tag = response.status === 401 ? null : await failureTag(response);

    throw new ApiError(
      (tag === null ? undefined : NAMED_FAILURES.get(tag)) ??
        failureMessage(response.status),
      response.status
    );
  }

  return response;
};

// @effect-diagnostics-next-line asyncFunction:off -- Reading a native response body is a browser promise.
const json = async <A>(response: Response): Promise<A> =>
  // SAFETY: The same-origin server encodes every response with the named contract's output schema.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The browser consumes schema-encoded responses from its own server.
  (await response.json()) as A;

const known = (note: Note): Note => ({
  ...note,
  deviceName: note.deviceName ?? null,
  durationMs: note.durationMs ?? null,
});

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const listNotes = async (
  after: NoteCursor | null,
  signal?: AbortSignal
): Promise<NotePage> => {
  const page = await json<NotePage>(
    await request(
      "/listNotes",
      {
        body: JSON.stringify(
          after === null ? { limit: PAGE_SIZE } : { after, limit: PAGE_SIZE }
        ),
        method: "POST",
      },
      signal
    )
  );

  return { ...page, notes: page.notes.map(known) };
};

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const searchNotes = async (
  query: string,
  signal?: AbortSignal
): Promise<SearchResult> => {
  const result = await json<SearchResult>(
    await request(
      `/search?${new URLSearchParams({ limit: String(PAGE_SIZE), query })}`,
      {},
      signal
    )
  );

  return { notes: result.notes.map(known) };
};

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const getNote = async (id: string, signal?: AbortSignal) =>
  known(
    await json<Note>(
      await request(`/notes/${encodeURIComponent(id)}`, {}, signal)
    )
  );

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const getNoteAudio = async (id: string, signal?: AbortSignal) => {
  const response = await request(
    `/notes/${encodeURIComponent(id)}/audio`,
    {},
    signal
  );

  return await response.blob();
};

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const listTaxonomy = async (signal?: AbortSignal) =>
  await json<Taxonomy>(await request("/taxonomy", {}, signal));

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const captureNote = async (draft: Draft) =>
  await json<Capture>(
    await request(
      `/notes?${new URLSearchParams({
        contentType: "audio/wav",
        idempotencyKey: draft.key,
        recordedAt: String(draft.recordedAt),
      })}`,
      { body: draft.audio, method: "POST" }
    )
  );

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const deleteNote = async (id: string) =>
  await json<Removal>(
    await request(`/notes/${encodeURIComponent(id)}`, { method: "DELETE" })
  );

// @effect-diagnostics-next-line asyncFunction:off -- Browser capability call over native fetch.
export const saveTaxonomy = async (tags: readonly TagDefinition[]) =>
  await json<Taxonomy>(
    await request("/taxonomy", {
      body: JSON.stringify({ tags }),
      method: "PUT",
    })
  );
