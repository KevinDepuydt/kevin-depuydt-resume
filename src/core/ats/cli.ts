import type { Cv, JobOffer, Library } from 'core/model';
import { applyPatch, validatePatch } from 'core/patch';
import type { CvPatch } from 'core/patch';
import { resolveCv } from 'core/resolve';
import { scoreCv } from 'core/ats/score';
import type { AtsReport } from 'core/ats/score';
import { countPrintedWords, cvToSections } from 'core/ats/text';
import { tfidfCosine } from 'core/ats/similarity';
import { getDeveloperActivityYears } from 'helpers/dates';

export interface CliState {
  library: Library;
  cvs: Cv[];
  offers: JobOffer[];
}

export interface ListSummary {
  cvs: { id: string; name: string; lang: Cv['lang']; template: Cv['template']; offerId?: string }[];
  offers: { id: string; title: string; criteria: number }[];
  experiences: { id: string; company: string; title: string; hasDossier: boolean; variants: number }[];
}

const cliVars = (): Record<string, number> => ({ years: getDeveloperActivityYears() });

export function listSummary(state: CliState): ListSummary {
  return {
    cvs: state.cvs.map(({ id, name, lang, template, offerId }) => ({ id, name, lang, template, offerId })),
    offers: state.offers.map((o) => ({ id: o.id, title: o.title, criteria: o.criteria?.length ?? 0 })),
    experiences: state.library.entries
      .filter((e) => e.kind === 'experience')
      .map((e) => {
        const content = e.variants[0]?.content;
        const title = content?.fr.title ?? content?.en.title;
        return {
          id: e.id,
          company: e.facts.company ?? '',
          title: typeof title === 'string' ? title : '',
          hasDossier: (e.dossier ?? '').trim() !== '',
          variants: e.variants.length,
        };
      }),
  };
}

function findCv(state: CliState, cvId: string): Cv {
  const cv = state.cvs.find((c) => c.id === cvId);
  if (!cv) throw new Error(`CV introuvable : ${cvId}`);
  return cv;
}

/** The CV text in reading order (headline, then sections), one line per field. */
export function cvPlainText(state: CliState, cvId: string): string {
  const resolved = resolveCv(findCv(state, cvId), state.library, cliVars());
  return cvToSections(resolved)
    .map((s) => s.text)
    .join('\n');
}

export function cvReport(
  state: CliState,
  cvId: string,
  offerId: string,
  now: Date,
): AtsReport & { similarity: number; words: number; lines: number } {
  const cv = findCv(state, cvId);
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) throw new Error(`Offre introuvable : ${offerId}`);
  if (!offer.criteria?.length) throw new Error(`Aucun critère extrait pour l'offre ${offerId}`);
  const text = cvPlainText(state, cvId);
  const report = scoreCv({ cv, library: state.library, offer, vars: cliVars(), now });
  return {
    ...report,
    similarity: tfidfCosine(offer.rawText, text),
    words: countPrintedWords(cv, state.library, cliVars()),
    lines: text.split('\n').filter((l) => l.trim() !== '').length,
  };
}

/** Validates the patch against the state (throws with the joined errors) then merges it in. */
export function withPatch(state: CliState, patch: CvPatch): CliState {
  const { errors } = validatePatch(patch, state);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return { ...applyPatch(state, patch), offers: state.offers };
}
