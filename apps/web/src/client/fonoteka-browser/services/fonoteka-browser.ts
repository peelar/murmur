import { browserApi } from "@fonoteka/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class FonotekaBrowser extends Context.Service<
  FonotekaBrowser,
  HttpApiClient.ForApi<typeof browserApi.api>
>()("@fonoteka/web/fonoteka-browser") {
  static readonly layer = Layer.effect(
    FonotekaBrowser,
    HttpApiClient.make(browserApi.api)
  );
}
