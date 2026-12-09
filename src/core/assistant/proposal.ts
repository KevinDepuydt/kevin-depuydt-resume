import type { Cv, CvSection, Entry, EntryKind, Lang, Library, Localized, TextFields, Variant } from 'core/model';
import { hashString, variantHash } from 'core/patch';
import { appendToDossier } from 'core/assistant/dossier';
import { normalize } from 'core/ats/text';

export type DossierSection =
  | 'Contexte'
  | 'Rôle et périmètre'
  | 'Projets'
  | 'Technologies et méthodes'
  | 'Réalisations chiffrées'
  | 'À ne pas dire';

export type LayoutOp =
  | { op: 'remove'; entryId: string }
  | { op: 'add'; entryId: string; variantId: string; position?: number }
  | { op: 'moveItem'; entryId: string; toIndex: number }
  | { op: 'moveSection'; kind: EntryKind; toIndex: number };

export type ProposalPart =
  | { type: 'headline'; content: Localized<{ title: string; introduction: string }> }
  | { type: 'entryVariant'; entryId: string; content: Localized<TextFields>; position?: number }
  | { type: 'dossier'; entryId: string; section: DossierSection; text: string }
  | { type: 'layout'; ops: LayoutOp[] }
  | {
      type: 'newEntry';
      kind: EntryKind;
      facts: Record<string, string>;
      content: Localized<TextFields>;
      addToCv: boolean;
      position?: number;
      /** Markdown dossier of the new entry (experience and education only). */
      dossier?: string;
    };

export type ProposalBody = ProposalPart | { type: 'group'; parts: ProposalPart[] };

export interface Proposal {
  id: string;
  cvId: string;
  createdAt: string;
  rationale: string; // one sentence
  usesChatFacts: boolean;
  alternativeGroup?: string; // proposals sharing it are alternatives: applying one marks the others "notChosen"
  body: ProposalBody;
  fingerprints: Record<string, string>;
}

export interface AssistantState {
  library: Library;
  cvs: Cv[];
}

/** A variant updated in place; key: `headline/<variantId>` or `<entryId>/<variantId>`. */
export interface Replaced {
  key: string;
  previous: Variant;
}

const DOSSIER_KINDS: readonly EntryKind[] = ['experience', 'education'];
const ENTRY_KINDS: readonly EntryKind[] = ['experience', 'skill', 'softSkill', 'education', 'language', 'hobby', 'reference'];
/** Text fields a new entry must fill (FR and EN), by kind; a reference also needs `facts.name`. */
const REQUIRED_FIELDS: Record<EntryKind, string[]> = {
  experience: ['title', 'date'],
  education: ['diploma'],
  skill: ['label'],
  softSkill: ['label'],
  language: ['label'],
  hobby: ['label'],
  reference: ['job'],
};
const CHAT_FACTS_ERROR = 'Un fait donné dans la discussion doit être consigné dans le dossier (proposition groupée)';

const partsOf = (body: ProposalBody): ProposalPart[] => (body.type === 'group' ? body.parts : [body]);

function selectedVariantId(cv: Cv, entryId: string): string | undefined {
  for (const section of cv.sections) {
    const item = section.items.find((i) => i.entryId === entryId);
    if (item) return item.variantId;
  }
  return undefined;
}

/** Fingerprint of a headline or entry with no selected variant (keys `headline/`, `<entryId>/`), or of a new entry with no duplicate. */
const ABSENT = 'absent';

const asText = (value: string | string[] | undefined): string => (Array.isArray(value) ? value.join(' ') : value ?? '');

/**
 * Normalized identity of an entry, from its facts and the FR text of one variant:
 * experience title + company + date, education diploma + school, reference name, otherwise the label.
 */
function entryKey(kind: EntryKind, facts: Record<string, string>, fr: TextFields | undefined): string {
  const n = (value: string | string[] | undefined) => normalize(asText(value));
  switch (kind) {
    case 'experience':
      return [n(fr?.title), n(facts.company), n(fr?.date)].join('|');
    case 'education':
      return [n(fr?.diploma), n(facts.school)].join('|');
    case 'reference':
      return n(facts.name);
    default:
      return n(fr?.label);
  }
}

/** Id of an existing entry of the same kind with the same key (on any of its variants), if any. */
function duplicateOf(library: Library, kind: EntryKind, key: string): string | undefined {
  return library.entries.find((e) => e.kind === kind && e.variants.some((v) => entryKey(kind, e.facts, v.content.fr) === key))?.id;
}

