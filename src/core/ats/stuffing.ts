import type { AtsCriterion } from 'core/model';
import type { ResolvedCv } from 'core/resolve';
import { countTerm, proseText, skillItemCount } from 'core/ats/text';

export const STUFFING_MAX_OCCURRENCES = 3;
export const MAX_SKILL_ITEMS = 50;

export interface StuffingResult {
  /** Labels of the criteria repeated too often in the prose. */
  terms: string[];
  skillItems: number;
  triggered: boolean;
}

export function findStuffing(cv: ResolvedCv, criteria: AtsCriterion[]): StuffingResult {
  const prose = proseText(cv);
  const terms = criteria
    .filter((c) => [c.label, ...c.synonyms].some((term) => countTerm(prose, term) > STUFFING_MAX_OCCURRENCES))
    .map((c) => c.label);
  const skillItems = skillItemCount(cv);
  return { terms, skillItems, triggered: terms.length > 0 || skillItems > MAX_SKILL_ITEMS };
}
