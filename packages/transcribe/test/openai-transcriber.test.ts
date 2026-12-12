import { expect, it } from "@effect/vitest";
import { Transcriber } from "@fonoteka/core";
import { Effect, Layer, Predicate, Redacted, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import { openAiTranscriberLayer } from "../src/index.js";

const seen = new Map<string, string>();

const respondingWith = (status: number, body: string) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      seen.set("authorization", request.headers.authorization ?? "");
      seen.set("url", request.url);

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            headers: { "content-type": "application/json" },
            status,
          })
        )
      );
    })
  );

const transcriberFor = (status: number, body: string) =>
  openAiTranscriberLayer({
    apiKey: Redacted.make("sk-test"),
    baseUrl: "https://stt.test/v1/",
    model: "whisper-test",
  }).pipe(Layer.provide(respondingWith(status, body)));

const audio = Uint8Array.from([1, 2, 3]);

it.effect("returns the trimmed transcript with its model and language", () =>
  Effect.gen(function* transcribes() {
    const transcriber = yield* Transcriber;
    const result = yield* transcriber.transcribe(audio, "audio/wav", []);

    expect(result).toEqual({
      language: "en",
      model: "whisper-test",
      text: "buy oat milk",
    });
    expect(seen.get("url")).toBe("https://stt.test/v1/audio/transcriptions");
    expect(seen.get("authorization")).toBe("Bearer sk-test");
  }).pipe(
    Effect.provide(
      transcriberFor(
        200,
        JSON.stringify({ language: "en", text: " buy oat milk \n" })
      )
    )
  )
);

it.effect(
  "names the failure when the provider answers with an error status",
  () =>
    Effect.gen(function* refusesBadStatus() {
      const transcriber = yield* Transcriber;

      const failure = yield* transcriber
        .transcribe(audio, "audio/wav", [])
        .pipe(Effect.flip);

      expect(failure._tag).toBe("TranscriptionFailed");
    }).pipe(Effect.provide(transcriberFor(429, '{"error":"rate limited"}')))
);

it.effect("names the failure when the body is not a transcript", () =>
  Effect.gen(function* refusesBadBody() {
    const transcriber = yield* Transcriber;

    const failure = yield* transcriber
      .transcribe(audio, "audio/wav", [])
      .pipe(Effect.flip);

    expect(failure._tag).toBe("TranscriptionFailed");
  }).pipe(Effect.provide(transcriberFor(200, '{"unexpected":true}')))
);

const asked = (request: HttpClientRequest.HttpClientRequest) => {
  const fields = Predicate.isTagged(request.body, "FormData")
    ? request.body.formData
    : new FormData();

  const language = fields.get("language");
  const format = fields.get("response_format");

  return {
    format: Predicate.isString(format) ? format : null,
    language: Predicate.isString(language) ? language : null,
  };
};

const languageAware = (
  reply: (language: string | null, format: string | null) => Response
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        const { format, language } = asked(request);
        seen.set("asked", `${seen.get("asked") ?? ""}${language ?? "null"},`);
        seen.set("format", format ?? "null");

        return HttpClientResponse.fromWeb(request, reply(language, format));
      })
    )
  );

const transcriberAmong = (
  languages: readonly string[],
  reply: (language: string | null, format: string | null) => Response
) =>
  openAiTranscriberLayer({
    apiKey: undefined,
    baseUrl: "https://stt.test/v1/",
    languages,
    model: "whisper-test",
  }).pipe(Layer.provide(languageAware(reply)));

const fitted = (
  scores: Readonly<Record<string, number>>,
  language: string | null
) =>
  Response.json({
    segments: [{ avg_logprob: scores[language ?? ""] ?? -9, end: 1, start: 0 }],
    text: `said in ${language}`,
  });

it.effect(
  "leaves language detection to the provider when none is configured",
  () =>
    Effect.gen(function* detects() {
      seen.delete("asked");
      const transcriber = yield* Transcriber;
      const result = yield* transcriber.transcribe(audio, "audio/wav", []);

      expect(seen.get("asked")).toBe("null,");
      expect(seen.get("format")).toBe("json");
      expect(result.language).toBe("pl");
    }).pipe(
      Effect.provide(
        transcriberAmong([], () =>
          Response.json({ language: "pl", text: "tak" })
        )
      )
    )
);

