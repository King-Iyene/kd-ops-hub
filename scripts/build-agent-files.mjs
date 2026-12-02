// Publishes the agent program with the website, at a hidden address: public/agent-files/<id>/ (the id is in tools/crew-daemon/publish.json).
// A PC that has the program installed without Git downloads its updates from there: manifest.json lists every file and its fingerprint (sha256), so only changed files are fetched.
// It holds NO keys and no secrets: only the program itself. Runs before `vite build` (npm run build).
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const AGENT_FILES = ['crew-daemon.mjs', 'crew-call.mjs', 'crew-guard.mjs', 'run-crew-daemon.ps1', 'kdops-task.ps1', 'restart-agents.cmd'];   // crew-hooks*.json are written by the daemon itself at every start, so they are not shipped
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** The manifest of a set of files: a version (one fingerprint of all of them) and each file's own fingerprint. */
export function buildManifest(files) {
  const list = files.map(({ name, content }) => ({ name, sha256: sha256(content) }));
  return { version: sha256(list.map((f) => f.name + ':' + f.sha256).join('|')).slice(0, 12), files: list };
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { id } = JSON.parse(readFileSync(join(root, 'tools/crew-daemon/publish.json'), 'utf8'));
  const out = join(root, 'public/agent-files', id);
  rmSync(join(root, 'public/agent-files'), { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const files = AGENT_FILES.map((name) => ({ name, content: readFileSync(join(root, 'tools/crew-daemon', name)) }));
  for (const f of files) copyFileSync(join(root, 'tools/crew-daemon', f.name), join(out, f.name));
  const manifest = buildManifest(files);
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`agent files published to public/agent-files/${id} (version ${manifest.version}, ${files.length} files)`);
}