type NewEntryPart = Extract<ProposalPart, { type: 'newEntry' }>;
const newEntryKey = (part: NewEntryPart) => entryKey(part.kind, part.facts, part.content.fr);
const hasDossier = (part: ProposalPart) =>
  part.type === 'dossier' || (part.type === 'newEntry' && (part.dossier ?? '').trim() !== '');

/**
 * Fingerprints of the data the body reads or modifies: selected variants, dossiers, CV layout.
 * A headline or entry with no selected variant is recorded as absent, so the proposal becomes stale once one is selected.
 */
export function fingerprintsFor(body: ProposalBody, cv: Cv, state: AssistantState): Record<string, string> {
  const result: Record<string, string> = {};
  const { library } = state;
  for (const part of partsOf(body)) {
    switch (part.type) {
      case 'headline': {
        const variant = library.profile.headlines.find((v) => v.id === cv.headlineVariantId);
        if (variant) result[`headline/${variant.id}`] = variantHash(variant);
        else result['headline/'] = ABSENT;
        break;
      }
      case 'entryVariant': {
        const variantId = selectedVariantId(cv, part.entryId);
        const entry = library.entries.find((e) => e.id === part.entryId);
        const variant = entry?.variants.find((v) => v.id === variantId);
        if (variant) result[`${part.entryId}/${variant.id}`] = variantHash(variant);
        else result[`${part.entryId}/`] = ABSENT;
        break;
      }
      case 'dossier': {
        const entry = library.entries.find((e) => e.id === part.entryId);
        if (entry) result[`dossier/${entry.id}`] = hashString(entry.dossier ?? '');
        break;
      }
      case 'layout':
        result[`layout/${cv.id}`] = hashString(JSON.stringify(cv.sections));
        break;
      case 'newEntry': {
        const key = newEntryKey(part);
        result[`new/${part.kind}/${key}`] = duplicateOf(library, part.kind, key) ?? ABSENT;
        break;
      }
    }
  }
  return result;
}

/** Fingerprint keys whose data changed (or is no longer selected) since the proposal was made. */
export function staleKeys(proposal: Proposal, state: AssistantState): string[] {
  const cv = state.cvs.find((c) => c.id === proposal.cvId);
  const current = cv ? fingerprintsFor(proposal.body, cv, state) : {};
  return Object.entries(proposal.fingerprints)
    .filter(([key, hash]) => current[key] !== hash)
    .map(([key]) => key);
}

const isEmptyValue = (value: string | string[]) =>
  Array.isArray(value) ? value.every((v) => v.trim() === '') : value.trim() === '';

export type ContentIssue =
  | { type: 'fieldsDiffer'; fr: string[]; en: string[] }
  | { type: 'empty'; langs: Lang[] };

/** Why a bilingual text is unusable (FR and EN fields differ, or every field of a language is empty), or null. */
export function contentIssue(content: Localized<TextFields>): ContentIssue | null {
  const frKeys = Object.keys(content.fr ?? {}).sort();
  const enKeys = Object.keys(content.en ?? {}).sort();
  if (frKeys.join('\n') !== enKeys.join('\n')) return { type: 'fieldsDiffer', fr: frKeys, en: enKeys };
  const empty = (['fr', 'en'] as const).filter((lang) => Object.values(content[lang] ?? {}).every(isEmptyValue));
  return empty.length ? { type: 'empty', langs: empty } : null;
}

function checkContent(content: Localized<TextFields>, label: string): string[] {
  const issue = contentIssue(content);
  if (!issue) return [];
  if (issue.type === 'fieldsDiffer') {
    return [`${label} : les champs FR (${issue.fr.join(', ')}) et EN (${issue.en.join(', ')}) diffèrent`];
  }
  return [`${label} : texte vide (${issue.langs.map((l) => l.toUpperCase()).join(', ')})`];
}

function checkNewEntry(part: NewEntryPart, library: Library, seen: Set<string>): string[] {
  if (!ENTRY_KINDS.includes(part.kind)) return [`Type d'entrée inconnu : ${String(part.kind)}`];
  const label = `Nouvelle entrée (${part.kind})`;
  const errors = checkContent(part.content, label);
  if (errors.length) return errors;
  const missing = REQUIRED_FIELDS[part.kind].filter((field) =>
    (['fr', 'en'] as const).some((lang) => isEmptyValue(part.content[lang]?.[field] ?? '')),
  );
  if (part.kind === 'reference' && !part.facts.name?.trim()) missing.push('facts.name');
  if (missing.length) return [`${label} : champ obligatoire manquant : ${missing.join(', ')}`];
  if (part.dossier !== undefined && !DOSSIER_KINDS.includes(part.kind)) {
    return ["Un dossier n'est possible que pour une expérience ou une formation"];
  }
  const key = newEntryKey(part);
  const duplicate = duplicateOf(library, part.kind, key);
  if (duplicate) return [`Cette entrée existe déjà (${duplicate}) : proposez une variante ou un ajout au CV`];
  if (seen.has(`${part.kind}/${key}`)) return [`${label} : proposée deux fois dans la même proposition`];
  seen.add(`${part.kind}/${key}`);
  return [];
}

