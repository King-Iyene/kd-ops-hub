import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCrewAgents, useOfficeToolSlugs, useSetOfficeToolSlugs } from '@/features/crew/useCrew';
import { useToast } from '@/hooks/use-toast';

const first = (name: string) => name.trim().split(/\s+/)[0] || name;

/** Who may use Zoho Sheet, Docs and Meeting: the owner's list. Everyone else is refused by the database with a plain sentence. */
export function OfficeAgents() {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const allowed = useOfficeToolSlugs();
  const save = useSetOfficeToolSlugs();
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => { if (allowed.data) setPicked(allowed.data); }, [allowed.data]);
  if (allowed.isLoading || allowed.isError || agents.isLoading) return null;
  const list = (agents.data ?? []).filter((a) => a.active);
  const saved = allowed.data ?? [];
  const dirty = [...picked].sort().join() !== [...saved].sort().join();
  const names = list.filter((a) => saved.includes(a.slug)).map((a) => first(a.name));
  const toggle = (slug: string) => setPicked((cur) => (cur.includes(slug) ? cur.filter((x) => x !== slug) : [...cur, slug]));
  return (
    <section aria-label="Who may use it" className="space-y-2.5 rounded-xl border p-3.5" data-testid="office-agents">
      <h3 className="text-sm font-semibold">Who may use it</h3>
      <p className="text-xs text-muted-foreground" data-testid="office-agents-now">{names.length > 0 ? `Who may use it: ${names.join(', ')}.` : 'Nobody may use it yet.'} Every other agent gets a plain refusal from the database: this tool is for the operations and task team.</p>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {list.map((a) => (
          <li key={a.slug}>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={picked.includes(a.slug)} onChange={() => toggle(a.slug)} aria-label={`Allow ${first(a.name)} to use Zoho Sheet, Docs and Meeting`} />
              {first(a.name)} <span className="text-xs text-muted-foreground">{a.title}</span>
            </label>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="outline" disabled={!dirty || save.isPending} onClick={() => save.mutate(picked, {
        onSuccess: () => toast({ title: 'Saved: who may use Zoho Sheet, Docs and Meeting' }),
        onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
      })}>Save who may use it</Button>
    </section>
  );
}
