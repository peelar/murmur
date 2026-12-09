import { adminApi } from "@murmur/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class MurmurAdmin extends Context.Service<
  MurmurAdmin,
  HttpApiClient.ForApi<typeof adminApi.api>
>()("@murmur/web/murmur-admin") {
  static readonly layer = Layer.effect(
    MurmurAdmin,
    HttpApiClient.make(adminApi.api)
  );
}
