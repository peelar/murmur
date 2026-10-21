export const computePeaks = (samples: Float32Array, bars: number) => {
  if (samples.length === 0 || bars <= 0) {
    return Array.from({ length: Math.max(0, bars) }, () => 0);
  }

  const peaks = Array.from({ length: bars }, (_, bar) => {
    const start = Math.floor((bar * samples.length) / bars);

    const end = Math.max(
      start + 1,
      Math.floor(((bar + 1) * samples.length) / bars)
    );

    let sum = 0;

    for (let index = start; index < end; index += 1) {
      const sample = samples[index] ?? 0;
      sum += sample * sample;
    }

    return Math.sqrt(sum / (end - start));
  });

  const loudest = Math.max(...peaks);

  return loudest === 0 ? peaks : peaks.map((peak) => peak / loudest);
};

export const resamplePeaks = (peaks: readonly number[], bars: number) => {
  if (bars <= 0) {
    return [];
  }

  if (peaks.length === 0) {
    return Array.from({ length: bars }, () => 0);
  }

  return Array.from({ length: bars }, (_, bar) => {
    const start = Math.floor((bar * peaks.length) / bars);

    const end = Math.max(
      start + 1,
      Math.floor(((bar + 1) * peaks.length) / bars)
    );

    return Math.max(...peaks.slice(start, end));
  });
};
