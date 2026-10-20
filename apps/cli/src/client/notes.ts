import type {
  getNoteContract,
  listNotesContract,
  searchNotesContract,
} from "@murmur/core/contracts";

import { request } from "./api.js";
import { mountRecorder } from "./recorder.js";

type Note = typeof getNoteContract.output.Type;

type Page =
  | typeof listNotesContract.output.Type
  | typeof searchNotesContract.output.Type;

type Cursor = typeof listNotesContract.output.Type.next;

type ListInput = typeof listNotesContract.input.Type;

const required = <T>(value: T | null): T => {
  if (value === null) {
    throw new Error("The notes page could not initialize. Reload the page.");
  }

  return value;
};

const element = (id: string) =>
  required(document.querySelector<HTMLElement>(`#${id}`));

const input = (id: string) =>
  required(document.querySelector<HTMLInputElement>(`#${id}`));

const button = (id: string) =>
  required(document.querySelector<HTMLButtonElement>(`#${id}`));

const text = (id: string, value: string) => {
  element(id).textContent = value;
};

const show = (id: string, visible: boolean) => {
  element(id).hidden = !visible;
};

const dateLabel = (value: number) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);

const titleOf = (note: Note) => {
  const title = note.title?.trim() ?? "";

  const firstLine = note.transcript?.split("\n")[0]?.slice(0, 80).trim() ?? "";

  return (
    [title, firstLine].find((candidate) => candidate !== "") ??
    "Untitled recording"
  );
};

const stateLabel = (state: Note["state"]) => {
  if (state === "ready") {
    return "Transcribed";
  }

  if (state === "failed") {
    return "Processing failed";
  }

  if (state === "captured") {
    return "Captured";
  }

  return "Processing";
};

const report = (message: string, signal: AbortSignal) => {
  if (!signal.aborted) {
    text("message", message);
  }
};

const listStatus = (count: number, query: string) => {
  if (count === 0) {
    return query === ""
      ? "No notes yet. Send a recording to get started."
      : "No matching notes. Try another word.";
  }

  const suffix = query === "" ? "Newest first" : "Up to 50 search results";

  return `${count} ${count === 1 ? "note" : "notes"} · ${suffix}`;
};

const transcriptOf = (note: Note) =>
  note.transcript ??
  (note.state === "failed"
    ? "Processing failed. Your recording is saved and can still be played."
    : "No transcript yet. Your recording is saved. Refresh to check for updates.");

const noteOptions = (
  query: string,
  cursor: Cursor,
  append: boolean
): RequestInit => {
  if (query !== "") {
    return {};
  }

  const body: ListInput =
    append && cursor !== null ? { after: cursor, limit: 30 } : { limit: 30 };

  return { body: JSON.stringify(body), method: "POST" };
};

