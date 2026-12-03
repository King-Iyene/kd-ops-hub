import { describe, expect, it } from 'vitest';
import { activeChildren, activeFolders, archivedItems } from '../archive';

const f = (id: string, archived_at: string | null = null) => ({ id, archived_at });
const l = (id: string, folder_id: string, archived_at: string | null = null) => ({ id, folder_id, archived_at });

describe('what archiving hides', () => {
  const folders = [f('a'), f('b', '2026-12-01')];
  const lists = [l('a1', 'a'), l('a2', 'a', '2026-12-02'), l('b1', 'b'), l('b2', 'b', '2026-11-30')];

  it('drops archived spaces', () => {
    expect(activeFolders(folders).map((x) => x.id)).toEqual(['a']);
  });
  it('drops archived lists and every list of an archived space', () => {
    expect(activeChildren(lists, folders).map((x) => x.id)).toEqual(['a1']);
  });
  it('treats a row without the column (before the database change) as active', () => {
    expect(activeChildren([{ id: 'x', folder_id: 'a' }], [{ id: 'a' }]).map((x) => x.id)).toEqual(['x']);
  });
  it('lists on the Archived page: whole spaces, and lists archived on their own inside an active space (not the ones swept up by an archived space)', () => {
    const found = archivedItems(folders, lists, []);
    expect(found.folders.map((x) => x.id)).toEqual(['b']);
    expect(found.lists.map((x) => x.id)).toEqual(['a2']);
  });
  it('restoring the space brings back its lists exactly as they were', () => {
    const restored = [f('a'), f('b')];
    expect(activeChildren(lists, restored).map((x) => x.id)).toEqual(['a1', 'b1']);   // b2 was archived on its own and stays archived
  });
});
