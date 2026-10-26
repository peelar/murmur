import { Schema } from "effect";

import { PersonIdSchema } from "./person.js";

export class CannotRemoveYourself extends Schema.TaggedError<CannotRemoveYourself>()(
  "CannotRemoveYourself",
  { personId: PersonIdSchema }
) {
  override get message(): string {
    return `Account ${this.personId} is yours, and you cannot remove it. Ask another admin, or use the CLI on the server.`;
  }
}