const start = () => {
  const audio = required(document.querySelector<HTMLAudioElement>("#audio"));
  let cursor: Cursor = null;
  let selectedId: string | null = null;
  let audioUrl: string | null = null;
  let listRequest: AbortController | null = null;
  let noteRequest: AbortController | null = null;
  let query = "";

  const clearAudio = () => {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();

    if (audioUrl !== null) {
      URL.revokeObjectURL(audioUrl);
      audioUrl = null;
    }

    show("audio", false);
    show("play", true);
    button("play").disabled = false;
    text("audio-status", "");
  };

  const highlight = () => {
    for (const item of element("notes").querySelectorAll<HTMLButtonElement>(
      "button"
    )) {
      item.setAttribute("aria-current", String(item.dataset.id === selectedId));
    }
  };

  const renderNote = (note: Note) => {
    text("note-title", titleOf(note));
    text("note-date", dateLabel(note.recordedAt));
    // @effect-diagnostics-next-line globalDate:off -- Render a server timestamp as a browser time element.
    const timestamp = new Date(note.recordedAt).toISOString();
    required(document.querySelector<HTMLTimeElement>("#note-date")).dateTime =
      timestamp;
    text("note-state", stateLabel(note.state));
    text("summary", note.summary ?? "");
    show("summary", Boolean(note.summary));
    element("tags").replaceChildren(
      ...note.tags.map((tag) => {
        const item = document.createElement("span");
        item.textContent = tag;

        return item;
      })
    );
    text(
      "audio-size",
      `${(note.byteLength / 1024 / 1024).toFixed(2)} MB · Original WAV`
    );
    text("transcript", transcriptOf(note));
    show("copy", Boolean(note.transcript));
    text("copy", "Copy text");
    show("note", true);
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Browser selection waits for a native HTTP response.
  const selectNote = async (id: string) => {
    noteRequest?.abort();
    const controller = new AbortController();
    noteRequest = controller;
    selectedId = id;
    clearAudio();
    highlight();
    show("note", false);
    show("selection-empty", false);
    text("message", "Loading note…");

    try {
      const response = await request(
        `/notes/${encodeURIComponent(id)}`,
        {},
        controller.signal
      );

      // SAFETY: The same-origin server encodes this response with getNoteContract.output.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The browser consumes the schema-encoded response from its own server.
      const note = (await response.json()) as Note;

      if (controller.signal.aborted) {
        return;
      }

      text("message", "");
      renderNote(note);
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "Unable to reach Murmur. Check your connection and try again.",
        controller.signal
      );
    }
  };

  const noteButton = (note: Note) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "note-item";
    item.dataset.id = note.id;
    const title = document.createElement("strong");
    title.textContent = titleOf(note);
    const preview = document.createElement("span");
    preview.className = "preview";
    preview.textContent =
      note.summary ?? note.transcript ?? "Recording saved. Transcript pending.";
    const meta = document.createElement("small");
    const date = document.createElement("span");
    date.textContent = dateLabel(note.recordedAt);
    const state = document.createElement("span");
    state.textContent = stateLabel(note.state);
    meta.append(date, state);
    item.append(title, preview, meta);
    item.addEventListener("click", () => {
      void selectNote(note.id);
    });

    return item;
  };

  const updateSelection = (notes: readonly Note[]) => {
    const [first] = notes;

    if (first !== undefined) {
      void selectNote(
        notes.find((note) => note.id === selectedId)?.id ?? first.id
      );

      return;
    }

    selectedId = null;
    noteRequest?.abort();
    clearAudio();
    show("note", false);
    show("selection-empty", true);
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Browser pagination waits for a native HTTP response.
  const loadNotes = async (append = false) => {
    listRequest?.abort();
    const controller = new AbortController();
    listRequest = controller;
    text("message", "");
    text("list-status", "Loading notes…");
    button("more").disabled = true;

    try {
      const path =
        query === ""
          ? "/listNotes"
          : `/search?query=${encodeURIComponent(query)}&limit=50`;

      const response = await request(
        path,
        noteOptions(query, cursor, append),
        controller.signal
      );

      // SAFETY: The same-origin server encodes these responses with listNotesContract.output or searchNotesContract.output.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The browser consumes schema-encoded responses from its own server.
      const page = (await response.json()) as Page;

      if (controller.signal.aborted) {
        return false;
      }

      if (!append) {
        element("notes").replaceChildren();
      }

      element("notes").append(...page.notes.map(noteButton));
      cursor = "next" in page ? page.next : null;
      show("more", cursor !== null);
      button("more").disabled = false;
      text("list-status", listStatus(element("notes").children.length, query));

      if (!append) {
        updateSelection(page.notes);
      }

      highlight();

      return true;
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "Unable to reach Murmur. Check your connection and try again.",
        controller.signal
      );

      if (!controller.signal.aborted) {
        text("list-status", "Could not load notes.");
        button("more").disabled = false;
      }

      return false;
    }
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Browser audio playback waits for native fetch and media promises.
  const playRecording = async () => {
    const id = selectedId;
    const controller = noteRequest;

    if (id === null || controller === null) {
      return;
    }

    button("play").disabled = true;
    text("audio-status", "Loading recording…");

    try {
      const response = await request(
        `/notes/${encodeURIComponent(id)}/audio`,
        {},
        controller.signal
      );

      const blob = await response.blob();

      if (controller.signal.aborted || selectedId !== id) {
        return;
      }

      audioUrl = URL.createObjectURL(blob);
      audio.src = audioUrl;
      show("audio", true);
      show("play", false);
      text("audio-status", "");
      await audio.play().catch(() => {
        text("audio-status", "Recording ready. Press play to listen.");
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        text("audio-status", "Could not load the recording. Try again.");
        button("play").disabled = false;
      }

      report(
        error instanceof Error
          ? error.message
          : "Unable to reach Murmur. Check your connection and try again.",
        controller.signal
      );
    }
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Browser clipboard access returns a native promise.
  const copyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(
        element("transcript").textContent ?? ""
      );
      text("copy", "Copied");
    } catch {
      text(
        "message",
        "Select the transcript text to copy it. Clipboard access requires HTTPS in this browser."
      );
    }
  };

  element("search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    query = input("search").value.trim();
    void loadNotes();
  });
  input("search").addEventListener("search", () => {
    if (input("search").value === "") {
      query = "";
      void loadNotes();
    }
  });
  element("refresh").addEventListener("click", () => {
    void loadNotes();
  });
  element("more").addEventListener("click", () => {
    void loadNotes(true);
  });
  element("play").addEventListener("click", () => {
    void playRecording();
  });
  audio.addEventListener("error", () => {
    if (audioUrl !== null) {
      text(
        "audio-status",
        "This recording could not be played by your browser."
      );
    }
  });
  element("copy").addEventListener("click", () => {
    void copyTranscript();
  });
  window.addEventListener("pagehide", clearAudio);

  try {
    sessionStorage.removeItem("murmur.token");
  } catch {
    text(
      "message",
      "Browser storage cleanup is unavailable. Close old Murmur tabs to clear any previous token."
    );
  }

  mountRecorder((id) => {
    selectedId = id;
    query = "";
    input("search").value = "";
    void loadNotes();
  });
  void loadNotes();
};

start();
