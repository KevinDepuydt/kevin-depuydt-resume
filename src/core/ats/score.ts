import type { AtsCriterion, Cv, Entry, JobOffer, Library, Variant } from 'core/model';
import { resolveCv } from 'core/resolve';
import { isRecent, RECENCY_YEARS } from 'core/ats/dates';
import { cvToSections, matchesTerm, matchingSections } from 'core/ats/text';
import type { CvTextSection, Zone } from 'core/ats/text';
import { findStuffing, MAX_SKILL_ITEMS, STUFFING_MAX_OCCURRENCES } from 'core/ats/stuffing';
import { titleCovered } from 'core/ats/title';
import { computeHints } from 'core/ats/hints';
import type { AtsHints } from 'core/ats/hints';
import { visibleTextFields } from 'core/visibleText';

export const WEIGHTS = { required: 3, preferred: 1 } as const;
export { RECENCY_YEARS };
export const CREDITS = { strong: 1, weak: 0.6, oldExperience: 0.8 } as const;
export const PENALTIES = { twoColumns: 10, missingContact: 10, langMismatch: 15, overflow: 5, titleMismatch: 5, keywordStuffing: 5 } as const;
export const REQUIRED_MISSING_CAP = 75;
export { MAX_SKILL_ITEMS, STUFFING_MAX_OCCURRENCES };

export interface CriterionResult {
  criterion: AtsCriterion;
  zones: Zone[];
  credit: number;
}

export interface StructureIssue {
  code:
    | 'twoColumns'
    | 'missingContact'
    | 'langMismatch'
    | 'overflow'
    | 'titleMismatch'
    | 'requiredMissing'
    | 'keywordStuffing';
  penalty: number;
  /** Missing required labels (requiredMissing) or over-repeated terms (keywordStuffing). */
  details?: string[];
}

export interface Suggestion {
  criterionId: string;
  entryId: string;
  variantId: string;
  alreadySelected: boolean;
}

export interface AtsReport {
  score: number;
  keywordScore: number;
  results: CriterionResult[];
  issues: StructureIssue[];
  /** True when the score was capped because a required criterion is missing. */
  capped: boolean;
  suggestions: Suggestion[];
  /** Ids of the other profile headlines whose title covers the offer title (only when titleMismatch fires). */
  headlineSuggestions: string[];
  hints: AtsHints;
}

/**
 * Recent experiences give strong credit, old ones only `oldExperience`; the headline gives strong
 * credit too, but only for job-title criteria.
 */
const creditFor = (matches: CvTextSection[], criterion: AtsCriterion, now: Date): number => {
  const zones = matches.map((m) => m.zone);
  const experiences = matches.filter((m) => m.zone === 'experience');
  if (experiences.some((m) => isRecent(m.date, now))) return CREDITS.strong;
  if (zones.includes('headline') && criterion.category === 'title') return CREDITS.strong;
  if (experiences.length > 0) return CREDITS.oldExperience;
  return zones.length > 0 ? CREDITS.weak : 0;
};

const variantText = (entry: Entry, variant: Variant, lang: Cv['lang']): string =>
  [...Object.values(visibleTextFields(entry.kind, variant.content[lang] ?? {})), ...Object.values(entry.facts)]
    .map((v) => (Array.isArray(v) ? v.join('\n') : v))
    .join('\n');

export function scoreCv(input: {
  cv: Cv;
  library: Library;
  offer: JobOffer;
  vars: Record<string, string | number>;
  overflowsOnePage?: boolean;
  now?: Date;
}): AtsReport {
  const { cv, library, offer, vars, overflowsOnePage, now = new Date() } = input;
  const resolved = resolveCv(cv, library, vars);
  const sections = cvToSections(resolved);
  const criteria = offer.criteria ?? [];

  const results: CriterionResult[] = criteria.map((criterion) => {
    const matches = matchingSections(sections, criterion);
    const zones = [...new Set(matches.map((m) => m.zone))];
    return { criterion, zones, credit: creditFor(matches, criterion, now) };
  });

  const totalWeight = results.reduce((sum, r) => sum + WEIGHTS[r.criterion.importance], 0);
  const earned = results.reduce((sum, r) => sum + WEIGHTS[r.criterion.importance] * r.credit, 0);
  const keywordScore = totalWeight === 0 ? 0 : Math.round((100 * earned) / totalWeight);

  const issues: StructureIssue[] = [];
  if (cv.template === 'two-columns') issues.push({ code: 'twoColumns', penalty: PENALTIES.twoColumns });
  const { email, phone } = library.profile.contact;
  if (email.trim() === '' || phone.trim() === '') {
    issues.push({ code: 'missingContact', penalty: PENALTIES.missingContact });
  }
  if (offer.lang !== undefined && offer.lang !== cv.lang) {
    issues.push({ code: 'langMismatch', penalty: PENALTIES.langMismatch });
  }
  const headlineTitle = (h: Variant): string => {
    const content = h.content[cv.lang]?.title;
    const own = typeof content === 'string' ? content : '';
    if (own.trim() !== '') return own;
    const other = h.content[cv.lang === 'fr' ? 'en' : 'fr']?.title;
    return typeof other === 'string' ? other : '';
  };
  const currentHeadline = library.profile.headlines.find((h) => h.id === cv.headlineVariantId);
  const titleMismatch = !titleCovered(offer.title, currentHeadline ? headlineTitle(currentHeadline) : '');
  if (titleMismatch) issues.push({ code: 'titleMismatch', penalty: PENALTIES.titleMismatch });
  const stuffing = findStuffing(resolved, criteria);
  if (stuffing.triggered) {
    issues.push({ code: 'keywordStuffing', penalty: PENALTIES.keywordStuffing, details: stuffing.terms });
  }
  const missingRequired = results.filter((r) => r.criterion.importance === 'required' && r.credit === 0);
  if (missingRequired.length > 0) {
    issues.push({ code: 'requiredMissing', penalty: 0, details: missingRequired.map((r) => r.criterion.label) });
  }
  if (overflowsOnePage === true) issues.push({ code: 'overflow', penalty: PENALTIES.overflow });

  const penalty = issues.reduce((sum, i) => sum + i.penalty, 0);
  const raw = Math.min(100, Math.max(0, keywordScore - penalty));
  const capped = missingRequired.length > 0 && raw > REQUIRED_MISSING_CAP;
  const score = capped ? REQUIRED_MISSING_CAP : raw;

  const displayed = new Map<string, string>();
  for (const section of cv.sections) for (const item of section.items) displayed.set(item.entryId, item.variantId);

  const suggestions: Suggestion[] = [];
  for (const { criterion, credit } of results) {
    if (credit >= 1) continue;
    const terms = [criterion.label, ...criterion.synonyms];
    for (const entry of library.entries) {
      for (const variant of entry.variants) {
        if (displayed.get(entry.id) === variant.id) continue;
        const text = variantText(entry, variant, cv.lang);
        if (!terms.some((term) => matchesTerm(text, term))) continue;
        suggestions.push({
          criterionId: criterion.id,
          entryId: entry.id,
          variantId: variant.id,
          alreadySelected: displayed.has(entry.id),
        });
      }
    }
  }

  const headlineSuggestions = titleMismatch
    ? library.profile.headlines
        .filter((h) => h.id !== cv.headlineVariantId && titleCovered(offer.title, headlineTitle(h)))
        .map((h) => h.id)
    : [];

  return { score, keywordScore, results, issues, capped, suggestions, headlineSuggestions, hints: computeHints(resolved, criteria) };
}
