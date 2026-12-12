import { acceptInvitationContract } from "@fonoteka/core/contracts";
import { Schema } from "effect";
import { Query } from "effect/ui";

export const SessionTag = Query.Tag("session");

const person = acceptInvitationContract.output.fields;

export const SessionSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.String,
  name: Schema.String,
  role: person.role,
});

export type Session = typeof SessionSchema.Type;
