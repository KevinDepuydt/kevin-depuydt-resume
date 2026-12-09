import seed from 'data/seed.json';
import { newId } from 'core/ids';
import { ExchangeError, parse, serialize } from 'core/exchange';
import { applyPatch, validatePatch, type CvPatch } from 'core/patch';
import { applyProposal, fingerprintsFor, staleKeys, validateProposal, type AssistantState, type Proposal, type ProposalPart, type Replaced } from 'core/assistant/proposal';
import type { ChatMessage, Conversation } from 'core/assistant/conversation';
import { variantHash } from 'core/patch';
import type { Cv, Entry, JobOffer, Library, Profile, Variant } from 'core/model';
import { db } from 'db/db';

const PROFILE_ID = 'me';

export async function ensureSeeded(photo?: Blob): Promise<void> {
  if ((await db.profile.count()) > 0) return;
  const { library, cvs, offers } = await parse(JSON.stringify(seed));
  const profile = photo ? { ...library.profile, photo } : library.profile;
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers], async () => {
    if ((await db.profile.count()) > 0) return;
    await db.profile.put({ id: PROFILE_ID, ...profile });
    await db.entries.bulkPut(library.entries);
    await db.cvs.bulkPut(cvs);
    await db.offers.bulkPut(offers);
  });
}

export async function getLibrary(): Promise<Library> {
  const row = await db.profile.get(PROFILE_ID);
  if (!row) throw new Error('Library not initialised: call ensureSeeded() first');
  const { id: _id, ...profile } = row;
  return { profile, entries: await db.entries.toArray() };
}

export async function saveProfile(profile: Profile): Promise<void> {
  await db.profile.put({ ...profile, id: PROFILE_ID });
}

/** Reads the profile, applies `fn` and writes the result in one transaction, so concurrent edits are kept. */
export async function updateProfile(fn: (profile: Profile) => Profile): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const row = await db.profile.get(PROFILE_ID);
    if (!row) throw new Error('Library not initialised: call ensureSeeded() first');
    const { id: _id, ...profile } = row;
    await db.profile.put({ ...fn(profile), id: PROFILE_ID });
  });
}

export async function saveEntry(entry: Entry): Promise<void> {
  await db.entries.put(entry);
}

/** Reads the entry, applies `fn` and writes the result in one transaction, so concurrent edits are kept. */
export async function updateEntry(id: string, fn: (entry: Entry) => Entry): Promise<void> {
  await db.transaction('rw', db.entries, async () => {
    const entry = await db.entries.get(id);
    if (!entry) throw new Error(`Entry not found: ${id}`);
    await db.entries.put({ ...fn(entry), id });
  });
}

export async function deleteEntry(id: string): Promise<void> {
  await db.transaction('rw', [db.entries, db.cvs], async () => {
    await db.entries.delete(id);
    const cvs = await db.cvs.toArray();
    for (const cv of cvs) {
      if (!cv.sections.some((s) => s.items.some((i) => i.entryId === id))) continue;
      await db.cvs.put({
        ...cv,
        sections: cv.sections.map((s) => ({ ...s, items: s.items.filter((i) => i.entryId !== id) })),
        updatedAt: new Date().toISOString(),
      });
    }
  });
}

export async function deleteVariant(entryId: string, variantId: string): Promise<void> {
  await db.transaction('rw', [db.entries, db.cvs], async () => {
    const entry = await db.entries.get(entryId);
    if (!entry) throw new Error(`Entry not found: ${entryId}`);
    const remaining = entry.variants.filter((v) => v.id !== variantId);
    if (remaining.length === entry.variants.length) throw new Error(`Variant not found: ${variantId}`);
    if (remaining.length === 0) throw new Error('Cannot delete the last variant of an entry');
    await db.entries.put({ ...entry, variants: remaining });
    const fallback = remaining[0].id;
    const cvs = await db.cvs.toArray();
    for (const cv of cvs) {
      if (!cv.sections.some((s) => s.items.some((i) => i.entryId === entryId && i.variantId === variantId))) continue;
      await db.cvs.put({
        ...cv,
        sections: cv.sections.map((s) => ({
          ...s,
          items: s.items.map((i) =>
            i.entryId === entryId && i.variantId === variantId ? { ...i, variantId: fallback } : i,
          ),
        })),
        updatedAt: new Date().toISOString(),
      });
    }
  });
}

