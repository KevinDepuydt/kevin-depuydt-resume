import { interpolate } from 'core/interpolate';
import type { Contact, Cv, EntryKind, Lang, Library, TemplateId, TextFields, ThemeId, Variant } from 'core/model';

export interface ResolvedItem {
  entryId: string;
  variantId: string;
  facts: Record<string, string>;
  text: TextFields;
}

export interface ResolvedSection {
  kind: EntryKind;
  items: ResolvedItem[];
}

export interface ResolvedCv {
  lang: Lang;
  theme: ThemeId;
  template: TemplateId;
  showPhoto: boolean;
  name: string;
  contact: Contact;
  photo?: Blob;
  headline: { title: string; introduction: string };
  sections: ResolvedSection[];
  warnings: string[];
}

type Vars = Record<string, string | number>;

const isEmpty = (value: string | string[] | undefined): boolean =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : value === '');

const interpolateValue = (value: string | string[], vars: Vars): string | string[] =>
  Array.isArray(value) ? value.map((v) => interpolate(v, vars)) : interpolate(value, vars);

/** Resolves the variant text in `lang`, falling back to the other language for empty fields. */
function resolveText(
  variant: Variant,
  lang: Lang,
  vars: Vars,
  warn: (field: string) => void,
): TextFields {
  const other: Lang = lang === 'fr' ? 'en' : 'fr';
  const primary = variant.content[lang] ?? {};
  const fallback = variant.content[other] ?? {};
  const text: TextFields = {};
  for (const field of new Set([...Object.keys(primary), ...Object.keys(fallback)])) {
    let value = primary[field];
    if (isEmpty(value)) {
      if (!isEmpty(fallback[field])) {
        warn(field);
        value = fallback[field];
      } else {
        value = value ?? fallback[field];
      }
    }
    text[field] = interpolateValue(value ?? '', vars);
  }
  return text;
}

export function resolveCv(cv: Cv, library: Library, vars: Vars): ResolvedCv {
  const warnings: string[] = [];
  const { lang } = cv;

  const headlineVariant =
    library.profile.headlines.find((h) => h.id === cv.headlineVariantId) ?? library.profile.headlines[0];
  const headlineText = headlineVariant
    ? resolveText(headlineVariant, lang, vars, (field) =>
        warnings.push(`headline:${headlineVariant.id}:${field} manquant en ${lang}`),
      )
    : {};

  const sections: ResolvedSection[] = cv.sections.map((section) => {
    const items: ResolvedItem[] = [];
    for (const item of section.items) {
      const entry = library.entries.find((e) => e.id === item.entryId);
      if (!entry) continue;
      const variant = entry.variants.find((v) => v.id === item.variantId) ?? entry.variants[0];
      if (!variant) continue;
      items.push({
        entryId: entry.id,
        variantId: variant.id,
        facts: entry.facts,
        text: resolveText(variant, lang, vars, (field) =>
          warnings.push(`${entry.kind}:${entry.id}:${variant.id}:${field} manquant en ${lang}`),
        ),
      });
    }
    return { kind: section.kind, items };
  });

  const asString = (v: string | string[] | undefined): string => (Array.isArray(v) ? v.join('\n') : (v ?? ''));

  return {
    lang,
    theme: cv.theme,
    template: cv.template,
    showPhoto: cv.showPhoto,
    name: library.profile.name,
    contact: library.profile.contact,
    photo: library.profile.photo,
    headline: { title: asString(headlineText.title), introduction: asString(headlineText.introduction) },
    sections,
    warnings,
  };
}
