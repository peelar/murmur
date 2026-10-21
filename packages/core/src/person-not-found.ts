import { Schema } from "effect";

import { PersonIdSchema } from "./person.js";

export class PersonNotFound extends Schema.TaggedError<PersonNotFound>()(
  "PersonNotFound",
  { personId: PersonIdSchema }
) {
  override get message(): string {
    return `No account ${this.personId} exists in this workspace. List people to find a valid id.`;
  }
}
