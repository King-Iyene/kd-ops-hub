// Archiving is only a date on the row (archived_at). These helpers say what is visible: an archived space hides everything inside it
// without touching its lists' own state, so restoring the space brings back exactly what was there.
type Row = { id: string; archived_at?: string | null };
type Child = { folder_id: string; archived_at?: string | null };

export const isArchived = (r: { archived_at?: string | null }): boolean => !!r.archived_at;

/** Spaces that are not archived. */
export const activeFolders = <T extends Row>(folders: T[]): T[] => folders.filter((f) => !isArchived(f));

/** Lists or tables that are not archived themselves and whose space is not archived either. */
export function activeChildren<T extends Child>(items: T[], folders: Row[]): T[] {
  const gone = new Set(folders.filter(isArchived).map((f) => f.id));
  return items.filter((i) => !isArchived(i) && !gone.has(i.folder_id));
}

/** What the Archived page lists: whole archived spaces, plus lists and tables archived on their own inside a space that is still active. */
export function archivedItems<L extends Child, T extends Child>(folders: Row[], lists: L[], tables: T[]) {
  const active = new Set(activeFolders(folders).map((f) => f.id));
  return {
    folders: folders.filter(isArchived),
    lists: lists.filter((l) => isArchived(l) && active.has(l.folder_id)),
    tables: tables.filter((t) => isArchived(t) && active.has(t.folder_id)),
  };
}
