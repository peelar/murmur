export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  readonly other: string;
};

export const pluralOf = (tag: string) => {
  const rules = new Intl.PluralRules(tag);

  return (count: number, forms: PluralForms) =>
    (forms[rules.select(count)] ?? forms.other).replaceAll(
      "{n}",
      String(count)
    );
};