it.effect("passes a single configured language as a hint, in one request", () =>
  Effect.gen(function* hints() {
    seen.delete("asked");
    const transcriber = yield* Transcriber;
    const result = yield* transcriber.transcribe(audio, "audio/wav", []);

    expect(seen.get("asked")).toBe("en,");
    expect(seen.get("format")).toBe("json");
    expect(result).toEqual({
      language: "en",
      model: "whisper-test",
      text: "hello",
    });
  }).pipe(
    Effect.provide(
      transcriberAmong(["en"], () => Response.json({ text: " hello " }))
    )
  )
);

const Scores = Schema.Struct({
  de: Schema.Finite.check(Schema.isBetween({ maximum: 0, minimum: -2 })),
  en: Schema.Finite.check(Schema.isBetween({ maximum: 0, minimum: -2 })),
  pl: Schema.Finite.check(Schema.isBetween({ maximum: 0, minimum: -2 })),
});

it.effect.prop(
  "keeps the language that fits the audio best, trying each once in order",
  { scores: Arbitrary.schema(Scores) },
  ({ scores }) =>
    Effect.gen(function* choosesBest() {
      seen.delete("asked");
      const transcriber = yield* Transcriber;
      const result = yield* transcriber.transcribe(audio, "audio/wav", []);
      const order = ["en", "pl", "de"] as const;
      const top = Math.max(...order.map((language) => scores[language]));
      const expected = order.find((language) => scores[language] === top);

      expect(seen.get("asked")).toBe("en,pl,de,");
      expect(seen.get("format")).toBe("verbose_json");
      expect(result.language).toBe(expected);
      expect(result.text).toBe(`said in ${expected}`);
    }).pipe(
      Effect.provide(
        transcriberAmong(["en", "pl", "de"], (language) =>
          fitted(scores, language)
        )
      )
    )
);

it.effect("weighs each segment by how long it lasts", () =>
  Effect.gen(function* weighs() {
    const transcriber = yield* Transcriber;
    const result = yield* transcriber.transcribe(audio, "audio/wav", []);

    expect(result.language).toBe("en");
  }).pipe(
    Effect.provide(
      transcriberAmong(["pl", "en"], (language) =>
        Response.json({
          segments:
            language === "en"
              ? [
                  { avg_logprob: -1, end: 1, start: 0 },
                  { avg_logprob: -0.1, end: 10, start: 1 },
                ]
              : [
                  { avg_logprob: -0.1, end: 1, start: 0 },
                  { avg_logprob: -0.9, end: 10, start: 1 },
                ],
          text: "x",
        })
      )
    )
  )
);

it.effect(
  "falls back to the first language when there is no speech to score",
  () =>
    Effect.gen(function* silence() {
      const transcriber = yield* Transcriber;
      const result = yield* transcriber.transcribe(audio, "audio/wav", []);

      expect(result).toEqual({
        language: "en",
        model: "whisper-test",
        text: "",
      });
    }).pipe(
      Effect.provide(
        transcriberAmong(["en", "pl"], () =>
          Response.json({ segments: [], text: "" })
        )
      )
    )
);

it.effect("says how to fix it when the provider reports no confidence", () =>
  Effect.gen(function* needsConfidence() {
    const transcriber = yield* Transcriber;

    const failure = yield* transcriber
      .transcribe(audio, "audio/wav", [])
      .pipe(Effect.flip);

    expect(failure._tag).toBe("TranscriptionFailed");
    expect(failure.reason).toContain("FONOTEKA_TRANSCRIBER_LANGUAGES");
  }).pipe(
    Effect.provide(
      transcriberAmong(["en", "pl"], () =>
        Response.json({
          segments: [{ end: 2, start: 0 }],
          text: "hello",
        })
      )
    )
  )
);

it.effect("fails the note when any candidate language cannot be tried", () =>
  Effect.gen(function* failsWhole() {
    const transcriber = yield* Transcriber;

    const failure = yield* transcriber
      .transcribe(audio, "audio/wav", [])
      .pipe(Effect.flip);

    expect(failure._tag).toBe("TranscriptionFailed");
  }).pipe(
    Effect.provide(
      transcriberAmong(["en", "pl"], (language) =>
        language === "pl"
          ? new Response("{}", { status: 503 })
          : fitted({ en: -0.2 }, language)
      )
    )
  )
);

