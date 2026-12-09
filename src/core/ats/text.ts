import type { AtsCriterion, Cv, EntryKind, Library } from 'core/model';
import { resolveCv, type ResolvedCv, type ResolvedSection } from 'core/resolve';
import { visibleTextFields } from 'core/visibleText';

export type Zone = 'headline' | 'experience' | 'skills' | 'other';

export interface CvTextSection {
  zone: Zone;
  kind?: EntryKind;
  entryId?: string;
  date?: string;
  text: string;
}

const LEFT_KINDS: EntryKind[] = ['skill', 'softSkill', 'language', 'hobby'];
const RIGHT_KINDS: EntryKind[] = ['experience', 'education', 'reference'];

const ZONE_BY_KIND: Record<EntryKind, Zone> = {
  experience: 'experience',
  skill: 'skills',
  softSkill: 'skills',
  language: 'skills',
  education: 'other',
  hobby: 'other',
  reference: 'other',
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function readingOrder(cv: ResolvedCv): ResolvedSection[] {
  if (cv.template !== 'two-columns') return cv.sections;
  const ofKinds = (kinds: EntryKind[]) => cv.sections.filter((s) => kinds.includes(s.kind));
  return [...ofKinds(LEFT_KINDS), ...ofKinds(RIGHT_KINDS)];
}

export function cvToSections(cv: ResolvedCv): CvTextSection[] {
  const result: CvTextSection[] = [
    { zone: 'headline', text: `${cv.headline.title}\n${cv.headline.introduction}` },
  ];
  for (const section of readingOrder(cv)) {
    for (const item of section.items) {
      const values = [...Object.values(visibleTextFields(section.kind, item.text)), ...Object.values(item.facts)].map((v) =>
        Array.isArray(v) ? v.join('\n') : v,
      );
      result.push({
        zone: ZONE_BY_KIND[section.kind],
        kind: section.kind,
        entryId: item.entryId,
        date: typeof item.text.date === 'string' ? item.text.date : undefined,
        text: values.join('\n'),
      });
    }
  }
  return result;
}

const WORD_CHAR = /[\p{L}\p{N}+#]/u;

/** Number of word-bounded occurrences of `term` in `haystack` (accent/case-insensitive). */
export function countTerm(haystack: string, term: string): number {
  const h = normalize(haystack);
  const t = normalize(term);
  if (t === '') return 0;
  const checkBefore = WORD_CHAR.test(t[0]);
  const checkAfter = WORD_CHAR.test(t[t.length - 1]);
  let count = 0;
  let from = 0;
  for (;;) {
    const index = h.indexOf(t, from);
    if (index === -1) return count;
    const before = index > 0 ? h[index - 1] : '';
    const after = h[index + t.length] ?? '';
    const beforeOk = !checkBefore || before === '' || !WORD_CHAR.test(before);
    const afterOk = !checkAfter || after === '' || !WORD_CHAR.test(after);
    if (beforeOk && afterOk) count++;
    from = index + 1;
  }
}

export const matchesTerm = (haystack: string, term: string): boolean => countTerm(haystack, term) > 0;

export const asLines = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Running text a recruiter reads: headline introduction plus printed experience description/context/details. */
export function proseText(cv: ResolvedCv): string {
  const parts = [cv.headline.introduction];
  for (const section of cv.sections) {
    if (section.kind !== 'experience') continue;
    for (const item of section.items) {
      const { description, context, details } = visibleTextFields('experience', item.text);
      parts.push(...asLines(description), ...asLines(context), ...asLines(details));
    }
  }
  return parts.join('\n');
}

/** Number of items listed in the printed skill sections (split on , ; / newline; text before ":" is a group name). */
export function skillItemCount(cv: ResolvedCv): number {
  let count = 0;
  for (const section of cv.sections) {
    if (section.kind !== 'skill') continue;
    for (const item of section.items) {
      for (const value of Object.values(visibleTextFields('skill', item.text))) {
        for (const line of asLines(value)) {
          const colon = line.indexOf(':');
          const list = colon === -1 ? line : line.slice(colon + 1);
          count += list.split(/[,;/\n]/).filter((part) => part.trim() !== '').length;
        }
      }
    }
  }
  return count;
}

export function matchingSections(sections: CvTextSection[], c: AtsCriterion): CvTextSection[] {
  const terms = [c.label, ...c.synonyms];
  return sections.filter((section) => terms.some((term) => matchesTerm(section.text, term)));
}

export function findCriterion(sections: CvTextSection[], c: AtsCriterion): Zone[] {
  const zones: Zone[] = [];
  for (const section of matchingSections(sections, c)) if (!zones.includes(section.zone)) zones.push(section.zone);
  return zones;
}

/** The printed CV as one plain text, in reading order, one line per field. */
export function cvPlainTextOf(cv: ResolvedCv): string {
  return cvToSections(cv)
    .map((s) => s.text)
    .join('\n');
}

/** Number of words of the printed text of a CV. */
export function countPrintedWords(cv: Cv, library: Library, vars: Record<string, string | number>): number {
  return cvPlainTextOf(resolveCv(cv, library, vars)).split(/\s+/).filter(Boolean).length;
}
