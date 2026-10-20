import type { captureNoteContract } from "@murmur/core/contracts";

import { request } from "./api.js";
import {
  encodeWav,
  MAX_RECORDING_SECONDS,
  MAX_WAV_BYTES,
  WAV_SAMPLE_RATE,
} from "./wav.js";

type Capture = typeof captureNoteContract.output.Type;

interface Draft {
  readonly audio: Blob;
  readonly key: string;
  readonly recordedAt: number;
}

const required = <T>(value: T | null): T => {
  if (value === null) {
    throw new Error("The recorder could not initialize. Reload the page.");
  }

  return value;
};

const clockLabel = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// @effect-diagnostics-next-line asyncFunction:off -- Browser Web Audio decoding and offline resampling use native promises.
const toWav = async (encoded: Blob) => {
  const context = new AudioContext();

  try {
    const data = await encoded.arrayBuffer();
    const decoded = await context.decodeAudioData(data);
    const length = Math.ceil(decoded.duration * WAV_SAMPLE_RATE);

    if (length * 2 + 44 > MAX_WAV_BYTES) {
      throw new Error("This recording exceeds Murmur's 32 MiB upload limit.");
    }

    if (length === 0) {
      throw new Error("No audio was recorded. Try again.");
    }

    const offline = new OfflineAudioContext(1, length, WAV_SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();

    return new Blob([encodeWav(rendered.getChannelData(0))], {
      type: "audio/wav",
    });
  } finally {
    await context.close();
  }
};

export const mountRecorder = (onCaptured: (id: string) => void) => {
  const start = required(
    document.querySelector<HTMLButtonElement>("#record-start")
  );

  const panel = required(document.querySelector<HTMLElement>("#recorder"));

  const stop = required(
    document.querySelector<HTMLButtonElement>("#record-stop")
  );

  const send = required(
    document.querySelector<HTMLButtonElement>("#record-send")
  );

  const discard = required(
    document.querySelector<HTMLButtonElement>("#record-discard")
  );

  const preview = required(
    document.querySelector<HTMLAudioElement>("#record-preview")
  );

  const download = required(
    document.querySelector<HTMLAnchorElement>("#record-download")
  );

  const status = required(
    document.querySelector<HTMLElement>("#record-status")
  );

  const time = required(document.querySelector<HTMLElement>("#record-time"));
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let draft: Draft | null = null;
  let sourceAudio: Blob | null = null;
  let previewUrl: string | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let requesting = false;
  let sending = false;
  let disposed = false;

  const releaseStream = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }

    for (const track of stream?.getTracks() ?? []) {
      track.stop();
    }

    stream = null;
  };

  const clearPreview = () => {
    preview.pause();
    preview.removeAttribute("src");
    preview.load();
    preview.hidden = true;

    if (previewUrl !== null) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }

    download.removeAttribute("href");
    download.hidden = true;
  };

  const reset = () => {
    clearPreview();
    draft = null;
    sourceAudio = null;
    recorder = null;
    start.disabled = false;
    send.hidden = true;
    discard.hidden = true;
    stop.hidden = true;
    send.disabled = false;
    discard.disabled = false;
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Convert native MediaRecorder output after its stop event.
  const finishRecording = async (
    chunks: Blob[],
    key: string,
    recordedAt: number,
    mimeType: string
  ) => {
    releaseStream();
    stop.hidden = true;

    if (disposed) {
      return;
    }

    status.textContent = "Preparing your recording…";
    const encoded = new Blob(chunks, { type: mimeType });
    sourceAudio = encoded;

    try {
      const audio = await toWav(encoded);

      if (disposed) {
        return;
      }

      draft = { audio, key, recordedAt };
      sourceAudio = null;
      download.download = "murmur-recording.wav";
      clearPreview();
      previewUrl = URL.createObjectURL(audio);
      preview.src = previewUrl;
      preview.hidden = false;
      download.href = previewUrl;
      download.hidden = false;
      send.hidden = false;
      discard.hidden = false;
      status.textContent = "Ready to send. Listen back first if you like.";
    } catch (error) {
      if (disposed) {
        return;
      }

      clearPreview();
      previewUrl = URL.createObjectURL(encoded);
      download.href = previewUrl;
      download.download = "murmur-recording-source";
      download.hidden = false;
      discard.hidden = false;
      status.textContent = `${error instanceof Error ? error.message : "Could not prepare the recording."} Download it before discarding.`;
    }
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Microphone permission is a native browser promise initiated by a user click.
  const begin = async () => {
    if (!window.isSecureContext || navigator.mediaDevices === undefined) {
      panel.hidden = false;
      status.textContent =
        "Microphone recording needs HTTPS. Open Murmur's HTTPS address to record.";

      return;
    }

    if (!("MediaRecorder" in window)) {
      panel.hidden = false;
      status.textContent =
        "This browser cannot record audio. Try an up-to-date Safari, Firefox, or Chromium browser.";

      return;
    }

    start.disabled = true;
    panel.hidden = false;
    requesting = true;
    status.textContent = "Allow microphone access to start recording.";
    time.textContent = "0:00";

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true },
        video: false,
      });
      requesting = false;

      if (disposed) {
        releaseStream();

        return;
      }

      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));

      recorder =
        mimeType === undefined
          ? new MediaRecorder(stream)
          : new MediaRecorder(stream, { mimeType });
      const activeRecorder = recorder;
      const chunks: Blob[] = [];
      // @effect-diagnostics-next-line cryptoRandomUUID:off -- Generate the recording's retry key once using the browser's secure UUID implementation.
      const key = crypto.randomUUID();
      const recordedAt = Math.floor(performance.timeOrigin + performance.now());
      const beganAt = performance.now();
      activeRecorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      });
      activeRecorder.addEventListener(
        "stop",
        () => {
          void finishRecording(
            chunks,
            key,
            recordedAt,
            activeRecorder.mimeType
          );
        },
        { once: true }
      );
      activeRecorder.addEventListener("error", () => {
        status.textContent =
          "The microphone stopped unexpectedly. Your captured audio is being prepared.";
      });
      activeRecorder.start(1000);
      stop.hidden = false;
      stop.disabled = false;
      status.textContent = "Recording. Stop when you're finished.";
      // @effect-diagnostics-next-line globalTimers:off -- Update the browser recording clock and enforce the duration derived from the server's WAV limit.
      timer = setInterval(() => {
        const elapsed = Math.floor((performance.now() - beganAt) / 1000);
        time.textContent = clockLabel(elapsed);

        if (
          elapsed >= MAX_RECORDING_SECONDS &&
          activeRecorder.state === "recording"
        ) {
          stop.disabled = true;
          activeRecorder.stop();
        }
      }, 1000);
    } catch (error) {
      requesting = false;
      releaseStream();
      start.disabled = false;
      status.textContent =
        error instanceof Error && error.name === "NotAllowedError"
          ? "Microphone access was denied. Allow it in your browser's site settings, then try again."
          : "Could not start the microphone. Check that it is connected and available, then try again.";
    }
  };

  // @effect-diagnostics-next-line asyncFunction:off -- Browser upload waits for the existing capture capability over HTTP.
  const upload = async () => {
    if (draft === null || sending) {
      return;
    }

    const pending = draft;
    sending = true;
    send.disabled = true;
    discard.disabled = true;
    preview.pause();
    status.textContent = "Sending recording…";

    try {
      const query = new URLSearchParams({
        contentType: "audio/wav",
        idempotencyKey: pending.key,
        recordedAt: String(pending.recordedAt),
      });

      const response = await request(
        `/notes?${query}`,
        { body: pending.audio, method: "POST" },
        new AbortController().signal
      );

      // SAFETY: The same-origin capture capability encodes this response with captureNoteContract.output.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The browser consumes its own server's schema-encoded capture response.
      const captured = (await response.json()) as Capture;
      reset();
      status.textContent =
        "Recording saved. Transcription runs in the background. Refresh the note to check its progress.";
      time.textContent = "";
      onCaptured(captured.note.id);
    } catch (error) {
      status.textContent = `${error instanceof Error ? error.message : "Upload failed."} Your recording is still here. Send again to retry safely, or download it.`;
    } finally {
      sending = false;
      send.disabled = false;
      discard.disabled = false;
    }
  };

  start.addEventListener("click", () => {
    void begin();
  });
  stop.addEventListener("click", () => {
    if (recorder?.state === "recording") {
      stop.disabled = true;
      recorder.stop();
    }
  });
  send.addEventListener("click", () => {
    void upload();
  });
  discard.addEventListener("click", () => {
    if (sending) {
      return;
    }

    reset();
    panel.hidden = true;
  });
  window.addEventListener("beforeunload", (event) => {
    if (
      requesting ||
      draft !== null ||
      sourceAudio !== null ||
      recorder?.state === "recording"
    ) {
      event.preventDefault();
    }
  });
  window.addEventListener("pagehide", () => {
    disposed = true;

    if (recorder?.state === "recording") {
      recorder.stop();
    }

    releaseStream();
    clearPreview();
  });
};
