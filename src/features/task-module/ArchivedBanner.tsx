import { Archive } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/store/authStore';
import { errorMessage } from '@/lib/db-errors';
import { Button } from '@/components/ui/button';
import { useArchiveTaskItem } from '@/queries/useTaskModule';

/** Shown on top of a list or table that has been archived: it is still readable, and an admin can bring it back. */
export function ArchivedBanner({ kind, id, name }: { kind: 'list' | 'table'; id: string; name: string }) {
  const { toast } = useToast();
  const { profile } = useAuthStore();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const archive = useArchiveTaskItem();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <Archive className="h-4 w-4 text-amber-600" aria-hidden />
      <span className="min-w-0 flex-1">This {kind} is archived. It is hidden from the sidebar and from pickers, but nothing in it is lost.</span>
      {isAdmin ? (
        <Button size="sm" variant="outline" disabled={archive.isPending}
          onClick={() => archive.mutate({ kind, id, archived: false }, {
            onSuccess: () => toast({ title: 'Restored', description: `"${name}" is back in the sidebar.` }),
            onError: (e) => toast({ title: 'Could not restore it', description: errorMessage(e), variant: 'destructive' }),
          })}>Restore</Button>
      ) : null}
    </div>
  );
}
