// The one door an executive's session uses to talk to the Crew gateway: node crew-call.mjs '{"op":"whoami"}'
// The key comes from the environment (CREW_KEY), set only for that session by the daemon, so it is never typed into a command or a transcript.
// The answer is printed, cut to a size that is easy on tokens.

const GATEWAY = process.env.CREW_GATEWAY || 'https://mseeurrvdcfxdmvqjjki.supabase.co/functions/v1/crew-gateway';
const key = process.env.CREW_KEY;
const arg = process.argv.slice(2).join(' ').trim();

if (!key) { console.error('No CREW_KEY: run this only inside a Crew session.'); process.exit(2); }
let body;
try { body = JSON.parse(arg); } catch { console.error('That was not one valid JSON object. Most often an apostrophe ended the single quotes early: write it as \\u0027 inside the JSON (Hale\\u0027s), use no double quotes inside text, then send it again ONCE. Example: node crew-call.mjs \'{"op":"whoami"}\''); process.exit(2); }

import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ATTACH_DIR = process.env.CREW_ATTACH_DIR || join(tmpdir(), 'crew-attachments');
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
/** Pictures the owner attached to a message: each is downloaded (only from our own storage, at most 6 MB) into one folder and the link is replaced by the file path, so the session can look at it with the Read tool. */
async function fetchAttachments(text) {
  let j;
  try { j = JSON.parse(text); } catch { return text; }
  const rows = Array.isArray(j?.result) ? j.result : [];
  const origin = new URL(GATEWAY).origin;
  let n = 0;
  for (const m of rows) {
    if (!Array.isArray(m?.attachments) || m.attachments.length === 0) continue;
    const out = [];
    for (const a of m.attachments) {
      try {
        if (typeof a?.url !== 'string' || !a.url.startsWith(origin + '/storage/')) throw new Error('not our storage');
        const r = await fetch(a.url);
        const buf = Buffer.from(await r.arrayBuffer());
        if (!r.ok || buf.length > 6 * 1024 * 1024) throw new Error(r.ok ? 'too big' : 'HTTP ' + r.status);
        mkdirSync(ATTACH_DIR, { recursive: true });
        const file = join(ATTACH_DIR, `${Date.now()}-${++n}.${EXT[a.type] || 'jpg'}`);
        writeFileSync(file, buf);
        out.push({ name: a.name, file });
      } catch (e) { out.push({ name: a?.name, error: 'could not download this picture: ' + e.message }); }
    }
    m.attachments = out;
    m.attachments_note = 'The owner attached picture(s) to this message. Look at each with the Read tool on its "file" path (it shows you the picture), and answer using what you see.';
  }
  return JSON.stringify(j);
}

try {
  const res = await fetch(GATEWAY, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let text = await res.text();
  if (res.ok && body && body.op === 'inbox') text = await fetchAttachments(text);
  // an answer is cut to keep a run cheap, EXCEPT whoami: it carries the agent's own rules (14k to 30k characters) and lessons, and cutting it at 14k meant the second half of an agent's instructions was never read
  const max = Number(process.env.CREW_CALL_MAX || (body && body.op === 'whoami' ? 80000 : 14000));
  console.log((res.ok ? '' : `HTTP ${res.status} `) + (text.length > max ? text.slice(0, max) + ` ...[cut: ${text.length - max} more characters; ask for fewer rows]` : text));
} catch (e) {
  console.error('Could not reach the gateway: ' + e.message);
  process.exit(1);
}
