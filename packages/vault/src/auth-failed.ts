import { Data } from "effect";

export class AuthFailed extends Data.TaggedError("AuthFailed")<{
  readonly cause: unknown;
  readonly operation: string;
}> {
  override get message(): string {
    return `Better Auth could not ${this.operation}: ${String(this.cause)}`;
  }
}
