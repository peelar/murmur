import { Effect } from "effect";

import { readMovieHeader } from "./movie-header.js";

export const recordingDate = (file: File, now: number) =>
  Effect.map(readMovieHeader(file), ({ createdAt }) =>
    createdAt !== undefined && createdAt > 0 && createdAt <= now
      ? { at: createdAt, fromFile: false }
      : { at: Math.min(file.lastModified, now), fromFile: true }
  );
