import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { readMovieHeader } from "../src/app/import/movie-header.js";
import { recordingDate } from "../src/app/import/recording-date.js";

const SECONDS_BEFORE_1970 =
  (Date.UTC(1970, 0, 1) - Date.UTC(1904, 0, 1)) / 1000;

const JUNE_2019 = Date.UTC(2019, 5, 1, 10);

const JANUARY_2045 = Date.UTC(2045, 0, 1, 8, 30);

const MODIFIED = Date.UTC(2024, 2, 9, 7);

const NOW = Date.UTC(2050, 0, 1);

const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);

  return bytes;
};

const uint64 = (value: number) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value));

  return bytes;
};

const join = (parts: readonly Uint8Array[]) => {
  const joined = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );

  let offset = 0;

  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }

  return joined;
};

const box = (type: string, ...content: readonly Uint8Array[]) => {
  const body = join(content);

  return join([uint32(8 + body.length), new TextEncoder().encode(type), body]);
};

const largeBox = (type: string, body: Uint8Array) =>
  join([
    uint32(1),
    new TextEncoder().encode(type),
    uint64(16 + body.length),
    body,
  ]);

const macSeconds = (ms: number) => ms / 1000 + SECONDS_BEFORE_1970;

const version0 = (created: number, duration = 11_000) =>
  box(
    "mvhd",
    new Uint8Array([0, 0, 0, 0]),
    uint32(created),
    uint32(created),
    uint32(1000),
    uint32(duration),
    new Uint8Array(80)
  );

const version1 = (created: number) =>
  box(
    "mvhd",
    new Uint8Array([1, 0, 0, 0]),
    uint64(created),
    uint64(created),
    uint32(1000),
    uint64(11_000),
    new Uint8Array(80)
  );

const ftyp = box("ftyp", new TextEncoder().encode("M4A "), uint32(512));

const audio = new Uint8Array(4096).fill(7);

const memo = (...boxes: readonly Uint8Array[]) =>
  new File([join(boxes)], "memo.m4a", {
    lastModified: MODIFIED,
    type: "audio/mp4",
  });

describe("the date Fonoteka gives an imported recording", () => {
  it.effect("is the creation time in a version 0 movie header", () =>
    Effect.gen(function* reads() {
      const file = memo(
        ftyp,
        box("moov", version0(macSeconds(JUNE_2019)), box("trak")),
        box("mdat", audio)
      );

      assert.deepStrictEqual(yield* recordingDate(file, NOW), {
        at: JUNE_2019,
        fromFile: false,
      });
    })
  );

  it.effect(
    "is the 64-bit creation time in a version 1 header that sits after the audio",
    () =>
      Effect.gen(function* reads() {
        assert.isAbove(macSeconds(JANUARY_2045), 2 ** 32);

        const trailing = memo(
          ftyp,
          box("free"),
          box("mdat", audio),
          box("moov", version1(macSeconds(JANUARY_2045)))
        );

        const afterLargeAudio = memo(
          ftyp,
          largeBox("mdat", audio),
          box("moov", box("udta", audio), version1(macSeconds(JANUARY_2045)))
        );

        for (const file of [trailing, afterLargeAudio]) {
          assert.deepStrictEqual(yield* recordingDate(file, NOW), {
            at: JANUARY_2045,
            fromFile: false,
          });
        }
      })
  );

  it.effect(
    "falls back to the file's date when the header has none or lies",
    () =>
      Effect.gen(function* fallsBack() {
        const unset = memo(ftyp, box("moov", version0(0)), box("mdat", audio));

        const tomorrow = memo(
          ftyp,
          box("mdat", audio),
          box("moov", version1(macSeconds(NOW + 86_400_000)))
        );

        const headerless = memo(ftyp, box("moov", box("trak")));

        const wav = new File(
          [new TextEncoder().encode("RIFF$\u0000\u0000\u0000WAVEfmt "), audio],
          "kennedy.wav",
          { lastModified: MODIFIED }
        );

        const empty = new File([], "empty.m4a", { lastModified: MODIFIED });

        for (const file of [unset, tomorrow, headerless, wav, empty]) {
          assert.deepStrictEqual(yield* recordingDate(file, NOW), {
            at: MODIFIED,
            fromFile: true,
          });
        }
      })
  );

  it.effect.prop(
    "always gives a past moment the server accepts, whatever the bytes",
    { bytes: Schema.Uint8Array, modified: Schema.Int },
    ({ bytes, modified }) =>
      Effect.gen(function* survives() {
        const lastModified = Math.abs(modified) % NOW;

        const file = new File([ftyp, new Uint8Array(bytes)], "anything.m4a", {
          lastModified,
        });

        const { at } = yield* recordingDate(file, NOW);

        assert.isTrue(Number.isInteger(at));
        assert.isAtLeast(at, 0);
        assert.isAtMost(at, NOW);
      })
  );
});

describe("the length Fonoteka reads before decoding a recording", () => {
  it.effect("is the movie header's duration over its timescale", () =>
    Effect.gen(function* reads() {
      const hour = memo(
        ftyp,
        box("mdat", audio),
        box("moov", version0(macSeconds(JUNE_2019), 3_641_000))
      );

      assert.strictEqual((yield* readMovieHeader(hour)).seconds, 3641);

      assert.isUndefined(
        (yield* readMovieHeader(
          memo(ftyp, box("moov", version0(macSeconds(JUNE_2019), 0)))
        )).seconds
      );
    })
  );
});