export function listCvs(): Promise<Cv[]> {
  return db.cvs.orderBy('updatedAt').reverse().toArray();
}

export function getCv(id: string): Promise<Cv | undefined> {
  return db.cvs.get(id);
}

export async function saveCv(cv: Cv): Promise<void> {
  await db.cvs.put({ ...cv, updatedAt: new Date().toISOString() });
}

/** Reads the CV, applies `fn` and writes the result (with a new updatedAt) in one transaction. */
export async function updateCv(id: string, fn: (cv: Cv) => Cv): Promise<void> {
  await db.transaction('rw', db.cvs, async () => {
    const cv = await db.cvs.get(id);
    if (!cv) throw new Error(`CV not found: ${id}`);
    await db.cvs.put({ ...fn(cv), id, updatedAt: new Date().toISOString() });
  });
}

export async function duplicateCv(id: string, name: string): Promise<Cv> {
  const source = await db.cvs.get(id);
  if (!source) throw new Error(`CV not found: ${id}`);
  const copy: Cv = {
    ...structuredClone(source),
    id: newId(),
    name,
    updatedAt: new Date().toISOString(),
  };
  await db.cvs.put(copy);
  return copy;
}

/** Drops the variants written for `cvId` that `isUsed` rejects (keeping at least one), and detaches the kept ones. */
function cleanVariants(variants: Variant[], cvId: string, isUsed: (variantId: string) => boolean): Variant[] {
  const kept = variants.filter((v) => v.cvId !== cvId || isUsed(v.id));
  const result = kept.length > 0 ? kept : variants.slice(0, 1);
  return result.map(({ cvId: owner, ...v }) => (owner === cvId ? v : { ...v, ...(owner ? { cvId: owner } : {}) }));
}

/** Deletes the CV and its conversations, and the variants written for it that no other CV selects. */
export async function deleteCv(id: string): Promise<void> {
  await db.transaction('rw', [db.cvs, db.entries, db.profile, db.conversations], async () => {
    await db.cvs.delete(id);
    await db.conversations.where('cvId').equals(id).delete();
    const others = await db.cvs.toArray();
    for (const entry of await db.entries.toArray()) {
      if (!entry.variants.some((v) => v.cvId === id)) continue;
      const isUsed = (variantId: string) =>
        others.some((c) => c.sections.some((s) => s.items.some((i) => i.entryId === entry.id && i.variantId === variantId)));
      await db.entries.put({ ...entry, variants: cleanVariants(entry.variants, id, isUsed) });
    }
    const row = await db.profile.get(PROFILE_ID);
    if (row?.headlines.some((v) => v.cvId === id)) {
      const isUsed = (variantId: string) => others.some((c) => c.headlineVariantId === variantId);
      await db.profile.put({ ...row, headlines: cleanVariants(row.headlines, id, isUsed) });
    }
  });
}

export function listOffers(): Promise<JobOffer[]> {
  return db.offers.toArray();
}

export async function saveOffer(offer: JobOffer): Promise<void> {
  await db.offers.put(offer);
}

/** Applies a partial change to an offer in one write, so concurrent edits to other fields are kept. */
export async function updateOffer(id: string, changes: Partial<Omit<JobOffer, 'id'>>): Promise<void> {
  await db.offers.update(id, changes);
}

