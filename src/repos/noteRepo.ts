import { db } from '../db/schema';
import type { Note } from '../db/types';
import { matches } from '../domain/text';
import { makeRepo } from './base';

const base = makeRepo<Note>(db.notes);

export const isNoteEmpty = (n: Pick<Note, 'title' | 'body' | 'checklist' | 'photos'>) =>
  !n.title.trim() && !n.body.trim() && n.checklist.length === 0 && n.photos.length === 0;

export const noteRepo = {
  ...base,

  /** Fixadas primeiro; depois as editadas mais recentemente. Busca em título, corpo e checklist. */
  async list(query = ''): Promise<Note[]> {
    const all = await base.all();
    const q = query.trim();
    return all
      .filter((n) => !q || matches([n.title, n.body, ...n.checklist.map((c) => c.text)].join(' '), q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  },

  async pinned(max = 3): Promise<Note[]> {
    return (await this.list()).filter((n) => n.pinned).slice(0, max);
  }
};
