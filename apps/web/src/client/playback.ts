import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { decodePeaks } from "./audio.js";
import { useAudio } from "./queries.js";

export const PEAK_RESOLUTION = 240;

export const usePlayback = (noteId: string) => {
  const audio = useAudio(noteId);
  const element = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [measured, setMeasured] = useState<number | null>(null);

  const [decoded, setDecoded] = useState<{
    readonly durationMs: number;
    readonly peaks: readonly number[];
  } | null>(null);

  const [speed, setSpeed] = useState(1);
  const blob = audio.data;

  const url = useMemo(
    () => (blob === undefined ? null : URL.createObjectURL(blob)),
    [blob]
  );

  useEffect(
    () => () => {
      if (url !== null) {
        URL.revokeObjectURL(url);
      }
    },
    [url]
  );

  useEffect(() => {
    let current = true;

    // @effect-diagnostics-next-line asyncFunction:off -- Waveform peaks come from native Web Audio decoding.
    const decode = async (source: Blob) => {
      try {
        const result = await decodePeaks(source, PEAK_RESOLUTION);

        if (current) {
          setDecoded(result);
        }
      } catch {
        if (current) {
          setDecoded(null);
        }
      }
    };

    if (blob !== undefined) {
      void decode(blob);
    }

    return () => {
      current = false;
    };
  }, [blob]);

  useEffect(() => {
    const node = element.current;
    let frame = 0;

    const tick = () => {
      if (node !== null) {
        setPosition(node.currentTime * 1000);
        frame = requestAnimationFrame(tick);
      }
    };

    if (playing) {
      frame = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [playing]);

  const attach = useCallback((node: HTMLAudioElement | null) => {
    element.current = node;
  }, []);

  const changeSpeed = useCallback((next: number) => {
    setSpeed(next);

    if (element.current !== null) {
      element.current.playbackRate = next;
    }
  }, []);

  const toggle = useCallback(() => {
    const node = element.current;

    if (node === null || url === null) {
      return;
    }

    if (node.paused) {
      node.playbackRate = speed;

      // @effect-diagnostics-next-line asyncFunction:off -- Media playback start is a native browser promise.
      const play = async () => {
        try {
          await node.play();
        } catch {
          setPlaying(false);
        }
      };

      void play();
    } else {
      node.pause();
    }
  }, [speed, url]);

  const seek = useCallback((ms: number) => {
    const node = element.current;

    if (node !== null) {
      node.currentTime = ms / 1000;
      setPosition(ms);
    }
  }, []);

  const bind = {
    onEnded: () => {
      setPlaying(false);
    },
    onLoadedMetadata: (event: { readonly currentTarget: HTMLAudioElement }) => {
      const seconds = event.currentTarget.duration;

      if (Number.isFinite(seconds)) {
        setMeasured(Math.round(seconds * 1000));
      }
    },
    onPause: () => {
      setPlaying(false);
    },
    onPlay: () => {
      setPlaying(true);
    },
    onTimeUpdate: (event: { readonly currentTarget: HTMLAudioElement }) => {
      setPosition(event.currentTarget.currentTime * 1000);
    },
  };

  return {
    attach,
    bind,
    duration: measured ?? decoded?.durationMs ?? null,
    error: audio.error,
    loading: audio.isPending,
    peaks: decoded?.peaks ?? [],
    playing,
    position,
    retry: audio.refetch,
    seek,
    setSpeed: changeSpeed,
    speed,
    toggle,
    url,
  };
};