/** Reads the offer, applies `fn` and writes the result in one transaction, so concurrent edits are kept. */
export async function modifyOffer(id: string, fn: (offer: JobOffer) => JobOffer): Promise<void> {
  await db.transaction('rw', db.offers, async () => {
    const offer = await db.offers.get(id);
    if (!offer) throw new Error(`Offer not found: ${id}`);
    await db.offers.put({ ...fn(offer), id });
  });
}

export function getOffer(id: string): Promise<JobOffer | undefined> {
  return db.offers.get(id);
}

export async function deleteOffer(id: string): Promise<void> {
  await db.transaction('rw', [db.offers, db.cvs], async () => {
    await db.offers.delete(id);
    const linked = await db.cvs.filter((cv) => cv.offerId === id).toArray();
    for (const cv of linked) {
      const { offerId: _offerId, ...rest } = cv;
      await db.cvs.put({ ...rest, updatedAt: new Date().toISOString() });
    }
  });
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

export async function exportAll(): Promise<string> {
  return serialize({ library: await getLibrary(), cvs: await db.cvs.toArray(), offers: await db.offers.toArray() });
}

export async function importAll(json: string): Promise<void> {
  const { library, cvs, offers } = await parse(json);
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers, db.conversations], async () => {
    await Promise.all([db.profile.clear(), db.entries.clear(), db.cvs.clear(), db.offers.clear()]);
    await db.profile.put({ ...library.profile, id: PROFILE_ID });
    await db.entries.bulkPut(library.entries);
    await db.cvs.bulkPut(cvs);
    await db.offers.bulkPut(offers);
    // Conversations are not exported: keep only those of the imported CVs.
    const imported = new Set(cvs.map((c) => c.id));
    await db.conversations.filter((c) => !imported.has(c.cvId)).delete();
  });
}

/** Merges an agent patch into the db in one transaction, re-validating against the current state. */
export async function importPatch(patch: CvPatch): Promise<void> {
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers], () => mergePatch(patch));
}

/** Merges a generated patch and opens the new CV's discussion with the agent note, in one transaction. */
export async function importPatchWithNote(patch: CvPatch): Promise<void> {
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers, db.conversations], async () => {
    await mergePatch(patch);
    const cvId = patch.cvs[0]?.id;
    if (cvId && patch.note.trim()) {
      await appendMessages(cvId, [{ id: newId(), role: 'assistant', text: patch.note, createdAt: new Date().toISOString() }]);
    }
  });
}

/** Validates a patch against the current db state and writes it; runs inside the caller's transaction. */
async function mergePatch(patch: CvPatch): Promise<void> {
  const row = await db.profile.get(PROFILE_ID);
  if (!row) throw new Error('Library not initialised: call ensureSeeded() first');
  const { id: _id, ...profile } = row;
  const library: Library = { profile, entries: await db.entries.toArray() };
  const cvs = await db.cvs.toArray();
  const offers = await db.offers.toArray();
  const { errors } = validatePatch(patch, { library, cvs, offers });
  if (errors.length > 0) throw new ExchangeError(errors.join(' ; '));
  const next = applyPatch({ library, cvs }, patch);
  await db.profile.put({ ...next.library.profile, id: PROFILE_ID });
  const changed = next.library.entries.filter((entry, i) => entry !== library.entries[i]);
  await db.entries.bulkPut(changed);
  const knownCvs = new Set(cvs.map((c) => c.id));
  await db.cvs.bulkPut(next.cvs.filter((c) => !knownCvs.has(c.id)));
}

const STALE_ERROR = 'Les données ont changé depuis cette proposition';
const todayIso = () => new Date().toISOString().slice(0, 10);

export function getActiveConversation(cvId: string): Promise<Conversation | undefined> {
  return db.conversations.where('cvId').equals(cvId).filter((c) => !c.archivedAt).first();
}

