import { expect, it } from "@effect/vitest";
import { MAX_AUDIO_BYTES } from "@fonoteka/core";

import {
  encodeWav,
  MAX_WAV_BYTES,
  WAV_SAMPLE_RATE,
} from "../src/client/wav.js";

it("encodes clipped, signed little-endian PCM16 in a mono 16 kHz WAV", () => {
  const samples = new Float32Array([-2, -1, -0.5, 0, 0.5, 1, 2]);
  const buffer = encodeWav(samples);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();

  expect(decoder.decode(bytes.subarray(0, 4))).toBe("RIFF");
  expect(decoder.decode(bytes.subarray(8, 16))).toBe("WAVEfmt ");
  expect(decoder.decode(bytes.subarray(36, 40))).toBe("data");
  expect(view.getUint32(4, true)).toBe(buffer.byteLength - 8);
  expect(view.getUint32(16, true)).toBe(16);
  expect(view.getUint16(20, true)).toBe(1);
  expect(view.getUint16(22, true)).toBe(1);
  expect(view.getUint32(24, true)).toBe(16_000);
  expect(view.getUint32(28, true)).toBe(32_000);
  expect(view.getUint16(32, true)).toBe(2);
  expect(view.getUint16(34, true)).toBe(16);
  expect(view.getUint32(40, true)).toBe(14);
  expect(
    Array.from(samples, (_, index) => view.getInt16(44 + index * 2, true))
  ).toEqual([-32_768, -32_768, -16_384, 0, 16_384, 32_767, 32_767]);
  expect(WAV_SAMPLE_RATE).toBe(16_000);
});

it("rejects empty audio and WAV output above the server capture limit", () => {
  expect(MAX_WAV_BYTES).toBe(MAX_AUDIO_BYTES);
  expect(() => encodeWav(new Float32Array())).toThrow("No audio was recorded");
  const oversized = new Float32Array((MAX_AUDIO_BYTES - 44) / 2 + 1);
  expect(() => encodeWav(oversized)).toThrow("32 MiB");
});
