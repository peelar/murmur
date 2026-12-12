import { invitationApi } from "@fonoteka/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class FonotekaInvitations extends Context.Service<
  FonotekaInvitations,
  HttpApiClient.ForApi<typeof invitationApi.api>
>()("@fonoteka/web/fonoteka-invitations") {
  static readonly layer = Layer.effect(
    FonotekaInvitations,
    HttpApiClient.make(invitationApi.api)
  );
}
