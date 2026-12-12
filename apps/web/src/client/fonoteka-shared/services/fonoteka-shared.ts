import { sharedNoteApi } from "@fonoteka/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class FonotekaShared extends Context.Service<
  FonotekaShared,
  HttpApiClient.ForApi<typeof sharedNoteApi.api>
>()("@fonoteka/web/fonoteka-shared") {
  static readonly layer = Layer.effect(
    FonotekaShared,
    HttpApiClient.make(sharedNoteApi.api)
  );
}
