import type { AtsCriterion } from 'core/model';
import type { ResolvedCv } from 'core/resolve';
import { countTerm, cvToSections } from 'core/ats/text';
import { visibleTextFields } from 'core/visibleText';

export interface AtsHints {
  /** Printed experience bullets, and how many of them contain a number. */
  quantified: { withNumber: number; total: number };
  /** Criteria whose acronym or long form appears alone in the CV; `missing` is the form to add. */
  acronyms: { criterionId: string; missing: string }[];
}

const ACRONYM = /^[A-Z0-9][A-Z0-9/&.-]{1,7}$/;

const asLines = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

function experienceBullets(cv: ResolvedCv): string[] {
  const bullets: string[] = [];
  for (const section of cv.sections) {
    if (section.kind !== 'experience') continue;
    for (const item of section.items) {
      const { description, details } = visibleTextFields('experience', item.text);
      bullets.push(...asLines(description), ...asLines(details));
    }
  }
  return bullets.filter((b) => b.trim() !== '');
}

export function computeHints(cv: ResolvedCv, criteria: AtsCriterion[]): AtsHints {
  const bullets = experienceBullets(cv);
  const quantified = { withNumber: bullets.filter((b) => /\d/.test(b)).length, total: bullets.length };

  const text = cvToSections(cv).map((s) => s.text).join('\n');
  const acronyms: AtsHints['acronyms'] = [];
  for (const criterion of criteria) {
    const terms = [criterion.label, ...criterion.synonyms];
    const acronym = terms.find((t) => ACRONYM.test(t.trim()));
    const longForms = terms.filter((t) => t.trim().split(/\s+/).length >= 2);
    if (acronym === undefined || longForms.length === 0) continue;
    const hasAcronym = countTerm(text, acronym) > 0;
    const presentLong = longForms.some((t) => countTerm(text, t) > 0);
    if (hasAcronym && !presentLong) acronyms.push({ criterionId: criterion.id, missing: longForms[0] });
    else if (!hasAcronym && presentLong) acronyms.push({ criterionId: criterion.id, missing: acronym });
  }
  return { quantified, acronyms };
}
