const ascii = (bytes: Uint8Array, offset: number) =>
  String.fromCodePoint(...bytes.subarray(offset, offset + 4));

export const wavDurationMs = (bytes: Uint8Array): number | null => {
  if (
    bytes.byteLength < 12 ||
    ascii(bytes, 0) !== "RIFF" ||
    ascii(bytes, 8) !== "WAVE"
  ) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let byteRate: number | null = null;
  let offset = 12;

  while (offset + 8 <= bytes.byteLength) {
    const id = ascii(bytes, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;

    if (id === "fmt " && body + 12 <= bytes.byteLength) {
      byteRate = view.getUint32(body + 8, true);
    }

    if (id === "data") {
      const available = Math.min(size, bytes.byteLength - body);

      return byteRate === null || byteRate === 0
        ? null
        : Math.floor((available * 1000) / byteRate);
    }

    offset = body + size + (size % 2);
  }

  return null;
};
