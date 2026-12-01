import { describe, expect, it } from 'vitest';
import { AGENT_FILES_ID, buildInstaller, buildRemover } from '../agentInstaller';

const keys = { cfo: 'crew_' + 'a'.repeat(48), finance_head: 'crew_' + 'b'.repeat(48) };

describe('the one-click setup file', () => {
  const t = buildInstaller({ origin: 'https://ops.example.com', keys });
  it('is a Windows file that runs the PowerShell below it, with Windows line endings', () => {
    expect(t.startsWith('@echo off\r\n')).toBe(true);
    expect(t).toContain('#PS-START');
    expect(t.indexOf('exit /b')).toBeLessThan(t.lastIndexOf('#PS-START'));
    expect(t).toContain('LastIndexOf');   // the first line itself names the marker: reading from its first occurrence would start inside that line
    expect(t.split('#PS-START').length).toBe(3);   // once inside the first command line, once as the marker line
    expect(t).not.toMatch(/[^\r]\n/);
  });
  it('downloads the agents from the hidden address of the website, and keeps itself up to date from there', () => {
    expect(t).toContain(`https://ops.example.com/agent-files/${AGENT_FILES_ID}`);
    expect(t).toContain('"UPDATE_URL=$url"');
    expect(AGENT_FILES_ID).toMatch(/^[0-9a-f]{32}$/);
  });
  it('holds every key under its own name, and sets up the programs, the sign-in and the start-up task', () => {
    expect(t).toContain(`'KEY_CFO=${keys.cfo}'`);
    expect(t).toContain(`'KEY_FINANCE_HEAD=${keys.finance_head}'`);
    for (const x of ['OpenJS.NodeJS.LTS', 'Git.Git', '@anthropic-ai/claude-code', 'claude auth login', 'Register-ScheduledTask', 'KDOps Crew daemon', 'Step 5 of 5']) expect(t).toContain(x);
  });
  it('asks for no folder, no repo and no typing, and tells the owner what to do if it fails', () => {
    expect(t).not.toMatch(/git clone|<FOLDER>|G:\\/);
    expect(t).toContain('Take a screenshot of this window');
  });
  it('refuses a wrong website address, no keys, or a key with strange characters (nothing odd can get into the script)', () => {
    expect(() => buildInstaller({ origin: 'http://insecure.example.com', keys })).toThrow();
    expect(() => buildInstaller({ origin: 'https://ops.example.com', keys: {} })).toThrow();
    expect(() => buildInstaller({ origin: 'https://ops.example.com', keys: { cfo: "x'; Remove-Item *" } })).toThrow();
    expect(() => buildInstaller({ origin: 'https://ops.example.com/x', keys })).toThrow();
  });
});

describe('the one-click remove file', () => {
  const t = buildRemover();
  it('stops the agents and removes the start-up task, and deletes nothing else', () => {
    expect(t).toContain('Unregister-ScheduledTask');
    expect(t).toContain('Stop-Process');
    expect(t).not.toMatch(/Remove-Item|rmdir|del /);
    expect(t).toContain('#PS-START');
  });
});
