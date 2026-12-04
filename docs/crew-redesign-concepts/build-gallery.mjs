// node build-gallery.mjs  -> writes index.html listing every concept that has a PNG
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const all = JSON.parse(readFileSync(path.join(here, 'concepts.json'), 'utf8'));
const list = all.filter(c => existsSync(path.join(here, `${c.n}-${c.slug}.png`)));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cards = list.map(c => `
<figure class="card" data-n="${c.n}" data-screen="${esc(c.screen)}">
  <a href="${c.n}-${c.slug}.png" class="shot"><img loading="lazy" src="${c.n}-${c.slug}.png" alt="${esc(c.name)}"></a>
  <figcaption>
    <div class="row"><span class="num">${c.n}</span><b>${esc(c.name)}</b><button class="pick" title="Mark as favourite" aria-label="Favourite">Pick</button></div>
    <p>${esc(c.idea)}</p>
    <small>${esc(c.screen)} &middot; ${esc(c.fonts)}</small>
  </figcaption>
</figure>`).join('');
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Crew HQ redesign concepts</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box;margin:0}
body{background:#121314;color:#ebe7de;font-family:'Segoe UI Variable Text','Segoe UI',sans-serif;padding:40px 48px 80px}
h1{font:400 34px Georgia,serif;letter-spacing:.01em}
.sub{opacity:.65;margin:6px 0 26px;font-size:14px;max-width:760px;line-height:1.5}
.bar{display:flex;gap:16px;align-items:center;margin-bottom:26px;position:sticky;top:0;background:#121314ee;padding:12px 0;z-index:5;border-bottom:1px solid #ffffff14}
.bar input{background:#1c1d1f;border:1px solid #ffffff22;color:inherit;padding:9px 12px;width:280px;font:inherit}
.bar .fav{margin-left:auto;font-size:13px;opacity:.85}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:30px 26px}
.card{background:#1a1b1d;border:1px solid #ffffff12}
.shot{display:block;aspect-ratio:16/10;overflow:hidden;background:#000}
.shot img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .3s}
.shot:hover img{transform:scale(1.02)}
figcaption{padding:14px 16px 16px}
.row{display:flex;align-items:center;gap:10px}
.num{font:12px Consolas,monospace;opacity:.5}
b{font-weight:600;font-size:16px}
.pick{margin-left:auto;background:none;color:inherit;border:1px solid #ffffff33;padding:4px 12px;font:12px inherit;cursor:pointer}
.card.on{border-color:#e9c46a}.card.on .pick{background:#e9c46a;color:#18130a;border-color:#e9c46a}
p{font-size:13.5px;line-height:1.45;margin:8px 0 6px;opacity:.88}
small{font-size:11.5px;opacity:.5}
</style></head><body>
<h1>Crew HQ and Command Center: ${list.length} redesign concepts</h1>
<p class="sub">Each image is a different structure, not a recolour. Click an image for full size. Press Pick on the ones you like and the list at the top right updates; tell me the numbers.</p>
<div class="bar"><input id="q" placeholder="Filter: name, screen, font, idea"><span class="fav" id="fav">Picked: none</span></div>
<div class="grid" id="g">${cards}</div>
<script>
const g=document.getElementById('g'),q=document.getElementById('q'),fav=document.getElementById('fav');
const saved=new Set(JSON.parse(localStorage.getItem('crewPicks')||'[]'));
function paint(){g.querySelectorAll('.card').forEach(c=>c.classList.toggle('on',saved.has(c.dataset.n)));fav.textContent='Picked: '+(saved.size?[...saved].sort().join(', '):'none');localStorage.setItem('crewPicks',JSON.stringify([...saved]))}
g.addEventListener('click',e=>{const b=e.target.closest('.pick');if(!b)return;const n=b.closest('.card').dataset.n;saved.has(n)?saved.delete(n):saved.add(n);paint()});
q.addEventListener('input',()=>{const t=q.value.toLowerCase();g.querySelectorAll('.card').forEach(c=>c.style.display=c.textContent.toLowerCase().includes(t)?'':'none')});
paint();
</script></body></html>`;
writeFileSync(path.join(here, 'index.html'), html);
console.log('gallery with', list.length, 'concepts');
