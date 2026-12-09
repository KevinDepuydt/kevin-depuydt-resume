import { describe, expect, it } from 'vitest';
import seed from 'data/seed.json';
import { ExchangeError, parse, serialize } from 'core/exchange';
import type { Cv, JobOffer, Library } from 'core/model';

const cv: Cv = {
  id: 'cv1',
  name: 'CV',
  lang: 'fr',
  theme: 'default',
  template: 'two-columns',
  showPhoto: true,
  headlineVariantId: 'h1',
  sections: [{ kind: 'skill', items: [{ entryId: 'e1', variantId: 'v1' }] }],
  offerId: 'o1',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const offer: JobOffer = {
  id: 'o1',
  title: 'Dev',
  rawText: 'text',
  lang: 'en',
  criteria: [{ id: 'c1', label: 'React', synonyms: ['reactjs'], category: 'hardSkill', importance: 'required' }],
};

const makeData = () => {
  const library: Library = {
    profile: {
      name: 'A',
      photo: new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: 'image/png' }),
      contact: { email: 'a@b.c', phone: '1', linkedin: 'l', github: 'g' },
      headlines: [{ id: 'h1', name: 'n', content: { fr: { title: 't' }, en: { title: 'u' } } }],
    },
    entries: [
      {
        id: 'e1',
        kind: 'skill',
        facts: {},
        variants: [{ id: 'v1', name: 'n', content: { fr: { text: 'a', list: ['x'] }, en: { text: 'b' } } }],
      },
    ],
  };
  return { library, cvs: [cv], offers: [offer] };
};

const asBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('exchange', () => {
  it('round-trips a variant cvId', async () => {
    const x = makeData();
    x.library.entries[0].variants.push({ id: 'v2', name: 'n2', cvId: 'cv1', content: { fr: { text: 'a' }, en: { text: 'b' } } });
    const y = await parse(await serialize(x));
    expect(y.library.entries[0].variants[1].cvId).toBe('cv1');
    expect('cvId' in y.library.entries[0].variants[0]).toBe(false);
  });

  it('round-trips, photo included', async () => {
    const x = makeData();
    const y = await parse(await serialize(x));
    expect(y.cvs).toEqual(x.cvs);
    expect(y.offers).toEqual(x.offers);
    expect(y.library.entries).toEqual(x.library.entries);
    expect(y.library.profile.headlines).toEqual(x.library.profile.headlines);
    const photo = y.library.profile.photo!;
    expect(photo.size).toBe(x.library.profile.photo!.size);
    expect(photo.type).toBe('image/png');
    expect(await asBytes(photo)).toEqual(await asBytes(x.library.profile.photo!));
  });

  it('round-trips an entry dossier', async () => {
    const x = makeData();
    x.library.entries[0].dossier = '## Contexte\nx';
    const y = await parse(await serialize(x));
    expect(y.library.entries[0].dossier).toBe('## Contexte\nx');
  });

  it('accepts entries without dossier', async () => {
    const y = await parse(await serialize(makeData()));
    expect(y.library.entries[0].dossier).toBeUndefined();
  });

  it('round-trips without photo', async () => {
    const x = makeData();
    delete x.library.profile.photo;
    const y = await parse(await serialize(x));
    expect(y.library.profile.photo).toBeUndefined();
  });

  it('rejects invalid json', async () => {
    await expect(parse('{nope')).rejects.toThrow(ExchangeError);
    await expect(parse('{nope')).rejects.toThrow('JSON invalide');
  });

  it('rejects unknown schemaVersion', async () => {
    const json = JSON.stringify({ ...JSON.parse(await serialize(makeData())), schemaVersion: 2 });
    await expect(parse(json)).rejects.toThrow(ExchangeError);
    await expect(parse(json)).rejects.toThrow('version');
  });

  it('rejects a cv referencing an unknown lang', async () => {
    const file = JSON.parse(await serialize(makeData()));
    file.cvs[0].lang = 'de';
    await expect(parse(JSON.stringify(file))).rejects.toThrow('cvs.0.lang');
  });

  it('maps the removed one-column template to modern', async () => {
    const file = JSON.parse(await serialize(makeData()));
    file.cvs[0].template = 'one-column';
    const data = await parse(JSON.stringify(file));
    expect(data.cvs[0].template).toBe('modern');
  });

  it('rejects an unknown template', async () => {
    const file = JSON.parse(await serialize(makeData()));
    file.cvs[0].template = 'three-columns';
    await expect(parse(JSON.stringify(file))).rejects.toThrow('cvs.0.template');
  });

  it('accepts src/data/seed.json', async () => {
    const y = await parse(JSON.stringify(seed));
    expect(y.cvs.length).toBeGreaterThan(0);
    expect(y.library.entries.length).toBeGreaterThan(0);
  });

  it('rejects an entry without variants and a profile without headlines', async () => {
    const noVariants = makeData();
    noVariants.library.entries[0].variants = [];
    await expect(parse(await serialize(noVariants))).rejects.toThrow(/entries\.0\.variants/);

    const noHeadlines = makeData();
    noHeadlines.library.profile.headlines = [];
    await expect(parse(await serialize(noHeadlines))).rejects.toThrow(/profile\.headlines/);
  });
});
