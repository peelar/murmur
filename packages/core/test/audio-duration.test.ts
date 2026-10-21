import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";

import { wavDurationMs } from "../src/audio-duration.js";

const WavScenario = Schema.Struct({
  channels: Schema.Int.check(Schema.isBetween({ maximum: 2, minimum: 1 })),
  extraChunk: Schema.Int.check(Schema.isBetween({ maximum: 9, minimum: 0 })),
  frames: Schema.Int.check(Schema.isBetween({ maximum: 4000, minimum: 0 })),
  sampleRate: Schema.Literals([8000, 16_000, 22_050, 44_100, 48_000]),
});

const writeText = (view: DataView, offset: number, text: string) => {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.codePointAt(index) ?? 0);
  }
};

const encode = ({
  channels,
  extraChunk,
  frames,
  sampleRate,
}: typeof WavScenario.Type) => {
  const blockAlign = channels * 2;
  const dataBytes = frames * blockAlign;
  const extra = extraChunk === 0 ? 0 : 8 + extraChunk + (extraChunk % 2);
  const buffer = new ArrayBuffer(44 + extra + dataBytes);
  const view = new DataView(buffer);
  writeText(view, 0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  writeText(view, 8, "WAVE");
  writeText(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);

  if (extra > 0) {
    writeText(view, 36, "LIST");
    view.setUint32(40, extraChunk, true);
  }

  writeText(view, 36 + extra, "data");
  view.setUint32(40 + extra, dataBytes, true);

  return new Uint8Array(buffer);
};

it.effect.prop(
  "measures PCM duration from the fmt and data chunks, past any other chunk",
  { scenario: Arbitrary.schema(WavScenario) },
  ({ scenario }) =>
    Effect.sync(() => {
      expect(wavDurationMs(encode(scenario))).toBe(
        Math.floor((scenario.frames * 1000) / scenario.sampleRate)
      );
    })
);

it.effect(
  "measures only the audio that arrived when the header overstates it",
  () =>
    Effect.sync(() => {
      const bytes = encode({
        channels: 1,
        extraChunk: 0,
        frames: 16_000,
        sampleRate: 16_000,
      });

      new DataView(bytes.buffer).setUint32(40, 0xff_ff_ff_ff, true);

      expect(wavDurationMs(bytes)).toBe(1000);
      expect(wavDurationMs(bytes.subarray(0, 44 + 8000))).toBe(250);
    })
);

it.effect("returns null for audio it cannot measure", () =>
  Effect.sync(() => {
    const valid = encode({
      channels: 1,
      extraChunk: 0,
      frames: 10,
      sampleRate: 16_000,
    });

    const noRate = new Uint8Array(valid);

    new DataView(noRate.buffer).setUint32(28, 0, true);

    expect(wavDurationMs(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(wavDurationMs(valid.subarray(0, 36))).toBeNull();
    expect(wavDurationMs(noRate)).toBeNull();
  })
);
