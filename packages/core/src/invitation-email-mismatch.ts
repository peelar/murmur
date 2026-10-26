import { Schema } from "effect";

export class InvitationEmailMismatch extends Schema.TaggedError<InvitationEmailMismatch>()(
  "InvitationEmailMismatch",
  { invited: Schema.String }
) {
  override get message(): string {
    return `This invitation is for ${this.invited}. Sign up with that address, or ask an admin for a new invitation.`;
  }
}
