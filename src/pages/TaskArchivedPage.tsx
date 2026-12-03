import { Link } from 'react-router-dom';
import { Archive, ArchiveRestore, ListChecks, Loader2, Table2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/store/authStore';
import { errorMessage } from '@/lib/db-errors';
import { Button } from '@/components/ui/button';
import { useArchiveTaskItem, useArchivedTaskItems } from '@/queries/useTaskModule';

type Kind = 'folder' | 'list' | 'table';

const when = (d?: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Everything that has been archived: whole spaces, and lists and tables archived on their own. Each one can be opened to read, or restored.
const TaskArchivedPage = () => {
  usePageTitle('Archived · Task');
  const { toast } = useToast();
  const { profile } = useAuthStore();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const { data, isLoading } = useArchivedTaskItems();
  const archive = useArchiveTaskItem();

  const restore = (kind: Kind, id: string, name: string) =>
    archive.mutate({ kind, id, archived: false }, {
      onSuccess: () => toast({ title: 'Restored', description: `"${name}" is back in the sidebar.` }),
      onError: (e) => toast({ title: 'Could not restore it', description: errorMessage(e), variant: 'destructive' }),
    });
  const restoreBtn = (kind: Kind, id: string, name: string) => isAdmin ? (
    <Button size="sm" variant="outline" disabled={archive.isPending} onClick={() => restore(kind, id, name)}>
      <ArchiveRestore className="mr-1.5 h-3.5 w-3.5" />Restore
    </Button>
  ) : null;

  const empty = !isLoading && data.folders.length === 0 && data.lists.length === 0 && data.tables.length === 0;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight"><Archive className="h-5 w-5 text-muted-foreground" aria-hidden />Archived</h1>
        <p className="mt-1 text-sm text-muted-foreground">Finished projects live here. Nothing is deleted: open one to read it, or restore it to put it back in the sidebar.{isAdmin ? '' : ' Only an admin can restore.'}</p>
      </div>
      {isLoading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : null}
      {empty ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nothing is archived. Archive a space, list or table from its menu in the sidebar when a project is done.</p> : null}

      {data.folders.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Spaces</h2>
          <ul className="space-y-2">
            {data.folders.map((f) => {
              const inside = data.listsInFolder(f.id);
              return (
                <li key={f.id} className="rounded-xl border border-border bg-card p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1"><span className="font-semibold">{f.name}</span><span className="ml-2 text-xs text-muted-foreground">archived {when((f as { archived_at?: string | null }).archived_at)} · {inside.length} list{inside.length === 1 ? '' : 's'}</span></span>
                    {restoreBtn('folder', f.id, f.name)}
                  </div>
                  {inside.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {inside.map((l) => <li key={l.id}><Link to={`/task/list/${l.id}`} className="inline-flex items-center gap-1.5 rounded-md bg-muted/60 px-2 py-1 text-xs hover:bg-muted"><ListChecks className="h-3 w-3" aria-hidden />{l.name}</Link></li>)}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {data.lists.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Lists</h2>
          <ul className="space-y-2">
            {data.lists.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
                <ListChecks className="h-4 w-4 text-muted-foreground" aria-hidden />
                <Link to={`/task/list/${l.id}`} className="min-w-0 flex-1 hover:underline"><span className="font-semibold">{l.name}</span><span className="ml-2 text-xs text-muted-foreground">in {data.folderName(l.folder_id)} · archived {when((l as { archived_at?: string | null }).archived_at)}</span></Link>
                {restoreBtn('list', l.id, l.name)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.tables.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Tables</h2>
          <ul className="space-y-2">
            {data.tables.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
                <Table2 className="h-4 w-4 text-muted-foreground" aria-hidden />
                <Link to={`/task/table/${t.id}`} className="min-w-0 flex-1 hover:underline"><span className="font-semibold">{t.name}</span><span className="ml-2 text-xs text-muted-foreground">in {data.folderName(t.folder_id)} · archived {when((t as { archived_at?: string | null }).archived_at)}</span></Link>
                {restoreBtn('table', t.id, t.name)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
};

export default TaskArchivedPage;
