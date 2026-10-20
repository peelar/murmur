export const WAV_SAMPLE_RATE = 16_000;

export const MAX_WAV_BYTES = 32 * 1024 * 1024;

export const MAX_RECORDING_SECONDS =
  Math.floor((MAX_WAV_BYTES - 44) / (WAV_SAMPLE_RATE * 2)) - 1;

const writeText = (view: DataView, offset: number, value: string) => {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.codePointAt(index) ?? 0);
  }
};

export const encodeWav = (samples: Float32Array): ArrayBuffer => {
  const byteLength = samples.length * 2;

  if (byteLength === 0) {
    throw new Error("No audio was recorded. Try recording again.");
  }

  if (byteLength + 44 > MAX_WAV_BYTES) {
    throw new Error("This recording exceeds Murmur's 32 MiB upload limit.");
  }

  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);
  writeText(view, 0, "RIFF");
  view.setUint32(4, 36 + byteLength, true);
  writeText(view, 8, "WAVE");
  writeText(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, WAV_SAMPLE_RATE, true);
  view.setUint32(28, WAV_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(view, 36, "data");
  view.setUint32(40, byteLength, true);

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(
      44 + index * 2,
      Math.round(sample * (sample < 0 ? 32_768 : 32_767)),
      true
    );
  }

  return buffer;
};
