import { Option, Redacted } from "effect";

export const testAuth = {
  baseUrl: Option.none<string>(),
  secret: Redacted.make("test-secret-that-is-long-enough-for-better-auth"),
};
