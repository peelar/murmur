import { Schema } from "effect";

export const LOCALES = ["en", "pl"] as const;

export const LocaleSchema = Schema.Literals(LOCALES);

export type Locale = typeof LocaleSchema.Type;

export const LOCALE_TAGS: Readonly<Record<Locale, string>> = {
  en: "en-GB",
  pl: "pl-PL",
};

export const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  en: "English",
  pl: "Polski",
};

export const LOCALE_KEY = "fonoteka.locale";

const FORMER_LOCALE_KEY = "murmur.locale";

export const isLocale = Schema.is(LocaleSchema);

const primaryOf = (tag: string) => tag.trim().toLowerCase().split("-")[0];

export const resolveLocale = (
  chosen: string | null,
  preferred: readonly string[]
): Locale => {
  if (isLocale(chosen)) {
    return chosen;
  }

  return preferred.map(primaryOf).find(isLocale) ?? "en";
};

const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const chosenLocale = (): Locale | null => {
  try {
    const value =
      storage()?.getItem(LOCALE_KEY) ??
      storage()?.getItem(FORMER_LOCALE_KEY) ??
      null;

    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
};

export const chooseLocale = (locale: Locale | null) => {
  try {
    storage()?.removeItem(FORMER_LOCALE_KEY);

    if (locale === null) {
      storage()?.removeItem(LOCALE_KEY);
    } else {
      storage()?.setItem(LOCALE_KEY, locale);
    }

    return true;
  } catch {
    return false;
  }
};

const browserLanguages = (): readonly string[] =>
  typeof navigator === "undefined" ? [] : navigator.languages;

export const locale: Locale = resolveLocale(chosenLocale(), browserLanguages());

export const localeTag = LOCALE_TAGS[locale];
