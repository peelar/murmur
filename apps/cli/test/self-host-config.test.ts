import { expect, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer, Option, Redacted } from "effect";

import { SelfHostConfig } from "../src/self-host.js";

const configFor = (values: Record<string, string>) =>
  SelfHostConfig.layer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(values)))
  );

it.effect("keeps providers disabled without their endpoints", () =>
  Effect.gen(function* disabled() {
    const config = yield* SelfHostConfig;

    expect(Option.isNone(config.jev)).toBe(true);
    expect(Option.isNone(config.classifier)).toBe(true);
  }).pipe(Effect.provide(configFor({})))
);

it.effect("reads separate Jev decision and DeepSeek text defaults", () =>
  Effect.gen(function* configured() {
    const config = yield* SelfHostConfig;
    const jev = Option.getOrThrow(config.jev);
    expect(jev.model).toBe("typesafe/jev-1.14");
    expect(jev.threshold).toBe(0.5);
    expect(Option.getOrThrow(config.classifier).model).toBe(
      "deepseek/deepseek-v4.1-flash"
    );
    expect(
      jev.apiKey === undefined ? undefined : Redacted.value(jev.apiKey)
    ).toBe("secret");
  }).pipe(
    Effect.provide(
      configFor({
        MURMUR_CLASSIFIER_URL: "https://openrouter.ai/api/v1",
        MURMUR_JEV_API_KEY: "secret",
        MURMUR_JEV_URL: "https://openrouter.ai/api/v1",
      })
    )
  )
);

for (const threshold of ["1.1", "-0.1", "high"]) {
  it.effect(`rejects the Jev threshold ${threshold}`, () =>
    Effect.gen(function* invalidThreshold() {
      const error = yield* Layer.build(
        configFor({
          MURMUR_JEV_THRESHOLD: threshold,
          MURMUR_JEV_URL: "https://api.typesafe.ai/v1",
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("ConfigError");
    })
  );
}

it.effect("no longer reads tags from the environment", () =>
  Effect.gen(function* ignoresTagSettings() {
    const config = yield* SelfHostConfig;

    expect(Object.keys(config)).not.toContain("classifierTags");
    expect(Object.keys(Option.getOrThrow(config.jev))).not.toContain("tags");
  }).pipe(
    Effect.provide(
      configFor({
        MURMUR_CLASSIFIER_TAGS: '[{"name":"Family","description":"x"}]',
        MURMUR_JEV_TAGS: '[{"name":"Family","description":"x"}]',
        MURMUR_JEV_URL: "https://api.typesafe.ai/v1",
      })
    )
  )
);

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
