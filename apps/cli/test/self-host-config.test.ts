import { expect, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer, Option, Redacted } from "effect";

import { SelfHostConfig } from "../src/self-host.js";

const configFor = (values: Record<string, string>) =>
  SelfHostConfig.layer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(values)))
  );

it.effect("keeps Jev disabled without its endpoint", () =>
  Effect.gen(function* disabled() {
    expect(Option.isNone((yield* SelfHostConfig).jev)).toBe(true);
  }).pipe(Effect.provide(configFor({})))
);

it.effect("reads the Jev taxonomy, credentials, and defaults", () =>
  Effect.gen(function* configured() {
    const config = yield* SelfHostConfig;
    const jev = Option.getOrThrow(config.jev);
    expect(jev.model).toBe("jev-latest");
    expect(jev.threshold).toBe(0.5);
    expect(jev.tags).toEqual([{ description: "My parents", name: "Family" }]);
    expect(
      jev.apiKey === undefined ? undefined : Redacted.value(jev.apiKey)
    ).toBe("secret");
  }).pipe(
    Effect.provide(
      configFor({
        MURMUR_JEV_API_KEY: "secret",
        MURMUR_JEV_TAGS: '[{"name":"Family","description":"My parents"}]',
        MURMUR_JEV_URL: "https://api.typesafe.ai/v1",
      })
    )
  )
);

for (const invalid of [
  {},
  { MURMUR_JEV_TAGS: "not json" },
  { MURMUR_JEV_TAGS: "[]" },
  { MURMUR_JEV_TAGS: '[{"name":"!!!","description":"Parents"}]' },
  {
    MURMUR_JEV_TAGS:
      '[{"name":"Family","description":"Parents"},{"name":"family!","description":"Relatives"}]',
  },
  { MURMUR_JEV_TAGS: '[{"name":"Family","description":"   "}]' },
  {
    MURMUR_JEV_TAGS: '[{"name":"Family","description":"Parents"}]',
    MURMUR_JEV_THRESHOLD: "1.1",
  },
]) {
  it.effect(
    `rejects invalid Jev configuration ${JSON.stringify(invalid)}`,
    () =>
      Effect.gen(function* invalidConfig() {
        const error = yield* Layer.build(
          configFor({
            ...invalid,
            MURMUR_JEV_URL: "https://api.typesafe.ai/v1",
          })
        ).pipe(Effect.flip);

        expect(error._tag).toBe("ConfigError");
      })
  );
}

it.effect("leaves the classifier tags unset by default", () =>
  Effect.gen(function* unset() {
    expect(Option.isNone((yield* SelfHostConfig).classifierTags)).toBe(true);
  }).pipe(Effect.provide(configFor({})))
);

it.effect("reads the classifier tags as name and description pairs", () =>
  Effect.gen(function* configured() {
    const config = yield* SelfHostConfig;

    expect(Option.getOrThrow(config.classifierTags)).toEqual([
      { description: "My parents", name: "Family" },
      { description: "Time outside", name: "Walks" },
    ]);
  }).pipe(
    Effect.provide(
      configFor({
        MURMUR_CLASSIFIER_TAGS:
          '[{"name":"Family","description":"My parents"},{"name":"Walks","description":"Time outside"}]',
      })
    )
  )
);

for (const invalid of [
  "not json",
  "[]",
  '[{"name":"!!!","description":"Parents"}]',
  '[{"name":"Family","description":"Parents"},{"name":"family!","description":"Relatives"}]',
  '[{"name":"Family","description":"   "}]',
]) {
  it.effect(`rejects invalid classifier tags ${invalid}`, () =>
    Effect.gen(function* invalidTags() {
      const error = yield* Layer.build(
        configFor({ MURMUR_CLASSIFIER_TAGS: invalid })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("ConfigError");
    })
  );
}

it.effect(
  "leaves the transcription languages empty, so the provider detects",
  () =>
    Effect.gen(function* unset() {
      expect((yield* SelfHostConfig).transcriberLanguages).toEqual([]);
    }).pipe(Effect.provide(configFor({})))
);

it.effect("reads the languages you speak, in order", () =>
  Effect.gen(function* configured() {
    expect((yield* SelfHostConfig).transcriberLanguages).toEqual(["en", "pl"]);
  }).pipe(Effect.provide(configFor({ MURMUR_TRANSCRIBER_LANGUAGES: "en, pl" })))
);

for (const invalid of ["EN", "english", "en,,pl", "e n"]) {
  it.effect(
    `rejects the transcription languages ${JSON.stringify(invalid)}`,
    () =>
      Effect.gen(function* invalidLanguages() {
        const error = yield* Layer.build(
          configFor({ MURMUR_TRANSCRIBER_LANGUAGES: invalid })
        ).pipe(Effect.flip);

        expect(error._tag).toBe("ConfigError");
      })
  );
}
