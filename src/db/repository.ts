import seed from 'data/seed.json';
import { newId } from 'core/ids';
import { ExchangeError, parse, serialize } from 'core/exchange';
import { applyPatch, validatePatch, type CvPatch } from 'core/patch';
import type { Cv, Entry, JobOffer, Library, Profile } from 'core/model';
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

export async function deleteCv(id: string): Promise<void> {
  await db.cvs.delete(id);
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
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers], async () => {
    await Promise.all([db.profile.clear(), db.entries.clear(), db.cvs.clear(), db.offers.clear()]);
    await db.profile.put({ ...library.profile, id: PROFILE_ID });
    await db.entries.bulkPut(library.entries);
    await db.cvs.bulkPut(cvs);
    await db.offers.bulkPut(offers);
  });
}

/** Merges an agent patch into the db in one transaction, re-validating against the current state. */
export async function importPatch(patch: CvPatch): Promise<void> {
  await db.transaction('rw', [db.profile, db.entries, db.cvs, db.offers], async () => {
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
  });
}
