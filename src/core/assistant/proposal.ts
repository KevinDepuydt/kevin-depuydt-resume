import type { Cv, CvSection, EntryKind, Library, Localized, TextFields, Variant } from 'core/model';
import { hashString, variantHash } from 'core/patch';
import { appendToDossier } from 'core/assistant/dossier';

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
  | { type: 'layout'; ops: LayoutOp[] };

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
const CHAT_FACTS_ERROR = 'Un fait donné dans la discussion doit être consigné dans le dossier (proposition groupée)';

const partsOf = (body: ProposalBody): ProposalPart[] => (body.type === 'group' ? body.parts : [body]);

function selectedVariantId(cv: Cv, entryId: string): string | undefined {
  for (const section of cv.sections) {
    const item = section.items.find((i) => i.entryId === entryId);
    if (item) return item.variantId;
  }
  return undefined;
}

/** Fingerprint of a headline or entry with no selected variant (keys `headline/`, `<entryId>/`). */
const ABSENT = 'absent';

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

function checkContent(content: Localized<TextFields>, label: string): string[] {
  const frKeys = Object.keys(content.fr ?? {}).sort();
  const enKeys = Object.keys(content.en ?? {}).sort();
  if (frKeys.join('\n') !== enKeys.join('\n')) {
    return [`${label} : les champs FR (${frKeys.join(', ')}) et EN (${enKeys.join(', ')}) diffèrent`];
  }
  const empty = (['fr', 'en'] as const).filter((lang) => Object.values(content[lang]).every(isEmptyValue));
  return empty.length ? [`${label} : texte vide (${empty.map((l) => l.toUpperCase()).join(', ')})`] : [];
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

  if (proposal.body.type === 'group' && parts.length === 0) errors.push('Proposition groupée vide');
  if (proposal.usesChatFacts && !(proposal.body.type === 'group' && parts.some((p) => p.type === 'dossier'))) {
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
          errors.push(`Entrée inconnue : ${part.entryId}`);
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
    }
  }
  return { state: next, replaced };
}
