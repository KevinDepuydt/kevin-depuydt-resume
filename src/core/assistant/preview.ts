import type { Cv, Entry, EntryKind, JobOffer, Lang, Localized, TextFields, Variant } from 'core/model';
import {
  applyProposal,
  type AssistantState,
  type Proposal,
  type ProposalBody,
  type ProposalPart,
} from 'core/assistant/proposal';
import { scoreCv, type StructureIssue } from 'core/ats/score';
import { countPrintedWords } from 'core/ats/text';

export interface FieldDiff {
  label: string;
  lang: Lang;
  before: string;
  after: string;
}

export interface ProposalPreview {
  target: string;
  diffs: FieldDiff[];
  score?: { before: number; after: number; addedIssues: StructureIssue['code'][]; removedIssues: StructureIssue['code'][] };
  wordsBefore: number;
  wordsAfter: number;
}

const LANGS: Lang[] = ['fr', 'en'];

const KIND_LABEL: Record<EntryKind, string> = {
  experience: 'Expérience',
  education: 'Formation',
  skill: 'Compétence',
  softSkill: 'Soft skill',
  language: 'Langue',
  hobby: "Centre d'intérêt",
  reference: 'Référence',
};

const KIND_PLURAL: Record<EntryKind, string> = {
  experience: 'Expériences',
  education: 'Formations',
  skill: 'Compétences',
  softSkill: 'Soft skills',
  language: 'Langues',
  hobby: "Centres d'intérêt",
  reference: 'Références',
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Intitulé',
  date: 'Dates',
  type: 'Type',
  location: 'Lieu',
  technologies: 'Technologies',
  description: 'Description',
  context: 'Contexte',
  details: 'Détails',
  label: 'Libellé',
  diploma: 'Diplôme',
  diplomaDetails: 'Détails du diplôme',
  job: 'Poste',
  introduction: 'Introduction',
};

const fieldLabel = (key: string, headline: boolean) => (headline && key === 'title' ? 'Titre' : FIELD_LABELS[key] ?? key);

const partsOf = (body: ProposalBody): ProposalPart[] => (body.type === 'group' ? body.parts : [body]);

const asText = (value: string | string[] | undefined): string => (Array.isArray(value) ? value.join('\n') : value ?? '');

function selectedVariant(cv: Cv | undefined, entry: Entry | undefined): Variant | undefined {
  if (!cv || !entry) return undefined;
  const item = cv.sections.flatMap((s) => s.items).find((i) => i.entryId === entry.id);
  return entry.variants.find((v) => v.id === item?.variantId);
}

function contentDiffs(
  before: Localized<TextFields> | undefined,
  after: Localized<TextFields> | undefined,
  headline: boolean,
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  for (const lang of LANGS) {
    const b = before?.[lang] ?? {};
    const a = after?.[lang] ?? {};
    for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
      const bt = asText(b[key]);
      const at = asText(a[key]);
      if (bt !== at) diffs.push({ label: fieldLabel(key, headline), lang, before: bt, after: at });
    }
  }
  return diffs;
}

