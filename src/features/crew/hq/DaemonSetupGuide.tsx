// SETTINGS, at the top: how to use the agents, in plain steps. The website is only the control panel; the agents run on a PC by a small program (the "daemon").
// Placeholders are in capitals inside angle brackets, for example <FOLDER>: replace them with your own value before running a command.
import { useState } from 'react';
import { Btn, Eyebrow, HqCard } from './ui';

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(children); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* the text is selectable: copy it by hand */ }
  };
  return (
    <div className="mt-1.5 flex items-start gap-2">
      <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-xs [overflow-wrap:anywhere]"><code>{children}</code></pre>
      <Btn tone="ghost" aria-label={`Copy: ${children.split('\n')[0]}`} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Btn>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{n}</span>
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="font-bold">{title}</p>
        <div className="space-y-1 text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

type Problem = { see: string; why: string; fix: React.ReactNode; code?: string };
const RESTART = 'Stop-ScheduledTask -TaskName "KDOps Crew daemon"\nGet-CimInstance Win32_Process -Filter "Name = \'node.exe\'" | Where-Object { $_.CommandLine -like "*crew-daemon.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }\nStart-ScheduledTask -TaskName "KDOps Crew daemon"';
const PROBLEMS: Problem[] = [
  { see: 'An agent says "its access key is rejected (401)", or one agent never answers while the others do',
    why: 'That agent\'s key was switched off (for example Revoke was pressed on its page), or it never had one.',
    fix: <>Do step 3 again: press <b>Download keys for the PC</b> and put the new <code>crew-daemon.env</code> in the daemon folder, replacing the old one. The daemon picks it up by itself within half a minute. No restart.</> },
  { see: 'The Claude accounts card says "The PC has not answered yet"',
    why: 'The daemon is not running: the PC is off, asleep, or the daemon stopped.',
    fix: <>Turn the PC on and wake it. Run the check in step 5. If it does not say Running, restart it:</>, code: RESTART },
  { see: 'You write to an agent and nothing happens for a long time',
    why: 'The PC is asleep or off, or the agent is "held back" because the day\'s token budget is used up (the Token usage page says so).',
    fix: <>Wake the PC and set Windows to never sleep while plugged in (Settings &rarr; System &rarr; Power). If it is the budget, raise it in <b>Agents &rarr; Token usage &rarr; Daily limit</b>.</> },
  { see: 'The Claude account says "Not signed in" (it worked before)',
    why: 'The login expired, which happens now and then.',
    fix: <>Press <b>Sign in again</b> on the account. Claude&rsquo;s login page opens on the PC. Log in once more. Until then the agents use the PC&rsquo;s normal login, so nothing stops.</> },
  { see: 'You pressed Sign in but no login page opened',
    why: 'The daemon is not running, or it is an old version.',
    fix: <>Run the check in step 5. If it is not Running, restart it (the lines above). If it still does not open, double-click <code>update-crew-daemon.cmd</code> in the daemon folder, then press Sign in again.</> },
  { see: 'PowerShell says "git pull" cannot continue because of local changes',
    why: 'A file in the code folder was edited on this PC.',
    fix: <>Do not force it. Copy the error message and send it to Claude. The daemon will not update until it is sorted.</> },
  { see: 'PowerShell says crew-daemon.env is missing',
    why: 'The keys file is not in the daemon folder.',
    fix: <>Do step 3 again and make sure the file is inside <code>&lt;FOLDER&gt;\tools\crew-daemon</code>, not in Downloads.</> },
  { see: 'You want the newest daemon right now',
    why: 'It updates itself every 10 minutes, so normally you wait.',
    fix: <>Double-click <code>update-crew-daemon.cmd</code> in <code>&lt;FOLDER&gt;\tools\crew-daemon</code>.</> },
  { see: 'Agents answer twice, or tasks seem to be picked up by two places',
    why: 'The daemon is running on two PCs.',
    fix: <>Switch the old PC off with the lines in &ldquo;Moving to a new PC&rdquo; below.</> },
];


type Situation = { q: string; steps: React.ReactNode[]; code?: string };
const SITUATIONS: Situation[] = [
  { q: 'Which Claude account are the agents using? Can I switch?',
    steps: [
      <>Open <b>Agents &rarr; Token usage &rarr; Claude accounts</b>. The box <b>Account the agents use</b> shows it.</>,
      <><b>The PC&rsquo;s normal login</b> means whichever account Claude is signed in to on the PC. Any other name is an account you added here.</>,
      <>To switch, pick another name in that box. It must say <b>Signed in</b>. The next task uses it. Pick <b>The PC&rsquo;s normal login</b> to go back.</>,
    ] },
  { q: 'I give someone else my PC, or I use a new PC. How do they start the agents?',
    steps: [
      <>On that PC, do <b>Set up a PC, once</b> above, steps 1 to 5, in order.</>,
      <>Then do &ldquo;Moving to a new PC&rdquo; step 2 on the old PC, so only one PC runs the agents.</>,
    ] },
  { q: 'I formatted my PC (Windows was reinstalled). How do I start again?',
    steps: [
      <>Everything on the PC is gone, so do <b>Set up a PC, once</b> again, steps 1 to 5.</>,
      <>In step 3, press <b>Download keys for the PC</b> again to get a fresh <code>crew-daemon.env</code>.</>,
      <>Sign your Claude accounts in again (step 6). Nothing else is lost: the agents&rsquo; memory lives online, not on the PC.</>,
    ] },
  { q: 'The internet went off, or the PC restarted. Do I have to do anything?',
    steps: [
      <>No. When the PC is back on and online, the daemon starts by itself and picks up the waiting messages.</>,
      <>To be sure, run the check in step 5. It should say <b>Running</b>.</>,
    ], code: 'Get-ScheduledTask -TaskName "KDOps Crew daemon" | Select-Object State' },
  { q: 'I want to stop the agents for a while.',
    steps: [
      <>On the PC, in PowerShell, paste the line below. Nothing is deleted.</>,
      <>To start again, paste the second line.</>,
    ], code: 'Stop-ScheduledTask -TaskName "KDOps Crew daemon"\n# to start again:\nStart-ScheduledTask -TaskName "KDOps Crew daemon"' },
];

const Sees = ({ children }: { children: React.ReactNode }) => <p className="rounded-md bg-emerald-500/10 px-2 py-1 text-xs text-foreground"><b>You will see:</b> {children}</p>;

export function DaemonSetupGuide() {
  return (
    <HqCard flat className="hq-pad" aria-label="How to use the agents">
      <Eyebrow>How to use the agents</Eyebrow>
      <h2 className="mt-1 text-lg font-bold">Start here</h2>

      <div className="mt-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
        <p className="font-bold">The short answer</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>This website is the <b>control panel</b>. You can open it in any browser, on any device.</li>
          <li>The agents do their work on <b>one PC</b>, through a small program called the <b>daemon</b>. It starts by itself when that PC starts, and updates itself.</li>
          <li>So: <b>keep that PC on</b>, then use the website as normal. Write to an agent in Today or Work, and it answers.</li>
          <li>You do <b>not</b> download keys or run commands each day. You only do that <b>once</b> for a PC (below), or when an agent says its key was rejected.</li>
        </ul>
      </div>

      <h3 className="mt-5 text-sm font-bold">Set up a PC, once</h3>
      <p className="text-sm text-muted-foreground">Do these steps in order. In the commands, replace <b>&lt;FOLDER&gt;</b> with the folder where you keep the code, for example <code>D:\MyFolder\kd-ops-hub</code>. Type the folder you really use. Keep the quote marks.</p>
      <ol className="divide-y divide-border">
        <Step n={1} title="Install three programs on the PC">
          <p>Git, Node (version 20 or newer) and Claude Code. Install Claude Code the way you did before, then type <code>claude</code> in a window once and sign in with your main account.</p>
          <p>To check they work, open <b>PowerShell</b> (press the Windows key, type PowerShell, press Enter) and paste:</p>
          <Code>{'git --version\nnode --version\nclaude --version'}</Code>
          <Sees>three version numbers, one under each other.</Sees>
        </Step>
        <Step n={2} title="Put the code on the PC">
          <p>In PowerShell, paste this (it makes the folder and downloads the code into it):</p>
          <Code>{'git clone https://github.com/King-Iyene/kd-ops-hub.git "<FOLDER>"'}</Code>
          <Sees>a few lines of progress, ending without an error. Skip this step if the folder already exists.</Sees>
        </Step>
        <Step n={3} title="Download the keys">
          <p>The keys are what let each agent talk to the system. On <b>this page</b>, scroll to <b>Run the executives on this PC</b> and press <b>Download keys for the PC</b>.</p>
          <p>A file called <code>crew-daemon.env</code> lands in your <b>Downloads</b> folder. Move it into <code>&lt;FOLDER&gt;\tools\crew-daemon</code>. If a file with that name is already there, replace it. Keep it private: never send it to anyone.</p>
          <Sees>the file sitting inside the <code>crew-daemon</code> folder.</Sees>
        </Step>
        <Step n={4} title="Start the daemon (this also makes it start by itself, for good)">
          <p>In PowerShell, paste these two lines, one at a time:</p>
          <Code>{'cd "<FOLDER>\\tools\\crew-daemon"\npowershell -ExecutionPolicy Bypass -File install-startup.ps1'}</Code>
          <Sees>a last line saying &ldquo;The Crew daemon is installed and running&rdquo;. After this it starts whenever you sign in to Windows, restarts if it stops, and keeps itself up to date. You never start it by hand again.</Sees>
        </Step>
        <Step n={5} title="Check that it is running">
          <Code>{'Get-ScheduledTask -TaskName "KDOps Crew daemon" | Select-Object State\nGet-Content "<FOLDER>\\tools\\crew-daemon\\crew-daemon.log" -Tail 20'}</Code>
          <Sees>&ldquo;Running&rdquo; from the first line. The log shows lines such as &ldquo;Crew daemon started&rdquo;.</Sees>
        </Step>
        <Step n={6} title="Sign in your Claude account (only if you use more than one)">
          <p>Go to <b>Agents &rarr; Token usage &rarr; Claude accounts</b>. Add the account (a name, and the email you sign in with). Claude&rsquo;s login page opens on the PC within about 30 seconds: log in there. The card then says <b>Signed in</b>. Pick it in the <b>Account the agents use</b> dropdown to switch to it, and pick <b>The PC&rsquo;s normal login</b> to go back. If a login ever expires, press <b>Sign in again</b>.</p>
        </Step>
      </ol>


      <h3 className="mt-5 text-sm font-bold">&ldquo;What do I do if&hellip;&rdquo; (step by step)</h3>
      <p className="text-sm text-muted-foreground">Find your situation and do the steps in order. Words in capitals inside &lt; &gt; are examples: type your own.</p>
      <ul className="mt-2 space-y-3">
        {SITUATIONS.map((x) => (
          <li key={x.q} className="rounded-xl border p-3 text-sm">
            <p className="font-bold">{x.q}</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">{x.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
            {x.code ? <Code>{x.code}</Code> : null}
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-sm font-bold">Problems you may meet, and how to fix them</h3>
      <p className="text-sm text-muted-foreground">Find the line that looks like what you see.</p>
      <ul className="mt-2 space-y-3">
        {PROBLEMS.map((x) => (
          <li key={x.see} className="rounded-xl border p-3 text-sm">
            <p className="font-bold">You see: <span className="font-normal">{x.see}</span></p>
            <p className="mt-1 text-muted-foreground"><b className="text-foreground">Why:</b> {x.why}</p>
            <p className="mt-1 text-muted-foreground"><b className="text-foreground">Fix:</b> {x.fix}</p>
            {x.code ? <Code>{x.code}</Code> : null}
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-sm font-bold">Moving to a new PC</h3>
      <ol className="divide-y divide-border">
        <Step n={1} title="Set the new PC up">Do steps 1 to 5 above on the new PC. Step 3 gives it its own fresh keys.</Step>
        <Step n={2} title="Switch the old PC off">Only one PC should run the daemon, or two PCs would both pick up the same work. On the <b>old</b> PC, in PowerShell:
          <Code>{'Stop-ScheduledTask -TaskName "KDOps Crew daemon" -ErrorAction SilentlyContinue\nUnregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false\nGet-CimInstance Win32_Process -Filter "Name = \'node.exe\'" | Where-Object { $_.CommandLine -like "*crew-daemon.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }'}</Code>
        </Step>
        <Step n={3} title="Sign your Claude accounts in again on the new PC">A sign-in lives on the PC where you did it, so on the new PC press <b>Sign in</b> on each account (step 6 above).</Step>
      </ol>
    </HqCard>
  );
}