function insertAt<T>(list: T[], item: T, position: number | undefined) {
  const index = position === undefined ? list.length : Math.max(0, Math.min(position, list.length));
  list.splice(index, 0, item);
}

function moveTo<T>(list: T[], from: number, toIndex: number) {
  const [item] = list.splice(from, 1);
  insertAt(list, item, toIndex);
}

function sectionFor(sections: CvSection[], kind: EntryKind): CvSection {
  let section = sections.find((s) => s.kind === kind);
  if (!section) {
    section = { kind, items: [] };
    sections.push(section);
  }
  return section;
}

function removeItem(sections: CvSection[], entryId: string): boolean {
  for (const section of sections) {
    const index = section.items.findIndex((i) => i.entryId === entryId);
    if (index !== -1) {
      section.items.splice(index, 1);
      return true;
    }
  }
  return false;
}

/** Applies one layout op to `sections` (mutated). Returns a French error, or null. */
function applyLayoutOp(sections: CvSection[], op: LayoutOp, library: Library): string | null {
  switch (op.op) {
    case 'remove':
      return removeItem(sections, op.entryId) ? null : `Disposition : l'entrée ${op.entryId} n'est pas dans le CV`;
    case 'add': {
      const entry = library.entries.find((e) => e.id === op.entryId);
      if (!entry) return `Entrée inconnue : ${op.entryId}`;
      if (!entry.variants.some((v) => v.id === op.variantId)) {
        return `Disposition : la variante ${op.variantId} n'appartient pas à l'entrée ${op.entryId}`;
      }
      removeItem(sections, op.entryId);
      insertAt(sectionFor(sections, entry.kind).items, { entryId: op.entryId, variantId: op.variantId }, op.position);
      return null;
    }
    case 'moveItem': {
      for (const section of sections) {
        const index = section.items.findIndex((i) => i.entryId === op.entryId);
        if (index !== -1) {
          moveTo(section.items, index, op.toIndex);
          return null;
        }
      }
      return `Disposition : l'entrée ${op.entryId} n'est pas dans le CV`;
    }
    case 'moveSection': {
      const index = sections.findIndex((s) => s.kind === op.kind);
      if (index === -1) return `Disposition : la section ${op.kind} n'est pas dans le CV`;
      moveTo(sections, index, op.toIndex);
      return null;
    }
  }
}

/** French error messages; [] when the proposal can be applied. */
export function validateProposal(proposal: Omit<Proposal, 'fingerprints'>, state: AssistantState): string[] {
  const cv = state.cvs.find((c) => c.id === proposal.cvId);
  if (!cv) return [`CV inconnu : ${proposal.cvId}`];
  const { library } = state;
  const errors: string[] = [];
  const parts = partsOf(proposal.body);
  const createsEntries = parts.some((p) => p.type === 'newEntry');
  const newEntries = new Set<string>();

  if (proposal.body.type === 'group' && parts.length === 0) errors.push('Proposition groupée vide');
  // A chat fact is recorded by a dossier part next to the text, or by the dossier of a new entry.
  const recordsFacts = parts.some((p) => p.type === 'newEntry' && hasDossier(p)) || (proposal.body.type === 'group' && parts.some(hasDossier));
  if (proposal.usesChatFacts && !recordsFacts) {
    errors.push(CHAT_FACTS_ERROR);
  }

  for (const part of parts) {
    switch (part.type) {
      case 'headline':
        errors.push(...checkContent(part.content, 'Accroche'));
        break;
      case 'entryVariant': {
        if (!library.entries.some((e) => e.id === part.entryId)) {
          errors.push(`Entrée inconnue : ${part.entryId}`);
          break;
        }
        errors.push(...checkContent(part.content, `Variante de ${part.entryId}`));
        break;
      }
      case 'dossier': {
        const entry = library.entries.find((e) => e.id === part.entryId);
        if (!entry) {
          // The new entry's id is only known once applied: a dossier part cannot target it.
          const hint = createsEntries ? ' (un ajout au dossier doit viser une entrée existante)' : '';
          errors.push(`Entrée inconnue : ${part.entryId}${hint}`);
          break;
        }
        if (!DOSSIER_KINDS.includes(entry.kind)) {
          errors.push(`Dossier : seules les expériences et formations en ont un (${part.entryId} est de type ${entry.kind})`);
        }
        if (part.text.trim() === '') errors.push(`Dossier de ${part.entryId} : texte vide`);
        break;
      }
      case 'layout': {
        const sections = structuredClone(cv.sections);
        for (const op of part.ops) {
          const error = applyLayoutOp(sections, op, library);
          if (error) errors.push(error);
        }
        break;
      }
      case 'newEntry':
        errors.push(...checkNewEntry(part, library, newEntries));
        break;
      default:
        errors.push(`Type de proposition inconnu : ${(part as { type: string }).type}`);
    }
  }
  return errors;
}

