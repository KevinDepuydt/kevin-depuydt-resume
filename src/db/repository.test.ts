import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newId } from 'core/ids';
import { ExchangeError } from 'core/exchange';
import type { AtsCriterion, Cv, Entry, JobOffer } from 'core/model';
import { db } from 'db/db';
import {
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
      template: 'one-column',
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
});
