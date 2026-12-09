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
});
