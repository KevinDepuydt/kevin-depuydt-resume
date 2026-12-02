import { useLiveQuery } from 'dexie-react-hooks';
import type { Cv, JobOffer, Library } from 'core/model';
import { db } from 'db/db';
import { getLibrary } from 'db/repository';

export function useLibrary(): Library | undefined {
  return useLiveQuery(async () => ((await db.profile.count()) > 0 ? getLibrary() : undefined), []);
}

/** The CV, `null` when it does not exist, `undefined` while loading. */
export function useCv(id: string): Cv | null | undefined {
  return useLiveQuery(() => db.cvs.get(id).then((cv) => cv ?? null), [id]);
}

export function useCvs(): Cv[] | undefined {
  return useLiveQuery(() => db.cvs.orderBy('updatedAt').reverse().toArray(), []);
}

export function useOffers(): JobOffer[] | undefined {
  return useLiveQuery(() => db.offers.toArray(), []);
}

/** The offer, `null` when it does not exist, `undefined` while loading. */
export function useOffer(id: string): JobOffer | null | undefined {
  return useLiveQuery(() => db.offers.get(id).then((offer) => offer ?? null), [id]);
}
