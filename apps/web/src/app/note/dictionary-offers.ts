const MAX_OFFERS = 3;

const MAX_COMPARED_WORDS = 2000;

const wordsOf = (text: string): readonly string[] =>
  text.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? [];

const replacedWords = (
  before: readonly string[],
  after: readonly string[]
): readonly string[] => {
  const rows = before.length + 1;
  const columns = after.length + 1;
  const common = new Uint16Array(rows * columns);

  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      common[i * columns + j] =
        before[i] === after[j]
          ? (common[(i + 1) * columns + j + 1] ?? 0) + 1
          : Math.max(
              common[(i + 1) * columns + j] ?? 0,
              common[i * columns + j + 1] ?? 0
            );
    }
  }

  const replaced: string[] = [];
  let removed = 0;
  let added: string[] = [];
  let i = 0;
  let j = 0;

  const closeHunk = () => {
    if (removed > 0) {
      replaced.push(...added);
    }

    removed = 0;
    added = [];
  };

  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      closeHunk();
      i += 1;
      j += 1;
    } else if (
      j < after.length &&
      (i === before.length ||
        (common[i * columns + j + 1] ?? 0) >=
          (common[(i + 1) * columns + j] ?? 0))
    ) {
      added.push(after[j] ?? "");
      j += 1;
    } else {
      removed += 1;
      i += 1;
    }
  }

  closeHunk();

  return replaced;
};

export const dictionaryOffers = (
  before: string,
  after: string,
  dictionary: readonly string[]
): readonly string[] => {
  const old = wordsOf(before);
  const corrected = wordsOf(after);
  const known = new Set([...dictionary, ...old]);

  const candidates =
    old.length > MAX_COMPARED_WORDS || corrected.length > MAX_COMPARED_WORDS
      ? corrected
      : replacedWords(old, corrected);

  return [
    ...new Set(
      candidates.filter(
        (word) => word.length > 1 && !known.has(word) && !/^\d+$/u.test(word)
      )
    ),
  ].slice(0, MAX_OFFERS);
};
