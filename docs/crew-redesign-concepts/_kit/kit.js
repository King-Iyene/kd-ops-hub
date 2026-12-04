/* Shared helpers. Plain script: window.K. Optional: concepts may ignore any of it. */
window.K = (() => {
  const D = window.D;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* Portrait: flat illustrated bust, unique per agent. ring = state ring colour or null. */
  function avatar(id, size = 40, ring = null, opt = {}) {
    const a = D.by[id]; const r = size / 2;
    const bg = opt.bg || a.bg;
    let hairBack = '', hairFront = '', extra = '';
    switch (a.hs) {
      case 'long': hairBack = `<path d="M22 44 C20 18 80 18 78 44 L80 78 L20 78Z" fill="${a.hair}"/>`; hairFront = `<path d="M30 40 C32 24 68 24 70 40 C60 34 40 34 30 40Z" fill="${a.hair}"/>`; break;
      case 'bob': hairBack = `<path d="M24 46 C22 20 78 20 76 46 L76 62 L24 62Z" fill="${a.hair}"/>`; hairFront = `<path d="M30 40 C34 26 66 26 70 40 C58 34 42 34 30 40Z" fill="${a.hair}"/>`; break;
      case 'curl': hairBack = `<circle cx="50" cy="38" r="22" fill="${a.hair}"/>`; hairFront = `<path d="M30 40 C32 24 68 24 70 40 C60 33 40 33 30 40Z" fill="${a.hair}"/>`; break;
      case 'bald': hairBack = ''; hairFront = `<path d="M31 46 C30 38 33 36 35 40 L35 48Z M69 46 C70 38 67 36 65 40 L65 48Z" fill="${a.hair}"/>`; extra = `<g stroke="#2a2a2a" stroke-width="1.6" fill="none"><circle cx="43" cy="46" r="4"/><circle cx="57" cy="46" r="4"/><path d="M47 46h6"/></g>`; break;
      case 'beard': hairFront = `<path d="M31 42 C32 26 68 26 69 42 C60 34 40 34 31 42Z" fill="${a.hair}"/>`; extra = `<path d="M33 50 C34 68 66 68 67 50 C62 60 38 60 33 50Z" fill="${a.hair}"/>`; break;
      case 'side': hairFront = `<path d="M31 42 C32 26 68 26 69 42 C66 34 56 32 48 33 C40 34 34 36 31 42Z" fill="${a.hair}"/>`; break;
      default: hairFront = `<path d="M31 42 C32 25 68 25 69 42 C60 35 40 35 31 42Z" fill="${a.hair}"/>`;
    }
    const svg = `<svg viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" style="display:block;border-radius:${opt.square ? '4px' : '50%'};${ring ? `box-shadow:0 0 0 2px ${ring}` : ''}">
      <rect width="100" height="100" fill="${bg}"/>
      ${hairBack}
      <path d="M12 100 C14 74 30 68 50 68 C70 68 86 74 88 100Z" fill="${a.cloth}"/>
      <path d="M43 68 L50 80 L57 68Z" fill="${a.skin}" opacity=".9"/>
      <rect x="44" y="58" width="12" height="14" fill="${a.skin}"/>
      <ellipse cx="50" cy="46" rx="18" ry="21" fill="${a.skin}"/>
      ${hairFront}${extra}
      <circle cx="43.5" cy="47" r="1.8" fill="#1b1b1b"/><circle cx="56.5" cy="47" r="1.8" fill="#1b1b1b"/>
      <path d="M44 57 Q50 61 56 57" stroke="#7a3d2f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    </svg>`;
    return svg;
  }

  function spark(arr, w = 80, h = 22, color = '#fff', kind = 'bars') {
    const m = Math.max(...arr, 1);
    if (kind === 'line') {
      const pts = arr.map((v, i) => `${(i / (arr.length - 1) * (w - 2) + 1).toFixed(1)},${(h - 1 - v / m * (h - 2)).toFixed(1)}`).join(' ');
      return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    }
    const bw = w / arr.length;
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${arr.map((v, i) => { const bh = Math.max(1.5, v / m * h); return `<rect x="${(i * bw + 0.6).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(bw - 1.4).toFixed(1)}" height="${bh.toFixed(1)}" fill="${color}"/>`; }).join('')}</svg>`;
  }

  /* Top-down office. Returns an <svg> string, viewBox 0 0 1600 1000.
     tone: warm | cool | night | blueprint | mono | dusk | paper
     opts: people (bool), glow (bool: wing glow around agent desks), labels (bool), cutaway (bool: plain flat lines only) */
  const TONES = {
    warm:      { floor: '#b9916a', floor2: '#a98259', wall: '#e8dfcf', room: '#7a8aa0', room2: '#6b7b92', desk: '#d9b98a', mon: '#33445e', plant: '#3f7a4a', rug: '#c8707f', line: '#00000022', chair: '#4a6a7a', agentFloor: '#232f45', agentTile: '#2c3a54' },
    cool:      { floor: '#8d99a8', floor2: '#808c9b', wall: '#dfe5ec', room: '#5f7088', room2: '#556780', desk: '#c9d1da', mon: '#27364b', plant: '#3c7a5e', rug: '#6a8fb0', line: '#00000025', chair: '#3d5870', agentFloor: '#16222f', agentTile: '#1f2e40' },
    night:     { floor: '#2a2536', floor2: '#262132', wall: '#3a3447', room: '#1f1b2b', room2: '#1a1725', desk: '#4b4258', mon: '#7aa7ff', plant: '#2e5a46', rug: '#4a2f55', line: '#ffffff0f', chair: '#39324a', agentFloor: '#14111d', agentTile: '#1b1726' },
    blueprint: { floor: '#12306a', floor2: '#12306a', wall: '#9ec0ff', room: '#0f2a5e', room2: '#0f2a5e', desk: '#12306a', mon: '#9ec0ff', plant: '#9ec0ff', rug: '#12306a', line: '#9ec0ff55', chair: '#9ec0ff', agentFloor: '#0d2656', agentTile: '#12306a' },
    mono:      { floor: '#6e6e6e', floor2: '#666', wall: '#bdbdbd', room: '#4d4d4d', room2: '#444', desk: '#9a9a9a', mon: '#2a2a2a', plant: '#5a5a5a', rug: '#7a7a7a', line: '#00000030', chair: '#3a3a3a', agentFloor: '#2a2a2a', agentTile: '#333' },
    dusk:      { floor: '#8a6a58', floor2: '#7d5f4e', wall: '#e2cdb6', room: '#6a5470', room2: '#5c4864', desk: '#cfa77d', mon: '#3b3350', plant: '#4a6a4a', rug: '#b9566a', line: '#00000025', chair: '#4d3d5c', agentFloor: '#2a1f33', agentTile: '#35283f' },
    paper:     { floor: '#ece3d0', floor2: '#e6dcc6', wall: '#fffaf0', room: '#d8cdb4', room2: '#d2c6aa', desk: '#cbb88f', mon: '#8a7d62', plant: '#8aa07a', rug: '#d9b3a0', line: '#5a4b3040', chair: '#9d8d6a', agentFloor: '#d6cab0', agentTile: '#cdbf9f' },
  };
  function office(o = {}) {
    const t = TONES[o.tone || 'warm']; const people = o.people !== false; const glow = o.glow !== false;
    const X = [];
    const rect = (x, y, w, h, f, extra = '') => X.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`);
    // base floor w/ plank lines
    rect(0, 0, 1600, 1000, t.floor);
    for (let y = 0; y < 1000; y += 22) rect(0, y, 1600, 11, t.floor2, 'opacity=".5"');
    // open office left (cubicle blocks)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const x = 40 + c * 168, y = 60 + r * 300;
      rect(x, y, 150, 190, t.room, 'rx="4" opacity=".55"');
      for (let k = 0; k < 2; k++) { rect(x + 14 + k * 66, y + 22, 54, 28, t.desk, 'rx="2"'); rect(x + 24 + k * 66, y + 26, 20, 14, t.mon, 'rx="1"'); rect(x + 30 + k * 66, y + 62, 18, 18, t.chair, 'rx="9"'); }
      rect(x + 14, y + 120, 54, 28, t.desk, 'rx="2"'); rect(x + 24, y + 124, 20, 14, t.mon, 'rx="1"'); rect(x + 30, y + 158, 18, 18, t.chair, 'rx="9"');
      rect(x + 100, y + 120, 40, 52, t.rug, 'rx="4" opacity=".8"');
    }
    // corridor planters
    for (let i = 0; i < 6; i++) X.push(`<circle cx="${60 + i * 130}" cy="${280 + (i % 2) * 300}" r="14" fill="${t.plant}"/>`);
    // agents room
    const ax = 760, ay = 140, aw = 780, ah = 560;
    rect(ax - 10, ay - 10, aw + 20, ah + 20, t.wall, 'rx="8"');
    rect(ax, ay, aw, ah, t.agentFloor, 'rx="4"');
    for (let gx = 0; gx < aw; gx += 48) for (let gy = 0; gy < ah; gy += 48) rect(ax + gx + 2, ay + gy + 2, 44, 44, t.agentTile, 'opacity=".6" rx="2"');
    const seats = [[120, 100], [320, 100], [520, 100], [680, 130], [120, 300], [380, 280], [560, 300], [250, 470]];
    const ids = ['hale', 'charles', 'edmund', 'arthur', 'amelia', 'charlotte', 'henry', 'margaret'];
    seats.forEach(([sx, sy], i) => {
      const a = D.by[ids[i]]; const c = D.S[a.state]; const x = ax + sx, y = ay + sy;
      if (glow) X.push(`<ellipse cx="${x + 30}" cy="${y + 30}" rx="${a.state === 'off' ? 54 : 78}" ry="${a.state === 'off' ? 42 : 60}" fill="${c}" opacity="${a.state === 'off' ? .12 : .30}" filter="url(#blur)"/>`);
      rect(x, y, 64, 34, t.desk, 'rx="3"'); rect(x + 10, y + 5, 24, 16, t.mon, 'rx="1"'); rect(x + 38, y + 8, 16, 10, '#ffffff55', 'rx="1"');
      X.push(`<circle cx="${x + 32}" cy="${y + 54}" r="11" fill="${t.chair}"/>`);
      if (people) X.push(`<circle cx="${x + 32}" cy="${y + 54}" r="8" fill="${a.cloth}"/><circle cx="${x + 32}" cy="${y + 52}" r="5.5" fill="${a.skin}"/><circle cx="${x + 32}" cy="${y + 49.5}" r="5.5" fill="${a.hair}" clip-path="inset(0 0 55% 0)"/>`);
      if (glow) X.push(`<rect x="${x - 8}" y="${y - 8}" width="80" height="84" rx="12" fill="none" stroke="${c}" stroke-width="2.5" opacity="${a.state === 'off' ? .35 : .9}"/>`);
      if (o.labels) X.push(`<text x="${x + 32}" y="${y + 96}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="15" fill="#fff" opacity=".85">${esc(a.first)}</text>`);
    });
    // boardroom, kitchen, lounge
    rect(60, 760, 360, 190, t.room2, 'rx="6" opacity=".9"'); rect(110, 805, 260, 80, t.desk, 'rx="30"'); for (let i = 0; i < 6; i++) X.push(`<circle cx="${135 + i * 42}" cy="${795}" r="9" fill="${t.chair}"/><circle cx="${135 + i * 42}" cy="${895}" r="9" fill="${t.chair}"/>`);
    rect(480, 760, 250, 190, t.wall, 'rx="6" opacity=".85"'); rect(500, 780, 210, 36, t.desk, 'rx="3"'); rect(500, 880, 120, 50, t.desk, 'rx="25"');
    rect(790, 760, 330, 190, t.room, 'rx="6" opacity=".9"'); rect(820, 800, 120, 54, t.rug, 'rx="10"'); rect(1000, 820, 90, 90, t.rug, 'rx="45" opacity=".9"');
    rect(1180, 760, 360, 190, t.room2, 'rx="6" opacity=".9"'); for (let i = 0; i < 4; i++) rect(1210 + i * 80, 800, 56, 30, t.desk, 'rx="2"');
    for (let i = 0; i < 5; i++) X.push(`<circle cx="${1230 + i * 70}" cy="${910}" r="13" fill="${t.plant}"/>`);
    // walkers
    if (people) { [[620, 560, 'hale'], [700, 740, 'charlotte'], [1090, 720, 'henry'], [430, 700, 'edmund'], [230, 720, 'arthur']].forEach(([x, y, id]) => { const a = D.by[id]; X.push(`<circle cx="${x}" cy="${y}" r="9" fill="${a.cloth}" stroke="#0004"/><circle cx="${x}" cy="${y - 2}" r="5.5" fill="${a.skin}"/>`); }); }
    if (o.tone === 'blueprint') X.push(`<g stroke="${t.line}" stroke-width="1">${Array.from({ length: 32 }, (_, i) => `<path d="M${i * 50} 0V1000"/>`).join('')}${Array.from({ length: 20 }, (_, i) => `<path d="M0 ${i * 50}H1600"/>`).join('')}</g>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><defs><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${o.glowBlur || 14}"/></filter></defs>${X.join('')}</svg>`;
  }

  /* Convenience: put the office in a fixed full-bleed backdrop layer. */
  function backdrop(opts = {}, css = '') {
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;inset:0;z-index:0;overflow:hidden;${css}`;
    d.innerHTML = office(opts);
    document.body.prepend(d);
    return d;
  }
  const dot = (state, size = 9) => `<span style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:${D.S[state]};box-shadow:0 0 ${size}px ${D.S[state]}"></span>`;
  const stateWord = { idle: 'Idle', working: 'Working', needs: 'Needs you', off: 'Offline' };
  return { esc, avatar, spark, office, backdrop, dot, stateWord, TONES };
})();
