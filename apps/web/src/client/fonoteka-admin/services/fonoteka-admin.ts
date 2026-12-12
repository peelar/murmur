import { adminApi } from "@fonoteka/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class FonotekaAdmin extends Context.Service<
  FonotekaAdmin,
  HttpApiClient.ForApi<typeof adminApi.api>
>()("@fonoteka/web/fonoteka-admin") {
  static readonly layer = Layer.effect(
    FonotekaAdmin,
    HttpApiClient.make(adminApi.api)
  );
}