export async function appendMessages(cvId: string, messages: ChatMessage[]): Promise<void> {
  await db.transaction('rw', db.conversations, async () => {
    const active = await getActiveConversation(cvId);
    if (active) await db.conversations.put({ ...active, messages: [...active.messages, ...messages] });
    else await db.conversations.put({ id: newId(), cvId, createdAt: new Date().toISOString(), messages });
  });
}

export async function startNewConversation(cvId: string): Promise<void> {
  await db.transaction('rw', db.conversations, async () => {
    const now = new Date().toISOString();
    const active = await getActiveConversation(cvId);
    if (active) await db.conversations.put({ ...active, archivedAt: now });
    await db.conversations.put({ id: newId(), cvId, createdAt: now, messages: [] });
  });
}

type ProposalMessage = Extract<ChatMessage, { role: 'proposal' }>;

async function findProposalMessage(cvId: string, messageId: string): Promise<{ conversation: Conversation; message: ProposalMessage }> {
  const conversations = await db.conversations.where('cvId').equals(cvId).toArray();
  for (const conversation of conversations) {
    const message = conversation.messages.find((m) => m.id === messageId);
    if (message?.role === 'proposal') return { conversation, message };
  }
  throw new Error(`Proposition introuvable : ${messageId}`);
}

export async function setProposalStatus(cvId: string, messageId: string, status: 'ignored'): Promise<void> {
  await db.transaction('rw', db.conversations, async () => {
    const { conversation } = await findProposalMessage(cvId, messageId);
    await db.conversations.put({
      ...conversation,
      messages: conversation.messages.map((m) => (m.id === messageId && m.role === 'proposal' ? { ...m, status } : m)),
    });
  });
}

/** Replaces the text of a dossier part of a pending proposal (the user edits it before applying). */
export async function updateProposalDossierText(cvId: string, messageId: string, partIndex: number, text: string): Promise<void> {
  await db.transaction('rw', db.conversations, async () => {
    const { conversation, message } = await findProposalMessage(cvId, messageId);
    if (message.status !== 'pending') throw new Error('Proposition déjà traitée');
    const { body } = message.proposal;
    const parts = body.type === 'group' ? body.parts : [body];
    const part = parts[partIndex];
    if (part?.type !== 'dossier') throw new Error('Cette partie de la proposition n\'est pas un dossier');
    const nextParts = parts.map((p, i) => (i === partIndex ? { ...part, text } : p));
    const nextBody: Proposal['body'] = body.type === 'group' ? { ...body, parts: nextParts } : nextParts[0];
    await db.conversations.put({
      ...conversation,
      messages: conversation.messages.map((m) =>
        m.id === messageId && m.role === 'proposal' ? { ...m, proposal: { ...m.proposal, body: nextBody } } : m,
      ),
    });
  });
}

async function readAssistantState(): Promise<AssistantState> {
  const row = await db.profile.get(PROFILE_ID);
  if (!row) throw new Error('Library not initialised: call ensureSeeded() first');
  const { id: _id, ...profile } = row;
  return { library: { profile, entries: await db.entries.toArray() }, cvs: await db.cvs.toArray() };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Writes what differs between two states (profile, entries, CVs), CVs with a new updatedAt. */
async function writeState(before: AssistantState, after: AssistantState): Promise<void> {
  if (!same(before.library.profile.headlines, after.library.profile.headlines)) {
    await db.profile.put({ ...after.library.profile, id: PROFILE_ID });
  }
  const oldEntries = new Map(before.library.entries.map((e) => [e.id, e]));
  await db.entries.bulkPut(after.library.entries.filter((e) => !same(e, oldEntries.get(e.id))));
  const oldCvs = new Map(before.cvs.map((c) => [c.id, c]));
  const now = new Date().toISOString();
  await db.cvs.bulkPut(after.cvs.filter((c) => !same(c, oldCvs.get(c.id))).map((c) => ({ ...c, updatedAt: now })));
}

function setStatuses(
  conversation: Conversation,
  update: (m: ProposalMessage) => ProposalMessage,
): Conversation {
  return { ...conversation, messages: conversation.messages.map((m) => (m.role === 'proposal' ? update(m) : m)) };
}

/** Applies a pending proposal in one transaction; rejects, writing nothing, when it was already handled or its data changed. */
export async function applyProposalMessage(cvId: string, messageId: string): Promise<void> {
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.conversations], async () => {
    const { conversation, message } = await findProposalMessage(cvId, messageId);
    if (message.status !== 'pending') throw new Error('Cette proposition a déjà été traitée');
    const state = await readAssistantState();
    const { proposal } = message;
    if (staleKeys(proposal, state).length > 0) throw new Error(STALE_ERROR);
    const errors = validateProposal(proposal, state);
    if (errors.length > 0) throw new Error(errors.join(' ; '));
    const { state: next, replaced } = applyProposal(state, proposal, { newId, today: todayIso() });
    await writeState(state, next);
    await db.conversations.put(
      setStatuses(conversation, (m) => {
        if (m.id === messageId) return { ...m, status: 'applied', replaced };
        const group = proposal.alternativeGroup;
        return group && m.proposal.alternativeGroup === group && m.status === 'pending' ? { ...m, status: 'notChosen' } : m;
      }),
    );
  });
}