for (const invalid of [["EN"], ["english"], ["en", "en"], [""], ["e n"]]) {
  it.effect(`refuses the language list ${JSON.stringify(invalid)}`, () =>
    Effect.gen(function* refusesList() {
      const error = yield* Layer.build(
        transcriberAmong(invalid, () => Response.json({ text: "" }))
      ).pipe(Effect.flip);

      expect(error._tag).toBe("SchemaError");
    })
  );
}

for (const vadFilter of [undefined, true, false]) {
  it.effect(
    `uses the configured speech filter ${String(vadFilter)} without changing audio`,
    () =>
      Effect.gen(function* filtersSpeech() {
        const transcriber = yield* Transcriber;
        const result = yield* transcriber.transcribe(audio, "audio/wav", []);
        expect(result.text).toBe(
          vadFilter === false ? "recognized speech" : ""
        );
      }).pipe(
        Effect.provide(
          openAiTranscriberLayer({
            apiKey: undefined,
            baseUrl: "https://stt.test/v1",
            model: "whisper-test",
            vadFilter,
          }).pipe(
            Layer.provide(
              Layer.succeed(
                HttpClient.HttpClient,
                HttpClient.make((request) =>
                  Effect.sync(() => {
                    expect(Predicate.isTagged(request.body, "FormData")).toBe(
                      true
                    );

                    if (!Predicate.isTagged(request.body, "FormData")) {
                      return HttpClientResponse.fromWeb(
                        request,
                        new Response(null, { status: 400 })
                      );
                    }

                    const fields = request.body.formData;
                    expect(fields.get("vad_filter")).toBe(
                      vadFilter === undefined ? null : String(vadFilter)
                    );
                    const file = fields.get("file");
                    expect(
                      file instanceof File && file.size === audio.length
                    ).toBe(true);

                    return HttpClientResponse.fromWeb(
                      request,
                      Response.json({
                        text:
                          fields.get("vad_filter") === "false"
                            ? "recognized speech"
                            : "",
                      })
                    );
                  })
                )
              )
            )
          )
        )
      )
  );
}

const keytermsSent = (
  languages: readonly string[],
  reply: () => Response,
  sent: string[][],
  dictionaryField: "keyterms" | "prompt" = "keyterms"
) =>
  openAiTranscriberLayer({
    apiKey: undefined,
    baseUrl: "https://stt.test/v1/",
    dictionaryField,
    languages,
    model: "voxtral-test",
  }).pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.sync(() => {
            const fields = Predicate.isTagged(request.body, "FormData")
              ? request.body.formData
              : new FormData();

            const prompt = fields.get("prompt");

            sent.push([
              ...fields
                .getAll("keyterms[]")
                .filter((value) => Predicate.isString(value)),
              ...(Predicate.isString(prompt) ? [`prompt: ${prompt}`] : []),
            ]);

            return HttpClientResponse.fromWeb(request, reply());
          })
        )
      )
    )
  );

for (const languages of [[], ["pl"], ["en", "pl"]]) {
  it.effect(
    `sends the dictionary as keyterms on every request (languages ${JSON.stringify(languages)})`,
    () => {
      const sent: string[][] = [];

      return Effect.gen(function* sendsKeyterms() {
        const transcriber = yield* Transcriber;

        yield* transcriber.transcribe(audio, "audio/wav", ["Ignaś", "Gabi"]);

        expect(sent.length).toBe(Math.max(languages.length, 1));
        expect(sent.every((terms) => terms.join(",") === "Ignaś,Gabi")).toBe(
          true
        );
      }).pipe(
        Effect.provide(
          keytermsSent(
            languages,
            () => fitted({ en: -0.5, pl: -0.1 }, "pl"),
            sent
          )
        )
      );
    }
  );
}

