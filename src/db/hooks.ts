import { useLiveQuery } from 'dexie-react-hooks';
import type { Cv, JobOffer, Library } from 'core/model';
import { db } from 'db/db';
import { getLibrary } from 'db/repository';

export function useLibrary(): Library | undefined {
  return useLiveQuery(async () => ((await db.profile.count()) > 0 ? getLibrary() : undefined), []);
}

export function useCv(id: string): Cv | undefined {
  return useLiveQuery(() => db.cvs.get(id), [id]);
}

export function useCvs(): Cv[] | undefined {
  return useLiveQuery(() => db.cvs.orderBy('updatedAt').reverse().toArray(), []);
}

export function useOffers(): JobOffer[] | undefined {
  return useLiveQuery(() => db.offers.toArray(), []);
}

export function useOffer(id: string): JobOffer | undefined {
  return useLiveQuery(() => db.offers.get(id), [id]);
}
