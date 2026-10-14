import { Schema } from "effect";

export class AudioTooLarge extends Schema.TaggedError<AudioTooLarge>()(
  "AudioTooLarge",
  { byteLength: Schema.Int, maximum: Schema.Int }
) {
  override get message(): string {
    return `Audio is ${this.byteLength} bytes; the limit is ${this.maximum}. Split the recording or lower the sample rate.`;
  }
}
