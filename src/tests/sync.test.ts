// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, LoopyDB } from '../db/schema';
import type { Note } from '../db/types';
import { noteRepo } from '../repos/noteRepo';
import { createSyncEngine } from '../sync/syncEngine';
import { toCamel, toSnake } from '../sync/mapping';
import { FakeRemote } from './fakeRemote';

let server: FakeRemote;
let deviceB: LoopyDB;
let online = true;
let clock = Date.now();

const engineA = () => createSyncEngine({ db, remote: server, isOnline: () => online, now: () => clock });
const engineB = () => createSyncEngine({ db: deviceB, remote: server, isOnline: () => online, now: () => clock });

const newNote = (title: string) => noteRepo.create({ title, body: '', checklist: [], color: 'default', pinned: false, photos: [] });

beforeEach(async () => {
  await db.delete();
  await db.open();
  deviceB = new LoopyDB(`device-b-${Math.random()}`);
  await deviceB.open();
  server = new FakeRemote();
  online = true;
  clock = Date.now();
});

afterEach(async () => {
  await deviceB.delete();
});

describe('mapeamento camelCase ↔ snake_case', () => {
  it('converte números e siglas', () => {
    expect(toSnake('kcalPer100')).toBe('kcal_per_100');
    expect(toSnake('bodyFatPct')).toBe('body_fat_pct');
    expect(toCamel('kcal_per_100')).toBe('kcalPer100');
    expect(toCamel('remind_minutes_before')).toBe('remindMinutesBefore');
  });
});

describe('sync', () => {
  it('alteração offline fica pendente e sobe quando a internet volta, sem duplicar', async () => {
    online = false;
    const a = engineA();
    const n = await newNote('offline');
    await a.sync();
    expect(await a.pendingCount()).toBe(1);
    expect(server.table('notes').size).toBe(0);

    online = true;
    await a.sync();
    await a.sync(); // de novo: não duplica
    expect(server.table('notes').size).toBe(1);
    expect(server.table('notes').get(n.id)?.title).toBe('offline');
    expect((await db.notes.get(n.id))?.dirty).toBe(0);
    expect(await a.pendingCount()).toBe(0);
  });

  it('o que um aparelho grava aparece no outro', async () => {
    const n = await newNote('do celular');
    await engineA().sync();
    await engineB().sync();
    const onB = await deviceB.notes.get(n.id);
    expect(onB?.title).toBe('do celular');
    expect(onB?.dirty).toBe(0);
    // seed global não sobe
    expect(server.table('foods').size).toBe(0);
  });

  it('conflito: vence o updated_at mais novo, nos dois sentidos', async () => {
    const n = await newNote('original');
    const a = engineA();
    const b = engineB();
    await a.sync();
    await b.sync();

    // B edita depois de A, mas A sincroniza por último
    await db.notes.update(n.id, { title: 'edição A', updatedAt: '2099-01-01T10:00:00.000Z', dirty: 1 });
    await deviceB.notes.update(n.id, { title: 'edição B', updatedAt: '2099-01-01T10:05:00.000Z', dirty: 1 });
    await b.sync();
    await a.sync(); // servidor rejeita a de A (mais antiga) e A recebe a de B
    await b.sync();

    expect(server.table('notes').get(n.id)?.title).toBe('edição B');
    expect((await db.notes.get(n.id))?.title).toBe('edição B');
    expect((await deviceB.notes.get(n.id))?.title).toBe('edição B');
  });

  it('pull não sobrescreve alteração local pendente mais nova', async () => {
    const n = await newNote('v1');
    await engineA().sync();
    await engineB().sync();
    await deviceB.notes.update(n.id, { title: 'B mais nova', updatedAt: '2199-01-01T00:00:00.000Z', dirty: 1 });
    // A muda algo e sobe; B puxa antes de enviar
    await noteRepo.update(n.id, { title: 'A' });
    await engineA().sync();
    await engineB().sync();
    expect((await deviceB.notes.get(n.id))?.title).toBe('B mais nova');
    expect(server.table('notes').get(n.id)?.title).toBe('B mais nova');
  });

  it('exclusão propaga entre aparelhos depois da janela do desfazer', async () => {
    const n = await newNote('vai sumir');
    const a = engineA();
    const b = engineB();
    await a.sync();
    await b.sync();
    expect(await deviceB.notes.get(n.id)).toBeTruthy();

    await noteRepo.remove(n.id);
    await a.sync(); // ainda na janela de 6 s: não sobe
    expect(server.table('notes').get(n.id)?.deleted_at).toBeNull();

    clock += 10_000;
    await a.sync();
    expect(server.table('notes').get(n.id)?.deleted_at).toBeTruthy();
    expect(await db.notes.get(n.id)).toBeUndefined(); // apagada de verdade após confirmar

    await b.sync();
    expect(await deviceB.notes.get(n.id)).toBeUndefined();
  });

  it('desfazer dentro da janela não apaga nada', async () => {
    const n = await newNote('fica');
    const a = engineA();
    await a.sync();
    await noteRepo.remove(n.id);
    await noteRepo.restore(n.id);
    clock += 10_000;
    await a.sync();
    expect(server.table('notes').get(n.id)?.deleted_at).toBeNull();
    expect((await noteRepo.get(n.id))?.title).toBe('fica');
  });

  it('fotos sobem antes das linhas e aparecem no outro aparelho', async () => {
    const a = engineA();
    a.setUserId('user-1');
    const ref = await a.photos.save(new Blob([new Uint8Array([9, 9, 9])], { type: 'image/webp' }), 'notes', 'n1');
    expect(ref.path.startsWith('user-1/notes/n1/')).toBe(true);
    await db.notes.add({ id: 'n1', title: 'foto', body: '', checklist: [], color: 'default', pinned: false, photos: [ref], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), dirty: 1 } as Note);
    await a.sync();
    expect(server.photos.has(ref.path)).toBe(true);

    const b = engineB();
    await b.sync();
    const blob = await b.photos.get((await deviceB.notes.get('n1'))!.photos[0].path);
    expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(new Uint8Array([9, 9, 9]));
  });

  it('perfil: id local "me" vira o id do usuário no servidor e volta', async () => {
    await db.profile.put({ id: 'me', name: 'Ana', sex: 'F', birthDate: '1998-01-01', heightCm: 165, weightKg: 60, activity: 'leve', goal: 'manter', kcalGoal: 1900, waterGoalMl: 2100, settings: { glassSizes: [250] }, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', dirty: 1 });
    await engineA().sync();
    expect(server.table('profiles').get('user-1')?.name).toBe('Ana');
    await engineB().sync();
    expect((await deviceB.profile.get('me'))?.name).toBe('Ana');
  });

  it('outbox de lembretes roda em ordem e a última substituição vence', async () => {
    const a = engineA();
    const r = (id: string) => ({ id, eventId: 'e1', fireAt: '2026-12-08T12:00:00.000Z', title: 't', body: 'b', url: '/agenda/e1' });
    online = false;
    await a.outbox.enqueue({ kind: 'reminders.replace', eventId: 'e1', reminders: [r('r1')] });
    await a.outbox.enqueue({ kind: 'reminders.replace', eventId: 'e1', reminders: [r('r2'), r('r3')] });
    await a.sync();
    expect(server.reminders).toHaveLength(0);
    online = true;
    await a.sync();
    expect(server.reminders.map((x) => x.id)).toEqual(['r2', 'r3']);
    expect(await a.outbox.count()).toBe(0);
  });
});
