import type { AtsCriterion, EntryKind } from 'core/model';
import type { ResolvedCv, ResolvedSection } from 'core/resolve';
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
  if (cv.template === 'one-column') return cv.sections;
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

export function matchesTerm(haystack: string, term: string): boolean {
  const h = normalize(haystack);
  const t = normalize(term);
  if (t === '') return false;
  const checkBefore = WORD_CHAR.test(t[0]);
  const checkAfter = WORD_CHAR.test(t[t.length - 1]);
  let from = 0;
  for (;;) {
    const index = h.indexOf(t, from);
    if (index === -1) return false;
    const before = index > 0 ? h[index - 1] : '';
    const after = h[index + t.length] ?? '';
    const beforeOk = !checkBefore || before === '' || !WORD_CHAR.test(before);
    const afterOk = !checkAfter || after === '' || !WORD_CHAR.test(after);
    if (beforeOk && afterOk) return true;
    from = index + 1;
  }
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
