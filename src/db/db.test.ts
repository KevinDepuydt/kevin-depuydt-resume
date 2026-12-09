import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { CvFactoryDb } from 'db/db';

describe('CvFactoryDb upgrade', () => {
  it('moves one-column CVs to the modern template (v1 → v2)', async () => {
    const name = 'cv-factory-upgrade-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({ profile: 'id', entries: 'id, kind', cvs: 'id, updatedAt', offers: 'id', settings: 'key' });
    await v1.table('cvs').bulkPut([
      { id: 'a', template: 'one-column', updatedAt: '2026-01-01' },
      { id: 'b', template: 'two-columns', updatedAt: '2026-01-02' },
    ]);
    v1.close();

    const db = new CvFactoryDb(name);
    const cvs = await db.cvs.orderBy('id').toArray();
    expect(cvs.map((cv) => [cv.id, cv.template])).toEqual([
      ['a', 'modern'],
      ['b', 'two-columns'],
    ]);
    db.close();
    await Dexie.delete(name);
  });

  it('opens a v2 database in v3 with an empty conversations table', async () => {
    const name = 'cv-factory-upgrade-v3-test';
    const v2 = new Dexie(name);
    v2.version(1).stores({ profile: 'id', entries: 'id, kind', cvs: 'id, updatedAt', offers: 'id', settings: 'key' });
    v2.version(2).stores({ cvs: 'id, updatedAt' });
    await v2.table('cvs').put({ id: 'a', template: 'modern', updatedAt: '2026-01-01' });
    v2.close();

    const db = new CvFactoryDb(name);
    expect(await db.conversations.count()).toBe(0);
    expect((await db.cvs.toArray()).map((cv) => cv.id)).toEqual(['a']);
    db.close();
    await Dexie.delete(name);
  });
});