/** Deep copy of the state; the photo Blob (immutable) is shared rather than cloned. */
function cloneState(state: AssistantState): AssistantState {
  const { photo, ...profile } = state.library.profile;
  const copy: AssistantState = structuredClone({ library: { ...state.library, profile }, cvs: state.cvs });
  if (photo) copy.library.profile.photo = photo;
  return copy;
}

/** Applies the proposal to a copy of the state; the given state is left untouched. */
export function applyProposal(
  state: AssistantState,
  proposal: Proposal,
  opts: { newId: () => string; today: string },
): { state: AssistantState; replaced: Replaced[] } {
  const next = cloneState(state);
  const cv = next.cvs.find((c) => c.id === proposal.cvId);
  if (!cv) throw new Error(`CV inconnu : ${proposal.cvId}`);
  const { library } = next;
  const replaced: Replaced[] = [];
  const otherCvs = next.cvs.filter((c) => c.id !== cv.id);
  const newVariant = (content: Localized<TextFields>): Variant => ({
    id: opts.newId(),
    name: `${cv.name} · ${opts.today}`,
    cvId: cv.id,
    content: structuredClone(content),
  });

  for (const part of partsOf(proposal.body)) {
    switch (part.type) {
      case 'headline': {
        const headlines = library.profile.headlines;
        const index = headlines.findIndex((v) => v.id === cv.headlineVariantId);
        const selected = headlines[index];
        if (selected?.cvId === cv.id && !otherCvs.some((c) => c.headlineVariantId === selected.id)) {
          replaced.push({ key: `headline/${selected.id}`, previous: structuredClone(selected) });
          headlines[index] = { ...selected, content: structuredClone(part.content) };
        } else {
          const variant = newVariant(part.content);
          headlines.push(variant);
          cv.headlineVariantId = variant.id;
        }
        break;
      }
      case 'entryVariant': {
        const entry = library.entries.find((e) => e.id === part.entryId);
        if (!entry) throw new Error(`Entrée inconnue : ${part.entryId}`);
        const item = cv.sections.flatMap((s) => s.items).find((i) => i.entryId === entry.id);
        const index = item ? entry.variants.findIndex((v) => v.id === item.variantId) : -1;
        const selected = entry.variants[index];
        const shared = (variantId: string) => otherCvs.some((c) => selectedVariantId(c, entry.id) === variantId);
        if (item && selected?.cvId === cv.id && !shared(selected.id)) {
          replaced.push({ key: `${entry.id}/${selected.id}`, previous: structuredClone(selected) });
          entry.variants[index] = { ...selected, content: structuredClone(part.content) };
        } else {
          const variant = newVariant(part.content);
          entry.variants.push(variant);
          if (item) item.variantId = variant.id;
          else insertAt(sectionFor(cv.sections, entry.kind).items, { entryId: entry.id, variantId: variant.id }, part.position);
        }
        break;
      }
      case 'dossier': {
        const entry = library.entries.find((e) => e.id === part.entryId);
        if (!entry) throw new Error(`Entrée inconnue : ${part.entryId}`);
        entry.dossier = appendToDossier(entry.dossier, part.section, part.text);
        break;
      }
      case 'layout':
        for (const op of part.ops) {
          const error = applyLayoutOp(cv.sections, op, library);
          if (error) throw new Error(error);
        }
        break;
      case 'newEntry': {
        const entry: Entry = { id: opts.newId(), kind: part.kind, facts: { ...part.facts }, variants: [newVariant(part.content)] };
        if (part.dossier?.trim()) entry.dossier = part.dossier;
        library.entries.push(entry);
        if (part.addToCv) {
          insertAt(sectionFor(cv.sections, entry.kind).items, { entryId: entry.id, variantId: entry.variants[0].id }, part.position);
        }
        break;
      }
    }
  }
  return { state: next, replaced };
}
