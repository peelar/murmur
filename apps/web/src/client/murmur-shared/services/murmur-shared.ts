import { sharedNoteApi } from "@murmur/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class MurmurShared extends Context.Service<
  MurmurShared,
  HttpApiClient.ForApi<typeof sharedNoteApi.api>
>()("@murmur/web/murmur-shared") {
  static readonly layer = Layer.effect(
    MurmurShared,
    HttpApiClient.make(sharedNoteApi.api)
  );
}
