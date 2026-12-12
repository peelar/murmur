import { Effect, Option } from "effect";

const SECONDS_FROM_1904_TO_1970 = 2_082_844_800;

const BOXES_READ_AT_MOST = 64;

const UNKNOWN_DURATION_32 = 0xff_ff_ff_ff;

export interface MovieHeader {
  readonly createdAt: number | undefined;
  readonly seconds: number | undefined;
}

const UNREADABLE: MovieHeader = { createdAt: undefined, seconds: undefined };

interface Span {
  readonly end: number;
  readonly start: number;
}

const read = (file: Blob, start: number, end: number) =>
  Effect.tryPromise(
    // @effect-diagnostics-next-line asyncFunction:off -- Reading a Blob slice is a native browser promise.
    async () => new DataView(await file.slice(start, end).arrayBuffer())
  );

const uint64 = (view: DataView, offset: number) =>
  view.getUint32(offset) * 2 ** 32 + view.getUint32(offset + 4);

const typeOf = (view: DataView) =>
  String.fromCodePoint(
    view.getUint8(4),
    view.getUint8(5),
    view.getUint8(6),
    view.getUint8(7)
  );

const sizeOf = (view: DataView, remaining: number) => {
  const declared = view.getUint32(0);

  if (declared === 0) {
    return remaining;
  }

  return declared === 1 ? uint64(view, 8) : declared;
};

const findBox = Effect.fnUntraced(function* findBox(
  file: Blob,
  within: Span,
  type: string
) {
  let offset = within.start;

  for (
    let seen = 0;
    seen < BOXES_READ_AT_MOST && offset + 8 <= within.end;
    seen += 1
  ) {
    const view = yield* read(file, offset, Math.min(offset + 16, within.end));
    const header = view.getUint32(0) === 1 ? 16 : 8;

    if (view.byteLength < header) {
      break;
    }

    const size = sizeOf(view, within.end - offset);

    if (size < header) {
      break;
    }

    if (typeOf(view) === type) {
      return Option.some<Span>({
        end: Math.min(offset + size, within.end),
        start: offset + header,
      });
    }

    offset += size;
  }

  return Option.none<Span>();
});

const secondsOf = (duration: number, timescale: number, unknown: boolean) =>
  unknown || timescale === 0 || duration === 0
    ? undefined
    : duration / timescale;

const parse = (view: DataView): MovieHeader => {
  const version = view.byteLength === 0 ? undefined : view.getUint8(0);

  if (version === 0 && view.byteLength >= 20) {
    const duration = view.getUint32(16);

    return {
      createdAt: (view.getUint32(4) - SECONDS_FROM_1904_TO_1970) * 1000,
      seconds: secondsOf(
        duration,
        view.getUint32(12),
        duration === UNKNOWN_DURATION_32
      ),
    };
  }

  if (version === 1 && view.byteLength >= 32) {
    return {
      createdAt: (uint64(view, 4) - SECONDS_FROM_1904_TO_1970) * 1000,
      seconds: secondsOf(
        uint64(view, 24),
        view.getUint32(20),
        view.getUint32(24) === UNKNOWN_DURATION_32 &&
          view.getUint32(28) === UNKNOWN_DURATION_32
      ),
    };
  }

  return UNREADABLE;
};

export const readMovieHeader = (file: Blob) =>
  Effect.gen(function* readHeader() {
    const moov = yield* findBox(file, { end: file.size, start: 0 }, "moov");

    if (Option.isNone(moov)) {
      return UNREADABLE;
    }

    const mvhd = yield* findBox(file, moov.value, "mvhd");

    if (Option.isNone(mvhd)) {
      return UNREADABLE;
    }

    const { end, start } = mvhd.value;

    return parse(yield* read(file, start, Math.min(start + 32, end)));
  }).pipe(Effect.catchTag("UnknownError", () => Effect.succeed(UNREADABLE)));
