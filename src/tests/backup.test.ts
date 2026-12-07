// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/schema';
import { exportBackup, importBackup } from '../db/backup';
import { noteRepo } from '../repos/noteRepo';
import { mealRepo } from '../repos/mealRepo';
import { profileRepo } from '../repos/profileRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('backup', () => {
  it('exportar e importar mantém tudo, inclusive fotos', async () => {
    await profileRepo.save({ name: 'Ana', sex: 'F', birthDate: '1998-04-02', heightCm: 165, weightKg: 60, activity: 'leve', goal: 'manter', kcalGoal: 1900, waterGoalMl: 2100 });
    const photoBytes = new Uint8Array([1, 2, 3, 250, 251, 252]);
    const path = 'local/notes/x/foto.webp';
    await db.photoCache.put({ path, blob: new Blob([photoBytes], { type: 'image/webp' }), size: 6, lastAccess: 1, pending: 0 });
    const note = await noteRepo.create({ title: 'Com foto', body: 'corpo', checklist: [{ id: 'c', text: 'item', done: true }], color: 'blue', pinned: true, photos: [{ path }] });
    await mealRepo.create({ date: '2026-12-07', time: '12:00', type: 'almoco', items: [], photos: [] });
    const gone = await noteRepo.create({ title: 'Apagada', body: '', checklist: [], color: 'default', pinned: false, photos: [] });
    await noteRepo.remove(gone.id);

    // ida e volta por JSON, como no arquivo real
    const file = JSON.parse(JSON.stringify(await exportBackup(db)));

    await db.delete();
    await db.open();
    await importBackup(db, file);

    expect((await profileRepo.get())?.name).toBe('Ana');
    const n = await noteRepo.get(note.id);
    expect(n).toMatchObject({ title: 'Com foto', body: 'corpo', color: 'blue', pinned: true, checklist: [{ id: 'c', text: 'item', done: true }] });
    expect(await noteRepo.get(gone.id)).toBeUndefined();
    expect(await mealRepo.byDate('2026-12-07')).toHaveLength(1);
    expect(await db.foods.count()).toBeGreaterThanOrEqual(28);

    const cached = await db.photoCache.get(path);
    expect(new Uint8Array(await cached!.blob.arrayBuffer())).toEqual(photoBytes);
    expect(cached!.blob.type).toBe('image/webp');
  });

  it('recusa arquivo que não é do Loopy', async () => {
    await expect(importBackup(db, { app: 'outro' } as never)).rejects.toThrow('inválido');
  });
});
