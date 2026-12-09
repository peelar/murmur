import { invitationApi } from "@murmur/core/contracts";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

export class MurmurInvitations extends Context.Service<
  MurmurInvitations,
  HttpApiClient.ForApi<typeof invitationApi.api>
>()("@murmur/web/murmur-invitations") {
  static readonly layer = Layer.effect(
    MurmurInvitations,
    HttpApiClient.make(invitationApi.api)
  );
}
