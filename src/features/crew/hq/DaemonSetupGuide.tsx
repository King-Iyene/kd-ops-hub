// SETTINGS, at the top: how the agents work and what to do, in plain words. No commands, no folders, no code: the website is the control panel, the agents live on one computer,
// and setting up that computer is one button and one file.
import { Eyebrow, HqCard } from './ui';

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">{n}</span>
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="font-bold">{title}</p>
        <div className="space-y-1 text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

const SOLUTIONS: { q: string; a: React.ReactNode }[] = [
  { q: 'The agents all show Offline, or the computer is not connected', a: <>The computer that runs them is off, asleep, has lost the internet, or the agents stopped. Wake or switch on the computer: the agents start again by themselves within about 2 minutes (they are checked every 2 minutes and restart when it wakes). If they do not, double-click <b>Start KD Ops agents</b> on that computer&rsquo;s desktop. It is safe to press as often as you like. The setup also stops the computer going to sleep while it is plugged in; closing the lid or choosing Sleep by hand still pauses the agents until it wakes.</> },
  { q: 'One agent never answers, or says its key was rejected', a: <>Its key was switched off. Press <b>Set up a computer</b> again on that computer. It makes fresh keys and the agents carry on. Nothing is lost.</> },
  { q: 'The Claude account says &ldquo;Not signed in&rdquo;', a: <>Open <b>Claude account</b> below and press <b>Sign in again</b>. A sign-in page opens on the agents&rsquo; computer. Log in once more. Until then the agents use the computer&rsquo;s normal Claude login, so nothing stops.</> },
  { q: 'I want to use another Claude account', a: <>Open <b>Claude account</b> below, add it with its email, press <b>Sign in</b>, then pick it in the box <b>Account the agents use</b>. All agents use the one you pick. If it runs out of usage they wait, and nothing is done twice; switch the account here, or they carry on when it resets.</> },
  { q: 'I got a new computer, or Windows was reinstalled', a: <>On that computer, open this page and press <b>Set up a computer</b>. Then, on the old computer, use <b>Stop the agents on an old computer</b>. Sign in your Claude accounts again on the new one.</> },
  { q: 'It says the agents run on two computers', a: <>On the one you do not use, use <b>Stop the agents on an old computer</b>. The warning goes away by itself within 15 minutes.</> },
  { q: 'Windows warns about the setup file', a: <>That is normal for a file made by a website. Choose <b>More info</b>, then <b>Run anyway</b>. The file only installs the agents.</> },
  { q: 'Something went wrong while setting up', a: <>The window shows a red line saying what. Take a screenshot of it and send it to Claude. Nothing is broken: you can open the file again.</> },
];

export function DaemonSetupGuide() {
  return (
    <HqCard flat className="hq-pad" aria-label="How to use the agents">
      <Eyebrow>How it works</Eyebrow>
      <h2 className="mt-1 text-lg font-bold">Start here</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        <li>This website is your <b>control panel</b>. Use it from any device.</li>
        <li>Your agents live on <b>one computer</b> and work while it is <b>on</b>. They start by themselves when Windows starts and keep themselves up to date.</li>
        <li>So: keep that computer on, and write to an agent as normal. You never type a command.</li>
      </ul>

      <h3 className="mt-5 text-sm font-bold">Set up a computer (once)</h3>
      <ol className="divide-y divide-border">
        <Step n={1} title="Press the button">On the computer that should run the agents, open this page and press <b>Set up a computer</b> (just above).</Step>
        <Step n={2} title="Open the file">A file called <b>KDOps-Agents-Setup.cmd</b> downloads. Open it (double-click). If Windows asks, choose <b>More info</b>, then <b>Run anyway</b>.</Step>
        <Step n={3} title="Wait for &ldquo;Done&rdquo;">A black window shows 5 steps. It may open a Claude sign-in page: log in with the account the agents should use. When it says <b>Done</b>, close it. Here, the computer shows as <b>connected</b> within a minute.</Step>
      </ol>
      <p className="mt-1 text-xs text-muted-foreground">You do not need the code on that computer. Arthur reads the code online.</p>

      <h3 className="mt-5 text-sm font-bold">If something looks wrong</h3>
      <ul className="mt-2 space-y-2">
        {SOLUTIONS.map((x) => (
          <li key={x.q} className="rounded-xl border p-3 text-sm">
            <p className="font-bold">{x.q}</p>
            <p className="mt-1 text-muted-foreground">{x.a}</p>
          </li>
        ))}
      </ul>
    </HqCard>
  );
}
