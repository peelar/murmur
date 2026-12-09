import { NodeCrypto, NodeServices } from "@effect/platform-node";
import { Layer } from "effect";

export const nodePlatform = Layer.mergeAll(
  NodeServices.layer,
  NodeCrypto.layerDigest,
  NodeCrypto.layerSecureRandom
);
