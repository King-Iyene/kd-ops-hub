import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DaemonSetupGuide } from '../DaemonSetupGuide';

describe('the Crew daemon setup guide in Settings', () => {
  it('says it starts and updates by itself, is permanent, and runs on one PC at a time', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('It starts by itself');
    expect(t).toContain('It updates itself');
    expect(t).toContain('It is permanent');
    expect(t).toContain('Use one PC at a time');
  });

  it('gives the exact commands for a new PC, with placeholders in capitals', () => {
    render(<DaemonSetupGuide />);
    const t = document.body.textContent ?? '';
    expect(t).toContain('git clone https://github.com/King-Iyene/kd-ops-hub.git "<FOLDER>"');
    expect(t).toContain('powershell -ExecutionPolicy Bypass -File install-startup.ps1');
    expect(t).toContain('Get-ScheduledTask -TaskName "KDOps Crew daemon"');
    expect(t).toContain('Unregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false');
    expect(t).toContain('crew-daemon.env');
  });

  it('copies a command to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<DaemonSetupGuide />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Copy:/ })[0]);
    expect(writeText).toHaveBeenCalledWith('git --version\nnode --version\nclaude --version');
  });
});
