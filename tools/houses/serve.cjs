// Builds the roof pictures of the office's houses (3D models drawn offline with three.js, saved as PNG). See README.md in this folder.
//   node tools/houses/serve.cjs      then open http://localhost:8131/
const http = require('http'), fs = require('fs'), path = require('path');
const repo = path.resolve(__dirname, '../..');
const outDir = path.join(repo, 'public/crew/houses');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
fs.mkdirSync(outDir, { recursive: true });
http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  if (q.method === 'POST' && p === '/save') {
    const name = (url.searchParams.get('name') || '').replace(/[^\w.-]/g, '');
    const ch = []; q.on('data', (c) => ch.push(c));
    q.on('end', () => {
      const body = Buffer.concat(ch);
      fs.writeFileSync(path.join(outDir, name), name.endsWith('.png') ? Buffer.from(body.toString().replace(/^data:image\/png;base64,/, ''), 'base64') : body);
      r.end('ok');
    });
    return;
  }
  let f;
  if (p.startsWith('/houses/')) f = path.join(outDir, p.slice(8));
  else if (p.startsWith('/three/')) f = path.join(repo, 'node_modules/three', p.slice(7));
  else f = path.join(__dirname, p === '/' ? 'render.html' : p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end('not found'); }
  r.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
}).listen(8131, () => console.log('house builder on http://localhost:8131/'));
