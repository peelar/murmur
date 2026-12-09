import { browserApi } from "@murmur/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class MurmurBrowser extends Context.Service<
  MurmurBrowser,
  HttpApiClient.ForApi<typeof browserApi.api>
>()("@murmur/web/murmur-browser") {
  static readonly layer = Layer.effect(
    MurmurBrowser,
    HttpApiClient.make(browserApi.api)
  );
}
