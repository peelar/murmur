import { Context, Effect, Layer } from "effect";
import type { Scope } from "effect";

export class Takes extends Context.Service<
  Takes,
  {
    readonly audio: (take: number) => Effect.Effect<Blob | undefined>;
    readonly hold: (
      take: number,
      audio: Blob
    ) => Effect.Effect<string, never, Scope.Scope>;
  }
>()("@fonoteka/web/record/Takes") {
  static readonly layer = Layer.sync(Takes, () => {
    const held = new Map<number, Blob>();

    return Takes.of({
      audio: (take) => Effect.sync(() => held.get(take)),
      hold: (take, audio) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            held.set(take, audio);

            return URL.createObjectURL(audio);
          }),
          (url) =>
            Effect.sync(() => {
              URL.revokeObjectURL(url);

              if (held.get(take) === audio) {
                held.delete(take);
              }
            })
        ),
    });
  });
}
