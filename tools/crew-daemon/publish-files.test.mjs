import { describe, expect, it } from 'vitest';
import { AGENT_FILES, buildManifest, sha256 } from '../../scripts/build-agent-files.mjs';

describe('the published agent files', () => {
  it('gives the same version for the same files, and a new version when one file changes', () => {
    const f = (c) => AGENT_FILES.map((name) => ({ name, content: Buffer.from(name + c) }));
    expect(buildManifest(f('1')).version).toBe(buildManifest(f('1')).version);
    expect(buildManifest(f('1')).version).not.toBe(buildManifest(f('2')).version);
    expect(buildManifest(f('1')).files[0].sha256).toBe(sha256(Buffer.from(AGENT_FILES[0] + '1')));
  });
  it('does not ship the hook files the daemon writes itself (they would never match and update forever)', () => {
    expect(AGENT_FILES.some((n) => /hooks/.test(n))).toBe(false);
  });
});
