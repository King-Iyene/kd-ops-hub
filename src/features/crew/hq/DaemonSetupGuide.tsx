// SETTINGS > "Set up the Crew daemon on a PC": what the daemon is, that it starts and updates itself for good, and the exact steps and commands for a new PC.
// Placeholders are written in capitals inside angle brackets, for example <FOLDER>: replace them with your own value before running a command.
import { useState } from 'react';
import { Btn, Eyebrow, HqCard } from './ui';

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(children); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* the text is selectable: copy it by hand */ }
  };
  return (
    <div className="mt-1 flex items-start gap-2">
      <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-xs [overflow-wrap:anywhere]"><code>{children}</code></pre>
      <Btn tone="ghost" aria-label={`Copy: ${children.split('\n')[0]}`} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Btn>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="space-y-1 py-3">
      <p className="text-sm font-bold"><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-xs text-primary">{n}</span>{title}</p>
      <div className="space-y-1 pl-7 text-sm text-muted-foreground">{children}</div>
    </li>
  );
}

export function DaemonSetupGuide() {
  return (
    <HqCard flat className="hq-pad" aria-label="Set up the Crew daemon on a PC">
      <Eyebrow>Set up the Crew daemon on a PC</Eyebrow>
      <p className="mt-1 text-sm text-muted-foreground">The daemon is the small program on a PC that runs the agents with your Claude login. Replace anything in <b>&lt;CAPITALS&gt;</b> with your own value.</p>

      <details open className="mt-3 rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-bold">How it works (read once)</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li><b>It starts by itself</b> every time you sign in to Windows, and starts again by itself if it stops. You never start it by hand.</li>
          <li><b>It updates itself</b> from the newest version every 10 minutes and restarts when no agent is working. You never update it by hand.</li>
          <li><b>It is permanent</b> until you remove it (the last section). The setup below is done once per PC.</li>
          <li><b>The PC must be on</b> and signed in to Windows for the agents to run. Nothing runs while it is off.</li>
          <li><b>Use one PC at a time.</b> Two PCs running it would both pick up the same tasks. When you move to a new PC, stop the old one.</li>
          <li>Each Claude account&rsquo;s sign-in lives on the PC where you signed it in, so on a new PC you sign each account in again (step 6).</li>
        </ul>
      </details>

      <h3 className="mt-4 text-sm font-bold">Set up a new PC</h3>
      <ol className="divide-y divide-border">
        <Step n={1} title="Install the three programs">
          <p>Git, Node 20 or newer, and Claude Code (install it the same way you did on your first PC, then run <code>claude</code> once and sign in with your main account). Check them:</p>
          <Code>{'git --version\nnode --version\nclaude --version'}</Code>
        </Step>
        <Step n={2} title="Get the code">
          <p>Pick a folder for it, for example <code>G:\GitHub Repos\kd-ops-hub</code>. That folder is your <b>&lt;FOLDER&gt;</b> below.</p>
          <Code>{'git clone https://github.com/King-Iyene/kd-ops-hub.git "<FOLDER>"'}</Code>
        </Step>
        <Step n={3} title="Get the keys for this PC">
          <p>On this page, in <b>Daemon keys</b>, press <b>Download keys for the PC</b>. It saves <code>crew-daemon.env</code>. Move that file into <code>&lt;FOLDER&gt;\tools\crew-daemon</code>. Keep it private: never send or share it.</p>
          <p>If your folders are not the usual ones, add these lines to that file (optional):</p>
          <Code>{'ENGINEER_REPO_DIR=<FOLDER>\nENGINEER_WORK_DIR=<WORK FOLDER, for example C:/Users/YOU/crew-work>\nACCOUNTS_DIR=<ACCOUNTS FOLDER, for example C:/Users/YOU/crew-accounts>'}</Code>
        </Step>
        <Step n={4} title="Install it (once)">
          <p>Open PowerShell and run these two lines. The second one starts the daemon now and sets it to start with Windows and update itself:</p>
          <Code>{'cd "<FOLDER>\\tools\\crew-daemon"\npowershell -ExecutionPolicy Bypass -File install-startup.ps1'}</Code>
          <p>It ends with &ldquo;The Crew daemon is installed and running&rdquo;.</p>
        </Step>
        <Step n={5} title="Check that it is running">
          <Code>{'Get-ScheduledTask -TaskName "KDOps Crew daemon" | Select-Object State\nGet-Content "<FOLDER>\\tools\\crew-daemon\\crew-daemon.log" -Tail 20'}</Code>
          <p>The first shows <b>Running</b>. The log should say &ldquo;Crew daemon started&rdquo;.</p>
        </Step>
        <Step n={6} title="Sign your Claude accounts in on this PC">
          <p>Open <b>Agents &rarr; Token usage &rarr; Claude accounts</b>. An account that is not signed in on this PC shows <b>Not signed in</b>. Press <b>Sign in</b> (or <b>Sign in again</b>): within about 30 seconds Claude&rsquo;s login page opens on this PC. Log in with that account&rsquo;s email. The card then shows <b>Signed in</b> and you can press <b>Use this</b>. Your own Claude Code login is never touched.</p>
        </Step>
      </ol>

      <h3 className="mt-4 text-sm font-bold">Moving to a new PC: stop the old one</h3>
      <p className="text-sm text-muted-foreground">On the <b>old</b> PC, in PowerShell, stop it and remove the automatic start:</p>
      <Code>{'Stop-ScheduledTask -TaskName "KDOps Crew daemon" -ErrorAction SilentlyContinue\nUnregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false\nGet-CimInstance Win32_Process -Filter "Name = \'node.exe\'" | Where-Object { $_.CommandLine -like "*crew-daemon.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }'}</Code>

      <h3 className="mt-4 text-sm font-bold">If something is wrong</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li><b>Restart it:</b></li>
      </ul>
      <Code>{'Stop-ScheduledTask -TaskName "KDOps Crew daemon"\nStart-ScheduledTask -TaskName "KDOps Crew daemon"'}</Code>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li><b>Update it right now</b> (it normally does this itself every 10 minutes): double-click <code>update-crew-daemon.cmd</code> in <code>&lt;FOLDER&gt;\tools\crew-daemon</code>.</li>
        <li><b>An account says &ldquo;The PC has not answered yet&rdquo;:</b> the daemon is not running on a PC that is on. Check step 5.</li>
        <li><b>A message that <code>crew-daemon.env</code> is missing:</b> repeat step 3.</li>
        <li><b>Turn the self-update off:</b> add <code>AUTO_UPDATE=0</code> to <code>crew-daemon.env</code>.</li>
      </ul>
    </HqCard>
  );
}