/** Text of the `## <section>` part of a Markdown dossier (without the heading), trimmed. */
function dossierSection(dossier: string | undefined, section: string): string {
  const lines = (dossier ?? '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('## ') && l.slice(3).trim() === section);
  if (start === -1) return '';
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n').trim();
}

function entryLabel(entry: Entry, variant: Variant | undefined, lang: Lang): string {
  const content = variant?.content[lang] ?? variant?.content[lang === 'fr' ? 'en' : 'fr'] ?? {};
  for (const key of ['title', 'label', 'diploma', 'job']) {
    const value = asText(content[key]).trim();
    if (value) return value;
  }
  return entry.id;
}

function layoutText(cv: Cv | undefined, state: AssistantState): string {
  if (!cv) return '';
  return cv.sections
    .map((section) => {
      const names = section.items.map((item) => {
        const entry = state.library.entries.find((e) => e.id === item.entryId);
        const variant = entry?.variants.find((v) => v.id === item.variantId);
        return entry ? entryLabel(entry, variant, cv.lang) : item.entryId;
      });
      return `${KIND_PLURAL[section.kind]} : ${names.join(', ') || '(vide)'}`;
    })
    .join('\n');
}

function partTarget(part: ProposalPart, cv: Cv | undefined, after: AssistantState): string {
  switch (part.type) {
    case 'headline':
      return 'Accroche';
    case 'layout':
      return 'Disposition';
    case 'dossier': {
      const entry = after.library.entries.find((e) => e.id === part.entryId);
      return `Dossier · ${entry?.facts.company ?? entry?.facts.school ?? part.entryId}`;
    }
    case 'newEntry': {
      const content = part.content[cv?.lang ?? 'fr'] ?? part.content.fr;
      const label =
        part.kind === 'reference'
          ? part.facts.name
          : ['label', 'title', 'diploma'].map((key) => asText(content?.[key]).trim()).find(Boolean);
      const place = part.kind === 'experience' ? part.facts.company : part.kind === 'education' ? part.facts.school : undefined;
      return `Nouvelle entrée · ${KIND_LABEL[part.kind]} · ${label || '?'}${place ? ` — ${place}` : ''}`;
    }
    case 'entryVariant': {
      const entry = after.library.entries.find((e) => e.id === part.entryId);
      if (!entry) return part.entryId;
      // An entry not yet in the CV has no selected variant before: fall back to the one the proposal adds.
      const variant =
        selectedVariant(cv, entry) ?? selectedVariant(after.cvs.find((c) => c.id === cv?.id), entry) ?? entry.variants.at(-1);
      const label = entryLabel(entry, variant, cv?.lang ?? 'fr');
      const company = entry.kind === 'experience' ? entry.facts.company : undefined;
      return `${KIND_LABEL[entry.kind]} · ${label}${company ? ` — ${company}` : ''}`;
    }
  }
}

function partDiffs(part: ProposalPart, before: AssistantState, after: AssistantState, cvId: string): FieldDiff[] {
  const cvBefore = before.cvs.find((c) => c.id === cvId);
  const cvAfter = after.cvs.find((c) => c.id === cvId);
  switch (part.type) {
    case 'headline': {
      const find = (s: AssistantState, cv?: Cv) => s.library.profile.headlines.find((h) => h.id === cv?.headlineVariantId);
      return contentDiffs(find(before, cvBefore)?.content, find(after, cvAfter)?.content, true);
    }
    case 'entryVariant': {
      const entryBefore = before.library.entries.find((e) => e.id === part.entryId);
      const entryAfter = after.library.entries.find((e) => e.id === part.entryId);
      return contentDiffs(selectedVariant(cvBefore, entryBefore)?.content, selectedVariant(cvAfter, entryAfter)?.content, false);
    }
    case 'dossier': {
      const read = (s: AssistantState) =>
        dossierSection(s.library.entries.find((e) => e.id === part.entryId)?.dossier, part.section);
      const b = read(before);
      const a = read(after);
      return b === a ? [] : [{ label: part.section, lang: 'fr', before: b, after: a }];
    }
    case 'newEntry': {
      const diffs = contentDiffs(undefined, part.content, false);
      const dossier = part.dossier?.trim();
      return dossier ? [...diffs, { label: 'Dossier', lang: 'fr', before: '', after: dossier }] : diffs;
    }
    case 'layout': {
      const b = layoutText(cvBefore, before);
      const a = layoutText(cvAfter, after);
      return b === a ? [] : [{ label: 'Disposition', lang: 'fr', before: b, after: a }];
    }
  }
}

/** Label of what a proposal targets (first text part), from the current state only; never throws. */
export function proposalTarget(proposal: Proposal, state: AssistantState): string {
  const parts = partsOf(proposal.body);
  const first = parts.find((p) => p.type !== 'layout') ?? parts[0];
  return first ? partTarget(first, state.cvs.find((c) => c.id === proposal.cvId), state) : '';
}

/** Field-by-field before/after text, ATS score and printed word count of a proposal; pure. */
export function previewProposal(
  proposal: Proposal,
  state: AssistantState,
  offer: JobOffer | undefined,
  vars: Record<string, string | number>,
  now: Date,
): ProposalPreview {
  let counter = 0;
  const { state: after } = applyProposal(state, proposal, {
    newId: () => `preview-${++counter}`,
    today: now.toISOString().slice(0, 10),
  });
  const cvBefore = state.cvs.find((c) => c.id === proposal.cvId);
  const cvAfter = after.cvs.find((c) => c.id === proposal.cvId);
  if (!cvBefore || !cvAfter) throw new Error(`CV inconnu : ${proposal.cvId}`);

  const parts = partsOf(proposal.body);
  const first = parts.find((p) => p.type !== 'layout') ?? parts[0];
  const result: ProposalPreview = {
    target: first ? partTarget(first, cvBefore, after) : '',
    diffs: parts.flatMap((p) => partDiffs(p, state, after, proposal.cvId)),
    wordsBefore: countPrintedWords(cvBefore, state.library, vars),
    wordsAfter: countPrintedWords(cvAfter, after.library, vars),
  };

  if (offer) {
    const run = (cv: Cv, s: AssistantState) =>
      scoreCv({ cv, library: s.library, offer, vars, overflowsOnePage: false, now });
    const b = run(cvBefore, state);
    const a = run(cvAfter, after);
    const codes = (r: typeof b) => r.issues.map((i) => i.code);
    const bc = codes(b);
    const ac = codes(a);
    result.score = {
      before: b.score,
      after: a.score,
      addedIssues: ac.filter((c) => !bc.includes(c)),
      removedIssues: bc.filter((c) => !ac.includes(c)),
    };
  }
  return result;
}
