import { describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attachmentReadDecision } from './crew-guard.mjs';

const CALL = join(process.cwd(), 'tools/crew-daemon/crew-call.mjs');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** A stand-in for the gateway and its storage: the inbox answers with one message that carries a picture link, and a second one pointing somewhere it must never fetch. */
function fake(portOf) {
  return createServer((req, res) => {
    if (req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true, result: [
        { id: 'm1', body: 'look at this', attachments: [{ name: 'shot.png', type: 'image/png', url: `http://127.0.0.1:${portOf()}/storage/v1/object/sign/crew-attachments/u/a.png?token=t` }] },
        { id: 'm2', body: 'sneaky', attachments: [{ name: 'evil', type: 'image/png', url: 'http://169.254.169.254/latest/meta-data' }] },
      ] }));
    } else { res.setHeader('Content-Type', 'image/png'); res.end(PNG); }
  });
}

describe('the gateway call hands an executive the pictures the owner attached', () => {
  it('downloads each picture into the attachments folder, replaces the link with the file path, and refuses a link outside our own storage', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'crew-pics-'));
    let port = 0;
    const server = fake(() => port);
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    port = server.address().port;
    const out = await new Promise((ok, bad) => execFile(process.execPath, [CALL, '{"op":"inbox"}'], { env: { ...process.env, CREW_KEY: 'k', CREW_GATEWAY: `http://127.0.0.1:${port}/functions/v1/crew-gateway`, CREW_ATTACH_DIR: dir } }, (e, so, se) => (e ? bad(new Error(se || e.message)) : ok(so))));
    server.close();
    const j = JSON.parse(out);
    const good = j.result[0].attachments[0];
    expect(good.url).toBeUndefined();
    expect(existsSync(good.file)).toBe(true);
    expect(readFileSync(good.file).equals(PNG)).toBe(true);
    expect(j.result[0].attachments_note).toContain('Read tool');
    expect(attachmentReadDecision({ file_path: good.file }, { CREW_ATTACH_DIR: dir })).toBeNull();   // and the safety gate lets the executive open exactly that file
    const bad = j.result[1].attachments[0];
    expect(bad.file).toBeUndefined();
    expect(bad.error).toContain('could not download');
  }, 30_000);
});
