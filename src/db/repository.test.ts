import { beforeEach, describe, expect, it } from 'vitest';
import { newId } from 'core/ids';
import { ExchangeError } from 'core/exchange';
import type { Cv, Entry, JobOffer } from 'core/model';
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
  saveCv,
  saveEntry,
  saveOffer,
  setSetting,
} from 'db/repository';

async function snapshot() {
  return { library: await getLibrary(), cvs: await db.cvs.toArray(), offers: await db.offers.toArray() };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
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
    await deleteEntry(target);
    const after = (await getCv(cv.id))!;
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
    await expect(deleteVariant('e-one', 'only')).rejects.toThrow();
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
