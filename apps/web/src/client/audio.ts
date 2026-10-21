import { computePeaks } from "./peaks.js";
import { encodeWav, MAX_WAV_BYTES, WAV_SAMPLE_RATE } from "./wav.js";

// @effect-diagnostics-next-line asyncFunction:off -- Web Audio decoding is a native browser promise.
export const decodePeaks = async (audio: Blob, bars: number) => {
  const context = new OfflineAudioContext(1, 1, WAV_SAMPLE_RATE);
  const decoded = await context.decodeAudioData(await audio.arrayBuffer());

  return {
    durationMs: Math.round(decoded.duration * 1000),
    peaks: computePeaks(decoded.getChannelData(0), bars),
  };
};

// @effect-diagnostics-next-line asyncFunction:off -- Web Audio decoding and offline resampling are native browser promises.
export const toWav = async (encoded: Blob) => {
  const context = new AudioContext();

  try {
    const decoded = await context.decodeAudioData(await encoded.arrayBuffer());
    const length = Math.ceil(decoded.duration * WAV_SAMPLE_RATE);

    if (length === 0) {
      throw new Error("No sound reached the microphone. Try again.");
    }

    if (length * 2 + 44 > MAX_WAV_BYTES) {
      throw new Error(
        "This recording is longer than Murmur can keep in one note."
      );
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
