import Dexie, { type Table } from 'dexie';
import { LEGACY_TEMPLATES } from 'core/exchange';
import type { Cv, Entry, JobOffer, Profile } from 'core/model';

export type ProfileRow = Profile & { id: 'me' };
export interface SettingRow {
  key: string;
  value: unknown;
}

export class CvFactoryDb extends Dexie {
  profile!: Table<ProfileRow, string>;
  entries!: Table<Entry, string>;
  cvs!: Table<Cv, string>;
  offers!: Table<JobOffer, string>;
  settings!: Table<SettingRow, string>;

  constructor(name = 'cv-factory') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      entries: 'id, kind',
      cvs: 'id, updatedAt',
      offers: 'id',
      settings: 'key',
    });
    // v2: the one-column template was removed; its CVs move to the modern template.
    this.version(2).stores({ cvs: 'id, updatedAt' }).upgrade((tx) =>
      tx
        .table<Cv, string>('cvs')
        .toCollection()
        .modify((cv) => {
          const replacement = LEGACY_TEMPLATES[cv.template];
          if (replacement) cv.template = replacement;
        }),
    );
  }
}

export const db = new CvFactoryDb();
