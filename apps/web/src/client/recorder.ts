import { useCallback, useEffect, useRef, useState } from "react";

import type { Draft } from "./api.js";
import { toWav } from "./audio.js";
import { MAX_RECORDING_SECONDS } from "./wav.js";

export type RecorderState =
  | { readonly phase: "idle" }
  | { readonly phase: "requesting" }
  | { readonly phase: "recording" }
  | { readonly phase: "preparing" }
  | { readonly phase: "ready"; readonly draft: Draft; readonly url: string }
  | {
      readonly phase: "failed";
      readonly message: string;
      readonly rescue: string | null;
    };

interface Session {
  readonly context: AudioContext;
  discarded: boolean;
  frame: number;
  readonly recorder: MediaRecorder;
  readonly stream: MediaStream;
}

interface Take {
  readonly chunks: readonly Blob[];
  readonly key: string;
  readonly mimeType: string;
  readonly recordedAt: number;
}

const MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

const now = () => Math.floor(performance.timeOrigin + performance.now());

const unavailableReason = () => {
  if (!window.isSecureContext || navigator.mediaDevices === undefined) {
    return "Recording needs Murmur's HTTPS address. Open it from there to record.";
  }

  if (!("MediaRecorder" in window)) {
    return "This browser can't record audio. An up-to-date Safari, Firefox, or Chrome can.";
  }

  return null;
};

const DENIED =
  "Murmur needs the microphone. Allow it in your browser's site settings, then try again.";

const UNAVAILABLE =
  "The microphone didn't start. Check it's connected and not in use, then try again.";

const levelOf = (analyser: AnalyserNode, buffer: Float32Array<ArrayBuffer>) => {
  analyser.getFloatTimeDomainData(buffer);
  let sum = 0;

  for (const sample of buffer) {
    sum += sample * sample;
  }

  return Math.min(1, Math.sqrt(sum / buffer.length) * 4);
};

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) {
    track.stop();
  }
};

export const useRecorder = () => {
  const [state, setState] = useState<RecorderState>({ phase: "idle" });
  const [seconds, setSeconds] = useState(0);
  const session = useRef<Session | null>(null);
  const meter = useRef<HTMLElement | null>(null);
  const url = useRef<string | null>(null);
  const alive = useRef(true);

  const release = useCallback(() => {
    const { current } = session;
    session.current = null;

    if (current === null) {
      return;
    }

    cancelAnimationFrame(current.frame);
    stopTracks(current.stream);
    void current.context.close();
  }, []);

  const discard = useCallback(() => {
    const { current } = session;

    if (current === null) {
      return;
    }

    current.discarded = true;

    if (current.recorder.state === "recording") {
      current.recorder.stop();
    }
  }, []);

  const attachMeter = useCallback((node: HTMLElement | null) => {
    meter.current = node;
  }, []);

  const forgetUrl = useCallback(() => {
    if (url.current !== null) {
      URL.revokeObjectURL(url.current);
      url.current = null;
    }
  }, []);

  const keepUrl = useCallback(
    (blob: Blob) => {
      forgetUrl();
      const created = URL.createObjectURL(blob);
      url.current = created;

      return created;
    },
    [forgetUrl]
  );

  const finish = useCallback(
    // @effect-diagnostics-next-line asyncFunction:off -- Converting MediaRecorder output uses native Web Audio promises.
    async (take: Take) => {
      release();

      if (!alive.current) {
        return;
      }

      setState({ phase: "preparing" });
      const source = new Blob([...take.chunks], { type: take.mimeType });

      try {
        const audio = await toWav(source);

        if (alive.current) {
          setState({
            draft: { audio, key: take.key, recordedAt: take.recordedAt },
            phase: "ready",
            url: keepUrl(audio),
          });
        }
      } catch (error) {
        if (alive.current) {
          setState({
            message:
              error instanceof Error
                ? error.message
                : "Murmur couldn't prepare this recording.",
            phase: "failed",
            rescue: keepUrl(source),
          });
        }
      }
    },
    [keepUrl, release]
  );

  const begin = useCallback(
    (stream: MediaStream) => {
      const mimeType = MIME_TYPES.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder =
        mimeType === undefined
          ? new MediaRecorder(stream)
          : new MediaRecorder(stream, { mimeType });

      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      const chunks: Blob[] = [];
      // @effect-diagnostics-next-line cryptoRandomUUID:off -- The recording's retry key is generated once with the browser's secure UUID.
      const key = crypto.randomUUID();
      const recordedAt = now();
      const began = performance.now();

      const current: Session = {
        context,
        discarded: false,
        frame: 0,
        recorder,
        stream,
      };

      session.current = current;
      let smoothed = 0;
      let shown = 0;

      const tick = () => {
        smoothed = smoothed * 0.8 + levelOf(analyser, buffer) * 0.2;
        meter.current?.style.setProperty("--level", smoothed.toFixed(3));
        const elapsed = Math.floor((performance.now() - began) / 1000);

        if (elapsed !== shown) {
          shown = elapsed;
          setSeconds(elapsed);
        }

        if (
          elapsed >= MAX_RECORDING_SECONDS &&
          recorder.state === "recording"
        ) {
          recorder.stop();

          return;
        }

        current.frame = requestAnimationFrame(tick);
      };

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      });
      recorder.addEventListener(
        "stop",
        () => {
          if (!current.discarded) {
            void finish({
              chunks,
              key,
              mimeType: recorder.mimeType,
              recordedAt,
            });
          }
        },
        { once: true }
      );
      recorder.start(1000);
      current.frame = requestAnimationFrame(tick);
      setState({ phase: "recording" });
    },
    [finish]
  );

  // @effect-diagnostics-next-line asyncFunction:off -- Microphone permission is a native browser promise started by a tap.
  const start = useCallback(async () => {
    const reason = unavailableReason();

    if (reason !== null) {
      setState({ message: reason, phase: "failed", rescue: null });

      return;
    }

    forgetUrl();
    setSeconds(0);
    setState({ phase: "requesting" });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      });

      if (alive.current) {
        begin(stream);
      } else {
        stopTracks(stream);
      }
    } catch (error) {
      release();

      if (alive.current) {
        setState({
          message:
            error instanceof DOMException && error.name === "NotAllowedError"
              ? DENIED
              : UNAVAILABLE,
          phase: "failed",
          rescue: null,
        });
      }
    }
  }, [begin, forgetUrl, release]);

  const stop = useCallback(() => {
    const { current } = session;

    if (current?.recorder.state === "recording") {
      current.recorder.stop();
    }
  }, []);

  const reset = useCallback(() => {
    discard();
    release();
    forgetUrl();
    setSeconds(0);
    setState({ phase: "idle" });
  }, [discard, forgetUrl, release]);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
      discard();
      release();
      forgetUrl();
    };
  }, [discard, forgetUrl, release]);

  const holding =
    state.phase === "recording" ||
    state.phase === "preparing" ||
    state.phase === "ready" ||
    (state.phase === "failed" && state.rescue !== null);

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (holding) {
        event.preventDefault();
      }
    };

    window.addEventListener("beforeunload", guard);

    return () => {
      window.removeEventListener("beforeunload", guard);
    };
  }, [holding]);

  return { attachMeter, reset, seconds, start, state, stop };
};
