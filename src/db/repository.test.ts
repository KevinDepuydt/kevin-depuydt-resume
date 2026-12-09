import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newId } from 'core/ids';
import { ExchangeError } from 'core/exchange';
import type { AtsCriterion, Cv, Entry, JobOffer } from 'core/model';
import { db } from 'db/db';
import type { ChatMessage } from 'core/assistant/conversation';
import { fingerprintsFor, type Proposal } from 'core/assistant/proposal';
import type { CvPatch } from 'core/patch';
import {
  appendMessages,
  applyProposalMessage,
  deleteCv,
  getActiveConversation,
  revertProposalMessage,
  setProposalStatus,
  updateProposalDossierText,
  startNewConversation,
  deleteEntry,
  deleteOffer,
  deleteVariant,
  duplicateCv,
  ensureSeeded,
  exportAll,
  getCv,
  getLibrary,
  getSetting,
  importAll,
  importPatchWithNote,
  listCvs,
  listOffers,
  modifyOffer,
  saveCv,
  saveEntry,
  saveOffer,
  setSetting,
  updateCv,
  updateEntry,
  updateProfile,
} from 'db/repository';

async function snapshot() {
  return { library: await getLibrary(), cvs: await db.cvs.toArray(), offers: await db.offers.toArray() };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('repository', () => {
  it('seeds once', async () => {
    await ensureSeeded();
    await ensureSeeded();
    expect(await listCvs()).toHaveLength(1);
  });

  it('deleteEntry removes it from every cv', async () => {
    await ensureSeeded();
    const [cv] = await listCvs();
    const target = cv.sections.find((s) => s.items.length > 0)!.items[0].entryId;
    const othersBefore = cv.sections.flatMap((s) => s.items).filter((i) => i.entryId !== target);
    expect(othersBefore.length).toBeGreaterThan(0);
    await deleteEntry(target);
    const after = (await getCv(cv.id))!;
    expect(after.sections.flatMap((s) => s.items)).toEqual(othersBefore);
    expect(after.sections.flatMap((s) => s.items).some((i) => i.entryId === target)).toBe(false);
    expect((await getLibrary()).entries.some((e) => e.id === target)).toBe(false);
  });

  it("deleteVariant switches cv items to the entry's first remaining variant", async () => {
    await ensureSeeded();
    const entry: Entry = {
      id: 'e-test',
      kind: 'skill',
      facts: {},
      variants: [
        { id: 'v1', name: 'one', content: { fr: { label: 'a' }, en: { label: 'a' } } },
        { id: 'v2', name: 'two', content: { fr: { label: 'b' }, en: { label: 'b' } } },
        { id: 'v3', name: 'three', content: { fr: { label: 'c' }, en: { label: 'c' } } },
      ],
    };
    await saveEntry(entry);
    const [cv] = await listCvs();
    await saveCv({ ...cv, sections: [{ kind: 'skill', items: [{ entryId: 'e-test', variantId: 'v2' }] }] });

    await deleteVariant('e-test', 'v2');

    const after = (await getCv(cv.id))!;
    expect(after.sections[0].items[0]).toEqual({ entryId: 'e-test', variantId: 'v1' });
    const stored = (await getLibrary()).entries.find((e) => e.id === 'e-test')!;
    expect(stored.variants.map((v) => v.id)).toEqual(['v1', 'v3']);
  });

  it('refuses to delete the last variant', async () => {
    await ensureSeeded();
    const entry: Entry = {
      id: 'e-one',
      kind: 'skill',
      facts: {},
      variants: [{ id: 'only', name: 'only', content: { fr: { label: 'a' }, en: { label: 'a' } } }],
    };
    await saveEntry(entry);
    await expect(deleteVariant('e-one', 'only')).rejects.toThrow('Cannot delete the last variant of an entry');
    expect((await getLibrary()).entries.find((e) => e.id === 'e-one')!.variants).toHaveLength(1);
  });

  it('deleteOffer unlinks cvs', async () => {
    await ensureSeeded();
    const offer: JobOffer = { id: 'o1', title: 'Dev', rawText: 'text' };
    await saveOffer(offer);
    const [cv] = await listCvs();
    await saveCv({ ...cv, offerId: 'o1' });
    await deleteOffer('o1');
    expect(await listOffers()).toHaveLength(0);
    expect((await getCv(cv.id))!.offerId).toBeUndefined();
  });

  it('duplicateCv gives a new id and name', async () => {
    await ensureSeeded();
    const [cv] = await listCvs();
    const copy = await duplicateCv(cv.id, 'Copy');
    expect(copy.id).not.toBe(cv.id);
    expect(copy.name).toBe('Copy');
    expect(await listCvs()).toHaveLength(2);
  });

  it('stores the photo blob and keeps it through export/import', async () => {
    // TEST-ENV LIMITATION: fake-indexeddb's structuredClone is Node's, so a jsdom Blob is stored as {}.
    // Node's Blob survives; stub the global so that parse() (which does `new Blob`) also builds one.
    vi.stubGlobal('Blob', NodeBlob);
    const photo = new NodeBlob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) as unknown as Blob;
    await ensureSeeded(photo);
    const stored = (await getLibrary()).profile.photo!;
    expect(stored.size).toBe(3);
    expect(stored.type).toBe('image/jpeg');

    const json = await exportAll();
    await db.delete();
    await db.open();
    await importAll(json);
    const restored = (await getLibrary()).profile.photo!;
    expect(restored.size).toBe(3);
    expect(restored.type).toBe('image/jpeg');
  });

  it('updateCv applies sequential functional updates without losing any', async () => {
    await ensureSeeded();
    const [cv] = await listCvs();
    await Promise.all([
      updateCv(cv.id, (c) => ({ ...c, name: 'Renamed' })),
      updateCv(cv.id, (c) => ({ ...c, showPhoto: !c.showPhoto })),
    ]);
    const after = (await getCv(cv.id))!;
    expect(after.name).toBe('Renamed');
    expect(after.showPhoto).toBe(!cv.showPhoto);
    expect(after.updatedAt > cv.updatedAt).toBe(true);
  });

  it('updateEntry applies sequential functional updates without losing any', async () => {
    await ensureSeeded();
    await saveEntry({
      id: 'e1',
      kind: 'skill',
      facts: {},
      variants: [{ id: 'v1', name: 'one', content: { fr: { label: 'a' }, en: { label: 'a' } } }],
    });
    await Promise.all([
      updateEntry('e1', (e) => ({ ...e, facts: { ...e.facts, level: 'expert' } })),
      updateEntry('e1', (e) => ({
        ...e,
        variants: [...e.variants, { id: 'v2', name: 'two', content: { fr: {}, en: {} } }],
      })),
    ]);
    const stored = (await getLibrary()).entries.find((e) => e.id === 'e1')!;
    expect(stored.facts).toEqual({ level: 'expert' });
    expect(stored.variants.map((v) => v.id)).toEqual(['v1', 'v2']);
  });

  it('updateProfile applies sequential functional updates without losing any', async () => {
    await ensureSeeded();
    await Promise.all([
      updateProfile((p) => ({ ...p, name: 'New name' })),
      updateProfile((p) => ({ ...p, contact: { ...p.contact, phone: '0600' } })),
    ]);
    const { profile } = await getLibrary();
    expect(profile.name).toBe('New name');
    expect(profile.contact.phone).toBe('0600');
  });

  it('modifyOffer applies sequential functional updates without losing any', async () => {
    await saveOffer({ id: 'o1', title: 'Dev', rawText: 'text', criteria: [] });
    const criterion: AtsCriterion = { id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' };
    await Promise.all([
      modifyOffer('o1', (o) => ({ ...o, criteria: [...(o.criteria ?? []), criterion] })),
      modifyOffer('o1', (o) => ({ ...o, title: 'Lead dev' })),
    ]);
    const [stored] = await listOffers();
    expect(stored.title).toBe('Lead dev');
    expect(stored.criteria).toEqual([criterion]);
  });

  it('deleteEntry, deleteVariant and deleteOffer bump updatedAt on the cvs they modify', async () => {
    const old = '2020-01-01T00:00:00.000Z';
    await saveEntry({
      id: 'e',
      kind: 'skill',
      facts: {},
      variants: [
        { id: 'v1', name: 'one', content: { fr: {}, en: {} } },
        { id: 'v2', name: 'two', content: { fr: {}, en: {} } },
      ],
    });
    await saveOffer({ id: 'o', title: 't', rawText: '' });
    const base: Cv = {
      id: 'c',
      name: 'c',
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: false,
      headlineVariantId: '',
      sections: [{ kind: 'skill', items: [{ entryId: 'e', variantId: 'v2' }] }],
      offerId: 'o',
      updatedAt: old,
    };
    const untouched: Cv = { ...base, id: 'u', sections: [], offerId: undefined };
    const reset = () => db.cvs.bulkPut([base, untouched]);

    await reset();
    await deleteVariant('e', 'v2');
    expect((await db.cvs.get('c'))!.updatedAt > old).toBe(true);
    await reset();
    await deleteOffer('o');
    expect((await db.cvs.get('c'))!.updatedAt > old).toBe(true);
    await reset();
    await deleteEntry('e');
    expect((await db.cvs.get('c'))!.updatedAt > old).toBe(true);
    expect((await db.cvs.get('u'))!.updatedAt).toBe(old);
  });

  it('stores settings', async () => {
    expect(await getSetting('k')).toBeUndefined();
    await setSetting('k', 'v');
    expect(await getSetting<string>('k')).toBe('v');
  });

  it('importAll replaces everything', async () => {
    await ensureSeeded();
    const json = await exportAll();
    const parsed = JSON.parse(json);
    const extra: Cv = { ...parsed.cvs[0], id: newId(), name: 'Imported' };
    parsed.cvs = [extra];
    parsed.entries = [];
    await setSetting('apiKey', 'secret');
    await importAll(JSON.stringify(parsed));
    expect((await listCvs()).map((c) => c.name)).toEqual(['Imported']);
    expect((await getLibrary()).entries).toEqual([]);
    expect(await getSetting('apiKey')).toBe('secret');
  });

  it('importAll with invalid json leaves db untouched', async () => {
    await ensureSeeded();
    const before = await snapshot();
    await expect(importAll('{ nope')).rejects.toBeInstanceOf(ExchangeError);
    await expect(importAll(JSON.stringify({ schemaVersion: 1 }))).rejects.toBeInstanceOf(ExchangeError);
    expect(await snapshot()).toEqual(before);
  });

  it('exportAll then importAll round-trips', async () => {
    await ensureSeeded();
    await saveOffer({ id: 'o1', title: 'Dev', rawText: 'text' });
    const before = await snapshot();
    const json = await exportAll();
    await db.delete();
    await db.open();
    await importAll(json);
    expect(await snapshot()).toEqual(before);
  });

  describe('assistant', () => {
    const content = (label: string) => ({ fr: { label }, en: { label } });
    const baseEntry: Entry = {
      id: 'e1',
      kind: 'skill',
      facts: {},
      variants: [{ id: 'v1', name: 'one', content: content('a') }],
    };
    const cv1: Cv = {
      id: 'cv1',
      name: 'CV un',
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: false,
      headlineVariantId: 'h',
      sections: [{ kind: 'skill', items: [{ entryId: 'e1', variantId: 'v1' }] }],
      updatedAt: '2020-01-01',
    };

    async function setup() {
      await ensureSeeded();
      await saveEntry(baseEntry);
      await db.cvs.bulkPut([cv1]);
    }

    async function proposalMessage(id: string, extra: Partial<Proposal> = {}, text = 'b'): Promise<ChatMessage> {
      const library = await getLibrary();
      const cvs = await db.cvs.toArray();
      const body: Proposal['body'] = { type: 'entryVariant', entryId: 'e1', content: content(text) };
      const proposal: Proposal = {
        id,
        cvId: 'cv1',
        createdAt: '2026-01-01',
        rationale: 'r',
        usesChatFacts: false,
        body,
        fingerprints: fingerprintsFor(body, cvs.find((c) => c.id === 'cv1')!, { library, cvs }),
        ...extra,
      };
      return { id: `m-${id}`, role: 'proposal', proposal, status: 'pending', createdAt: '2026-01-01' };
    }

    const activeMessage = async (id: string) =>
      (await getActiveConversation('cv1'))!.messages.find((m) => m.id === id) as Extract<ChatMessage, { role: 'proposal' }>;

    it('applies a proposal atomically and marks alternatives notChosen', async () => {
      await setup();
      await appendMessages('cv1', [
        await proposalMessage('p1', { alternativeGroup: 'g' }),
        await proposalMessage('p2', { alternativeGroup: 'g' }, 'c'),
      ]);
      await applyProposalMessage('cv1', 'm-p1');
      const entry = (await getLibrary()).entries.find((e) => e.id === 'e1')!;
      expect(entry.variants).toHaveLength(2);
      const added = entry.variants[1];
      expect(added.cvId).toBe('cv1');
      expect((await getCv('cv1'))!.sections[0].items[0].variantId).toBe(added.id);
      expect((await getCv('cv1'))!.updatedAt > '2020-01-01').toBe(true);
      expect((await activeMessage('m-p1')).status).toBe('applied');
      expect((await activeMessage('m-p2')).status).toBe('notChosen');
    });

    it('rejects a stale proposal and writes nothing', async () => {
      await setup();
      await appendMessages('cv1', [await proposalMessage('p1')]);
      await updateEntry('e1', (e) => ({ ...e, variants: [{ ...e.variants[0], content: content('changed') }] }));
      const before = await snapshot();
      await expect(applyProposalMessage('cv1', 'm-p1')).rejects.toThrow(
        'Les données ont changé depuis cette proposition',
      );
      expect(await snapshot()).toEqual(before);
      expect((await activeMessage('m-p1')).status).toBe('pending');
    });

    it('rejects the second proposal on an entry absent from the CV once the first added it', async () => {
      await setup();
      await saveEntry({ ...baseEntry, id: 'e2' });
      const onE2 = async (id: string, text: string): Promise<ChatMessage> => {
        const library = await getLibrary();
        const cvs = await db.cvs.toArray();
        const body: Proposal['body'] = { type: 'entryVariant', entryId: 'e2', content: content(text) };
        const proposal: Proposal = {
          id,
          cvId: 'cv1',
          createdAt: '2026-01-01',
          rationale: 'r',
          usesChatFacts: false,
          body,
          fingerprints: fingerprintsFor(body, cvs.find((c) => c.id === 'cv1')!, { library, cvs }),
        };
        return { id: `m-${id}`, role: 'proposal', proposal, status: 'pending', createdAt: '2026-01-01' };
      };
      await appendMessages('cv1', [await onE2('a', 'A'), await onE2('b', 'B')]);
      await applyProposalMessage('cv1', 'm-a');
      const before = await snapshot();
      await expect(applyProposalMessage('cv1', 'm-b')).rejects.toThrow('Les données ont changé depuis cette proposition');
      expect(await snapshot()).toEqual(before);
      expect((await activeMessage('m-b')).status).toBe('pending');
    });

    it('rejects applying a proposal that is no longer pending', async () => {
      await setup();
      await appendMessages('cv1', [await proposalMessage('p1')]);
      await setProposalStatus('cv1', 'm-p1', 'ignored');
      const before = await snapshot();
      await expect(applyProposalMessage('cv1', 'm-p1')).rejects.toThrow('Cette proposition a déjà été traitée');
      expect(await snapshot()).toEqual(before);
      expect((await activeMessage('m-p1')).status).toBe('ignored');
    });

    it('importAll deletes the conversations of CVs that are not imported', async () => {
      await setup();
      const json = await exportAll();
      await db.cvs.put({ ...cv1, id: 'gone' });
      await appendMessages('cv1', [{ id: 'u1', role: 'user', text: 'hi', createdAt: '2026-01-01' }]);
      await appendMessages('gone', [{ id: 'u2', role: 'user', text: 'hi', createdAt: '2026-01-01' }]);
      await importAll(json);
      expect(await db.conversations.where('cvId').equals('cv1').count()).toBe(1);
      expect(await db.conversations.where('cvId').equals('gone').count()).toBe(0);
    });

    it('reverts an in-place update and rejects when the variant changed since', async () => {
      await setup();
      // First apply creates the variant dedicated to cv1; the next proposals update it in place.
      await appendMessages('cv1', [await proposalMessage('p1')]);
      await applyProposalMessage('cv1', 'm-p1');
      await appendMessages('cv1', [await proposalMessage('p3', {}, 'd')]);
      await applyProposalMessage('cv1', 'm-p3');
      const applied = await activeMessage('m-p3');
      expect(applied.replaced).toHaveLength(1);
      const variantId = applied.replaced![0].previous.id;

      await revertProposalMessage('cv1', 'm-p3');
      const variant = (await getLibrary()).entries.find((e) => e.id === 'e1')!.variants.find((v) => v.id === variantId)!;
      expect(variant.content).toEqual(content('b'));
      expect((await activeMessage('m-p3')).status).toBe('reverted');

      // Apply again, then edit the variant: revert must be refused.
      await appendMessages('cv1', [await proposalMessage('p4', {}, 'e')]);
      await applyProposalMessage('cv1', 'm-p4');
      await updateEntry('e1', (e) => ({
        ...e,
        variants: e.variants.map((v) => (v.id === variantId ? { ...v, content: content('manual') } : v)),
      }));
      await expect(revertProposalMessage('cv1', 'm-p4')).rejects.toThrow(
        'Les données ont changé depuis cette proposition',
      );
      expect((await activeMessage('m-p4')).status).toBe('applied');
    });

    it('updateProposalDossierText rewrites only the dossier part text of a pending proposal', async () => {
      await setup();
      const base = await proposalMessage('pd');
      const group: Proposal['body'] = {
        type: 'group',
        parts: [
          { type: 'entryVariant', entryId: 'e1', content: content('b') },
          { type: 'dossier', entryId: 'e1', section: 'Projets', text: 'avant' },
        ],
      };
      await appendMessages('cv1', [{ ...base, proposal: { ...(base as { proposal: Proposal }).proposal, body: group } } as ChatMessage]);
      const before = await snapshot();
      await updateProposalDossierText('cv1', 'm-pd', 1, 'après');
      const body = (await activeMessage('m-pd')).proposal.body as Extract<Proposal['body'], { type: 'group' }>;
      expect(body.parts[1]).toMatchObject({ type: 'dossier', text: 'après', section: 'Projets' });
      expect(body.parts[0]).toEqual({ type: 'entryVariant', entryId: 'e1', content: content('b') });
      expect(await snapshot()).toEqual(before);
      await expect(updateProposalDossierText('cv1', 'm-pd', 0, 'x')).rejects.toThrow();
    });

    it('startNewConversation archives the active one', async () => {
      await setup();
      await appendMessages('cv1', [{ id: 'u', role: 'user', text: 'hi', createdAt: '2026-01-01' }]);
      const first = (await getActiveConversation('cv1'))!;
      await startNewConversation('cv1');
      const next = (await getActiveConversation('cv1'))!;
      expect(next.id).not.toBe(first.id);
      expect(next.messages).toEqual([]);
      expect((await db.conversations.get(first.id))!.archivedAt).toBeDefined();
    });

    it('deleteCv removes conversations and unused dedicated variants only', async () => {
      await setup();
      const cv2: Cv = { ...cv1, id: 'cv2', sections: [{ kind: 'skill', items: [{ entryId: 'e1', variantId: 'v3' }] }] };
      await saveEntry({
        ...baseEntry,
        variants: [
          { id: 'v1', name: 'one', content: content('a') },
          { id: 'v2', name: 'two', cvId: 'cv1', content: content('b') },
          { id: 'v3', name: 'three', cvId: 'cv1', content: content('c') },
        ],
      });
      await db.cvs.put({ ...cv1, sections: [{ kind: 'skill', items: [{ entryId: 'e1', variantId: 'v2' }] }] });
      await db.cvs.put(cv2);
      await appendMessages('cv1', [{ id: 'u', role: 'user', text: 'hi', createdAt: '2026-01-01' }]);

      await deleteCv('cv1');

      expect(await db.conversations.where('cvId').equals('cv1').count()).toBe(0);
      const variants = (await getLibrary()).entries.find((e) => e.id === 'e1')!.variants;
      expect(variants.map((v) => v.id)).toEqual(['v1', 'v3']);
      expect(variants[1].cvId).toBeUndefined();
    });

    it('deleteCv keeps the last variant of an entry', async () => {
      await setup();
      await saveEntry({ ...baseEntry, variants: [{ id: 'v1', name: 'one', cvId: 'cv1', content: content('a') }] });
      await deleteCv('cv1');
      const variants = (await getLibrary()).entries.find((e) => e.id === 'e1')!.variants;
      expect(variants).toHaveLength(1);
      expect(variants[0].cvId).toBeUndefined();
    });

    it('applies a newEntry proposal: the new entry is written and survives the CV deletion', async () => {
      await setup();
      const body: Proposal['body'] = {
        type: 'newEntry',
        kind: 'softSkill',
        facts: {},
        content: { fr: { label: 'Autonomie' }, en: { label: 'Autonomy' } },
        addToCv: true,
      };
      const message = (await proposalMessage('pn')) as Extract<ChatMessage, { role: 'proposal' }>;
      const library = await getLibrary();
      const cvs = await db.cvs.toArray();
      const fingerprints = fingerprintsFor(body, cvs.find((c) => c.id === 'cv1')!, { library, cvs });
      await appendMessages('cv1', [{ ...message, proposal: { ...message.proposal, body, fingerprints } }]);

      await applyProposalMessage('cv1', 'm-pn');

      const created = (await db.entries.where('kind').equals('softSkill').toArray()).find((e) =>
        e.variants.some((v) => v.content.fr.label === 'Autonomie'),
      )!;
      expect(created.variants).toHaveLength(1);
      expect(created.variants[0]).toMatchObject({ name: `CV un · ${new Date().toISOString().slice(0, 10)}`, cvId: 'cv1' });
      const sections = (await getCv('cv1'))!.sections;
      expect(sections.at(-1)).toEqual({ kind: 'softSkill', items: [{ entryId: created.id, variantId: created.variants[0].id }] });
      expect((await activeMessage('m-pn')).status).toBe('applied');

      await deleteCv('cv1');
      const kept = (await db.entries.get(created.id))!;
      expect(kept.variants).toHaveLength(1);
      expect(kept.variants[0].cvId).toBeUndefined();
    });
  });
});

describe('importPatchWithNote', () => {
  const patchFor = (note: string): CvPatch => ({
    kind: 'cv-factory-patch',
    schemaVersion: 1,
    createdAt: '2026-12-09T10:00:00.000Z',
    offerId: 'o1',
    note,
    base: { exportedAt: '2026-12-09T10:00:00.000Z', variantHashes: {} },
    headlineVariants: [{ id: 'ats-h', name: 'Ciblée', content: { fr: { title: 'Dev' }, en: { title: 'Dev' } } }],
    entryVariants: [],
    cvs: [
      {
        id: 'ats-cv',
        name: 'CV offre',
        lang: 'fr',
        theme: 'default',
        template: 'modern',
        showPhoto: false,
        headlineVariantId: 'ats-h',
        offerId: 'o1',
        sections: [],
        updatedAt: '2026-12-09T10:00:00.000Z',
      },
    ],
  });

  beforeEach(async () => {
    await ensureSeeded();
    await saveOffer({ id: 'o1', title: 'Dev', rawText: 'x' });
  });

  it('creates the CV and an active conversation whose first message is the note', async () => {
    await importPatchWithNote(patchFor('Voici le CV.'));
    expect((await getCv('ats-cv'))!.name).toBe('CV offre');
    expect((await getLibrary()).profile.headlines.some((h) => h.id === 'ats-h')).toBe(true);
    const conversation = (await getActiveConversation('ats-cv'))!;
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0]).toMatchObject({ role: 'assistant', text: 'Voici le CV.' });
  });

  it('skips the message when the note is empty', async () => {
    await importPatchWithNote(patchFor('  '));
    expect(await getCv('ats-cv')).toBeDefined();
    expect((await getActiveConversation('ats-cv'))?.messages ?? []).toHaveLength(0);
  });

  it('writes nothing when the patch is invalid', async () => {
    await db.offers.delete('o1');
    await expect(importPatchWithNote(patchFor('Note'))).rejects.toBeInstanceOf(ExchangeError);
    expect(await getCv('ats-cv')).toBeUndefined();
    expect(await db.conversations.where('cvId').equals('ats-cv').count()).toBe(0);
  });
});
