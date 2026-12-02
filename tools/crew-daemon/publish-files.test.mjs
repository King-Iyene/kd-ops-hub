import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AGENT_FILES, buildManifest, sha256 } from '../../scripts/build-agent-files.mjs';

describe('the published agent files', () => {
  it('gives the same version for the same files, and a new version when one file changes', () => {
    const f = (c) => AGENT_FILES.map((name) => ({ name, content: Buffer.from(name + c) }));
    expect(buildManifest(f('1')).version).toBe(buildManifest(f('1')).version);
    expect(buildManifest(f('1')).version).not.toBe(buildManifest(f('2')).version);
    expect(buildManifest(f('1')).files[0].sha256).toBe(sha256(Buffer.from(AGENT_FILES[0] + '1')));
  });
  it('ships the keep-alive task script and the restart shortcut target, and every shipped file exists', () => {
    for (const n of ['kdops-task.ps1', 'restart-agents.cmd', 'run-crew-daemon.ps1']) expect(AGENT_FILES).toContain(n);
    for (const n of AGENT_FILES) expect(existsSync(join(dirname(fileURLToPath(import.meta.url)), n))).toBe(true);
  });
  it('does not ship the hook files the daemon writes itself (they would never match and update forever)', () => {
    expect(AGENT_FILES.some((n) => /hooks/.test(n))).toBe(false);
  });
});
