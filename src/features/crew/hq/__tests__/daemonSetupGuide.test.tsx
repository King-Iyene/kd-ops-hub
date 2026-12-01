import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DaemonSetupGuide } from '../DaemonSetupGuide';

describe('the "How to use the agents" guide in Settings', () => {
  it('answers first: the website is the control panel, the PC must be on, and no daily commands', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('Start here');
    expect(t).toContain('control panel');
    expect(t).toContain('keep that PC on');
    expect(t).toContain('starts by itself');
    expect(t).toContain('updates itself');
    expect(t).toContain('only do that once');
  });

  it('has the six set-up steps with the exact commands and what you will see', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('git clone https://github.com/King-Iyene/kd-ops-hub.git "<FOLDER>"');
    expect(t).toContain('powershell -ExecutionPolicy Bypass -File install-startup.ps1');
    expect(t).toContain('Get-ScheduledTask -TaskName "KDOps Crew daemon"');
    expect(t).toContain('Download keys for the PC');
    expect(t).toContain('crew-daemon.env');
    expect(screen.getAllByText(/You will see:/).length).toBeGreaterThanOrEqual(4);
  });

  it('says what to do when a key is rejected (401), when the PC has not answered, and when moving to a new PC', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('Problems you may meet, and how to fix them');
    expect(t).toContain('rejected (401)');
    expect(t).toContain('No restart');
    expect(t).toContain('The PC has not answered yet');
    expect(t).toContain('Not signed in');
    expect(t).toContain('held back');
    expect(screen.getAllByText(/^Why:/).length).toBeGreaterThanOrEqual(8);
    expect(t).toContain('Moving to a new PC');
    expect(t).toContain('Unregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false');
  });

  it('copies a command to the clipboard', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<DaemonSetupGuide />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Copy:/ })[0]);
    expect(writeText).toHaveBeenCalledWith('git --version\nnode --version\nclaude --version');
  });

  it('answers the everyday situations step by step, with placeholders and no personal folder', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('What do I do if');
    expect(t).toContain('Which Claude account are the agents using');
    expect(t).toContain('I formatted my PC');
    expect(t).toContain('give someone else my PC');
    expect(t).toContain('The internet went off');
    expect(t).toContain('stop the agents for a while');
    expect(t).not.toContain('G:\\GitHub Repos');
  });
});