/** Restores the variants an applied proposal updated in place; rejects if one changed since. */
export async function revertProposalMessage(cvId: string, messageId: string): Promise<void> {
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.conversations], async () => {
    const { conversation, message } = await findProposalMessage(cvId, messageId);
    const replaced = message.replaced ?? [];
    if (message.status !== 'applied' || replaced.length === 0) throw new Error('Rien à annuler pour cette proposition');
    const state = await readAssistantState();
    const cv = state.cvs.find((c) => c.id === cvId);
    if (!cv) throw new Error(STALE_ERROR);

    const parts = replaced.map((r): ProposalPart => {
      const content = r.previous.content;
      if (r.key.startsWith('headline/')) return { type: 'headline', content: content as never };
      return { type: 'entryVariant', entryId: r.key.slice(0, r.key.indexOf('/')), content };
    });
    const body: Proposal['body'] = { type: 'group', parts };
    const inverse: Proposal = {
      ...message.proposal,
      id: newId(),
      usesChatFacts: false,
      alternativeGroup: undefined,
      rationale: 'Annulation',
      body,
      fingerprints: fingerprintsFor(body, cv, state),
    };
    // The variants must still hold exactly what the apply wrote.
    const written = writtenHashes(message.proposal, replaced);
    for (const { key } of replaced) if (inverse.fingerprints[key] !== written[key]) throw new Error(STALE_ERROR);
    if (staleKeys(inverse, state).length > 0) throw new Error(STALE_ERROR);
    const errors = validateProposal(inverse, state);
    if (errors.length > 0) throw new Error(errors.join(' ; '));
    const { state: next, replaced: restored } = applyProposal(state, inverse, { newId, today: todayIso() });
    if (restored.length !== replaced.length) throw new Error(STALE_ERROR);
    await writeState(state, next);
    await db.conversations.put(setStatuses(conversation, (m) => (m.id === messageId ? { ...m, status: 'reverted' } : m)));
  });
}

/** Hash of each replaced variant as the apply wrote it (previous variant with the proposed content). */
function writtenHashes(proposal: Proposal, replaced: Replaced[]): Record<string, string> {
  const parts = proposal.body.type === 'group' ? proposal.body.parts : [proposal.body];
  const result: Record<string, string> = {};
  for (const { key, previous } of replaced) {
    const part = parts.find((p) =>
      key.startsWith('headline/') ? p.type === 'headline' : p.type === 'entryVariant' && key.startsWith(`${p.entryId}/`),
    );
    if (part && (part.type === 'headline' || part.type === 'entryVariant')) {
      result[key] = variantHash({ ...previous, content: part.content });
    }
  }
  return result;
}