for (const languages of [[], ["en", "pl"]]) {
  it.effect(
    `sends the dictionary as a Whisper prompt instead when asked (languages ${JSON.stringify(languages)})`,
    () => {
      const sent: string[][] = [];

      return Effect.gen(function* sendsPrompt() {
        const transcriber = yield* Transcriber;

        yield* transcriber.transcribe(audio, "audio/wav", ["Ignaś", "Gabi"]);

        expect(sent).toEqual(
          Array.from({ length: Math.max(languages.length, 1) }, () => [
            "prompt: Ignaś, Gabi.",
          ])
        );
      }).pipe(
        Effect.provide(
          keytermsSent(
            languages,
            () => fitted({ en: -0.5, pl: -0.1 }, "pl"),
            sent,
            "prompt"
          )
        )
      );
    }
  );
}

it.effect("sends no prompt when the dictionary is empty", () => {
  const sent: string[][] = [];

  return Effect.gen(function* sendsNoPrompt() {
    const transcriber = yield* Transcriber;

    yield* transcriber.transcribe(audio, "audio/wav", []);

    expect(sent).toEqual([[]]);
  }).pipe(
    Effect.provide(
      keytermsSent([], () => Response.json({ text: "hello" }), sent, "prompt")
    )
  );
});

it.effect("transcribes without the prompt when the provider refuses it", () => {
  const sent: string[][] = [];

  return Effect.gen(function* promptFallsBack() {
    const transcriber = yield* Transcriber;

    const result = yield* transcriber.transcribe(audio, "audio/wav", ["Ignaś"]);

    expect(result.text).toBe("Ignasz said hello");
    expect(sent).toEqual([["prompt: Ignaś."], []]);
  }).pipe(
    Effect.provide(
      keytermsSent(
        [],
        () =>
          sent.length === 1
            ? new Response('{"error":{"message":"prompt is not supported"}}', {
                status: 400,
              })
            : Response.json({ text: "Ignasz said hello" }),
        sent,
        "prompt"
      )
    )
  );
});

it.effect("sends no keyterms when the dictionary is empty", () => {
  const sent: string[][] = [];

  return Effect.gen(function* sendsNone() {
    const transcriber = yield* Transcriber;

    yield* transcriber.transcribe(audio, "audio/wav", []);

    expect(sent).toEqual([[]]);
  }).pipe(
    Effect.provide(
      keytermsSent([], () => Response.json({ text: "hello" }), sent)
    )
  );
});

it.effect(
  "transcribes without the dictionary when the model refuses keyterms",
  () => {
    const sent: string[][] = [];

    return Effect.gen(function* fallsBack() {
      const transcriber = yield* Transcriber;

      const result = yield* transcriber.transcribe(audio, "audio/wav", [
        "Ignaś",
      ]);

      expect(result.text).toBe("Ignasz said hello");
      expect(sent).toEqual([["Ignaś"], []]);
    }).pipe(
      Effect.provide(
        keytermsSent(
          [],
          () =>
            sent.length === 1
              ? new Response(
                  '{"error":{"message":"The selected model does not support keyterms.","code":400}}',
                  { status: 400 }
                )
              : Response.json({ text: "Ignasz said hello" }),
          sent
        )
      )
    );
  }
);

it.effect(
  "still fails with the provider's reason when the request fails without the dictionary too",
  () =>
    Effect.gen(function* failsAfterFallback() {
      const transcriber = yield* Transcriber;

      const failure = yield* transcriber
        .transcribe(audio, "audio/wav", ["Ignaś"])
        .pipe(Effect.flip);

      expect(failure._tag).toBe("TranscriptionFailed");
      expect(failure.reason).toBe(
        "The speech provider answered 400: Audio file is empty."
      );
    }).pipe(
      Effect.provide(
        transcriberFor(400, '{"error":{"message":"Audio file is empty."}}')
      )
    )
);

it.effect("does not blame the dictionary when none was sent", () =>
  Effect.gen(function* noBlame() {
    const transcriber = yield* Transcriber;

    const failure = yield* transcriber
      .transcribe(audio, "audio/wav", [])
      .pipe(Effect.flip);

    expect(failure.reason).toBe(
      "The speech provider answered 401: No auth credentials found"
    );
  }).pipe(
    Effect.provide(
      transcriberFor(401, '{"error":{"message":"No auth credentials found"}}')
    )
  )
);
