import Dexie, { type Table } from 'dexie';
import type { Cv, Entry, JobOffer, Profile } from 'core/model';

export type ProfileRow = Profile & { id: 'me' };
export interface SettingRow {
  key: string;
  value: unknown;
}

class CvFactoryDb extends Dexie {
  profile!: Table<ProfileRow, string>;
  entries!: Table<Entry, string>;
  cvs!: Table<Cv, string>;
  offers!: Table<JobOffer, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super('cv-factory');
    this.version(1).stores({
      profile: 'id',
      entries: 'id, kind',
      cvs: 'id, updatedAt',
      offers: 'id',
      settings: 'key',
    });
  }
}

export const db = new CvFactoryDb();
