import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DaemonSetupGuide } from '../DaemonSetupGuide';

describe('the "How it works" guide in Settings', () => {
  const text = () => { render(<DaemonSetupGuide />); return document.body.textContent ?? ''; };
  it('explains it in plain words: the website is the control panel, the agents live on one computer, nothing to type', () => {
    const t = text();
    for (const x of ['Start here', 'control panel', 'one computer', 'You never type a command', 'Set up a computer (once)', 'Press the button', 'Open the file', 'Done']) expect(t).toContain(x);
  });
  it('has no command, folder, repo or code anywhere', () => {
    const t = text();
    expect(t).not.toMatch(/PowerShell|git clone|<FOLDER>|node |\.ps1|\.env|G:\\|npm |cd "/);
    expect(t).toContain('Arthur reads the code online');
  });
  it('answers the everyday situations in plain words', () => {
    const t = text();
    for (const x of ['All show Offline', 'key was rejected', 'Not signed in', 'another Claude account', 'new computer, or Windows was reinstalled', 'two computers', 'Windows warns', 'Something went wrong while setting up']) expect(t.toLowerCase()).toContain(x.toLowerCase());
  });
});
