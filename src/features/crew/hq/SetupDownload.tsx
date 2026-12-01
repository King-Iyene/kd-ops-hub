// SETTINGS, "Your agents' computer": the one-click setup. Press the button, a single file downloads (KDOps-Agents-Setup.cmd), open it, wait for "Done". It is made in this browser with
// fresh keys inside, so nothing secret is shown. The second button makes the file that stops the agents on an old computer.
import { useState } from 'react';
import { Download, PowerOff } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { buildInstaller, buildRemover, saveTextFile } from '../agentInstaller';
import { useCrewAgents, useIssueToken } from '../useCrew';
import { Btn } from './ui';

export function SetupDownload() {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const issue = useIssueToken();
  const [busy, setBusy] = useState(false);
  const list = agents.data ?? [];

  const setup = async () => {
    if (list.length === 0) return;
    setBusy(true);
    try {
      const keys: Record<string, string> = {};
      for (const a of list) keys[a.slug] = await issue.mutateAsync({ slug: a.slug, label: 'pc daemon' });
      saveTextFile('KDOps-Agents-Setup.cmd', buildInstaller({ origin: window.location.origin, keys }));
      toast({ title: 'The setup file is downloaded', description: 'Open it from your Downloads. If Windows asks, choose More info, then Run anyway.' });
    } catch (e) {
      toast({ title: 'Could not make the setup file', description: (e as Error).message, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Btn tone="go" disabled={busy || list.length === 0} onClick={() => void setup()}><Download className="h-4 w-4" />{busy ? 'Making your setup file…' : 'Set up a computer'}</Btn>
        <span className="text-xs text-muted-foreground">One file. Open it and wait for &ldquo;Done&rdquo;. Nothing to type.</span>
      </div>
      <details className="rounded-xl bg-muted/40 px-3 py-2 text-sm">
        <summary className="cursor-pointer font-semibold">Stop the agents on an old computer</summary>
        <p className="mt-2 text-muted-foreground">Only one computer should run the agents, or two would pick up the same work. On the computer you no longer use, download this file and open it. It stops the agents there and deletes nothing.</p>
        <div className="mt-2"><Btn tone="soft" onClick={() => saveTextFile('KDOps-Agents-Stop.cmd', buildRemover())}><PowerOff className="h-4 w-4" />Download the stop file</Btn></div>
      </details>
    </div>
  );
}
