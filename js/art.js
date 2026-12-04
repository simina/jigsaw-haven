/* Original procedurally painted puzzle artwork.
   Every scene is drawn in a 1400 x 1000 design space and rendered at any resolution,
   so the same picture is used for thumbnails and for the full 4200 x 3000 puzzle. */
(function () {
  'use strict';
  const DW = 1400, DH = 1000;
  const TAU = Math.PI * 2;
  const rand = window.Jigsaw.mulberry32;

  /* ---------------- helpers ---------------- */
  let RNG = Math.random;
  const R = (a, b) => a + (b - a) * RNG();
  const RI = (a, b) => Math.floor(R(a, b + 1));
  const pick = arr => arr[Math.floor(RNG() * arr.length)];

  function lg(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }
  function rg(ctx, x, y, r0, r1, stops) {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }
  function E(ctx, x, y, rx, ry, fill, rot, stroke) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) ctx.stroke();
  }
  const C = (ctx, x, y, r, fill, stroke) => E(ctx, x, y, r, r, fill, 0, stroke);
  function glow(ctx, x, y, r, rgb, a) {
    ctx.fillStyle = rg(ctx, x, y, 0, r, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(hex, amt) { // amt -1..1
    const [r, g, b] = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
    const f = v => Math.round(v + (t - v) * k);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  function poly(ctx, pts, fill, stroke) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) ctx.stroke();
  }

  function ridge(n, rough) {
    let a = [RNG(), RNG()], d = 0.9;
    while (a.length < n) {
      const b = [];
      for (let i = 0; i < a.length - 1; i++) { b.push(a[i]); b.push((a[i] + a[i + 1]) / 2 + (RNG() - 0.5) * d); }
      b.push(a[a.length - 1]); a = b; d *= rough;
    }
    let mn = Infinity, mx = -Infinity;
    for (const v of a) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    return a.map(v => (v - mn) / (mx - mn || 1));
  }

  /** Mountain range with relief shading, snow and haze. */
  function mountains(ctx, o) {
    const h = ridge(257, o.rough || 0.55);
    const pts = h.map((v, i) => [-20 + (DW + 40) * i / (h.length - 1), o.low - v * (o.low - o.high)]);
    const bottom = o.bottom || o.low + 120;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-20, bottom);
    pts.forEach(p => ctx.lineTo(p[0], p[1]));
    ctx.lineTo(DW + 20, bottom); ctx.closePath();
    ctx.fillStyle = o.color; ctx.fill();
    ctx.clip();
    const sn = ridge(257, 0.45);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x, y] = pts[i], w = pts[i + 1][0] - x + 0.6;
      if (o.snow) {
        const sy = o.snow + (sn[i] - 0.5) * 70;
        if (y < sy) { ctx.fillStyle = o.snowColor || '#f4f6ff'; ctx.fillRect(x, y, w, sy - y); }
      }
      const a = pts[Math.max(0, i - 5)], b = pts[Math.min(pts.length - 1, i + 6)];
      const slope = (b[1] - a[1]) / (b[0] - a[0]);
      const depth = Math.min(bottom - y, 260);
      ctx.fillStyle = slope > 0
        ? lg(ctx, 0, y, 0, y + depth, [[0, `rgba(10,10,40,${Math.min(0.3, slope * 0.35)})`], [1, 'rgba(10,10,40,0)']])
        : lg(ctx, 0, y, 0, y + depth, [[0, `rgba(255,245,235,${Math.min(0.28, -slope * 0.3)})`], [1, 'rgba(255,245,235,0)']]);
      ctx.fillRect(x, y, w, depth);
    }
    // streaks / rock texture
    for (let i = 0; i < 260; i++) {
      const k = RI(0, pts.length - 2), [x, y] = pts[k];
      ctx.strokeStyle = `rgba(${RNG() < 0.5 ? '0,0,30' : '255,255,255'},${R(0.05, 0.14)})`;
      ctx.lineWidth = R(0.6, 2);
      ctx.beginPath(); ctx.moveTo(x, y + R(2, 30)); ctx.lineTo(x + R(-25, 25), y + R(40, 160)); ctx.stroke();
    }
    if (o.haze) {
      ctx.fillStyle = lg(ctx, 0, o.high, 0, bottom, [[0, `rgba(${o.haze},0)`], [1, `rgba(${o.haze},0.75)`]]);
      ctx.fillRect(-20, o.high - 50, DW + 40, bottom - o.high + 50);
    }
    ctx.restore();
    return pts;
  }

  function hills(ctx, y, amp, color, rough, bottom) {
    const h = ridge(129, rough || 0.5);
    ctx.beginPath(); ctx.moveTo(-10, bottom || DH);
    h.forEach((v, i) => ctx.lineTo(-10 + (DW + 20) * i / (h.length - 1), y - v * amp));
    ctx.lineTo(DW + 10, bottom || DH); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    return h.map((v, i) => [-10 + (DW + 20) * i / (h.length - 1), y - v * amp]);
  }
  function yOn(pts, x) {
    for (let i = 0; i < pts.length - 1; i++) if (x >= pts[i][0] && x <= pts[i + 1][0]) {
      const k = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k;
    }
    return pts[pts.length - 1][1];
  }

  function cloud(ctx, x, y, w, col, under) {
    for (let i = 0; i < 8; i++) E(ctx, x + R(-0.45, 0.45) * w, y + R(0, 0.1) * w, R(0.16, 0.3) * w, R(0.1, 0.17) * w, under);
    for (let i = 0; i < 8; i++) E(ctx, x + R(-0.38, 0.38) * w, y - R(0.02, 0.1) * w, R(0.12, 0.24) * w, R(0.09, 0.16) * w, col);
    for (let i = 0; i < 4; i++) E(ctx, x + R(-0.3, 0.2) * w, y - R(0.08, 0.15) * w, R(0.06, 0.13) * w, R(0.05, 0.09) * w, 'rgba(255,255,255,0.35)');
  }

  function pine(ctx, x, y, h, col, snow) {
    ctx.fillStyle = '#3a2a1f';
    ctx.fillRect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.14);
    const w = h * 0.46;
    for (let i = 0; i < 4; i++) {
      const ty = y - h * 0.1 - i * h * 0.2, tw = w * (1 - i * 0.2), top = ty - h * 0.36;
      poly(ctx, [[x - tw / 2, ty], [x - tw * 0.18, ty - h * 0.03], [x, top], [x + tw * 0.18, ty - h * 0.03], [x + tw / 2, ty]], col);
      poly(ctx, [[x, top], [x + tw / 2, ty], [x, ty - h * 0.03]], 'rgba(0,0,0,0.18)');
      if (snow) poly(ctx, [[x - tw * 0.38, ty - h * 0.06], [x, top], [x + tw * 0.15, ty - h * 0.14], [x - tw * 0.05, ty - h * 0.09]], 'rgba(245,250,255,0.92)');
    }
  }

  function tree(ctx, x, y, h, cols, trunk) {
    ctx.fillStyle = trunk || '#5b3e2b';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.06, y); ctx.quadraticCurveTo(x - h * 0.02, y - h * 0.3, x - h * 0.03, y - h * 0.55);
    ctx.lineTo(x + h * 0.03, y - h * 0.55); ctx.quadraticCurveTo(x + h * 0.02, y - h * 0.3, x + h * 0.06, y);
    ctx.fill();
    const cx = x, cy = y - h * 0.64, r = h * 0.3;
    for (let i = 0; i < 11; i++) C(ctx, cx + R(-1, 1) * r * 0.75, cy + R(-0.8, 0.8) * r * 0.7, r * R(0.42, 0.62), cols[0]);
    for (let i = 0; i < 10; i++) C(ctx, cx + R(-1, 0.6) * r * 0.65, cy + R(-1, 0.3) * r * 0.65, r * R(0.3, 0.48), cols[1]);
    for (let i = 0; i < 9; i++) C(ctx, cx + R(-1, 0.2) * r * 0.6, cy + R(-1, -0.1) * r * 0.65, r * R(0.15, 0.3), cols[2]);
    if (cols[3]) for (let i = 0; i < 14; i++) C(ctx, cx + R(-1, 1) * r * 0.85, cy + R(-1, 0.8) * r * 0.75, r * R(0.04, 0.08), cols[3]);
  }

  function flower(ctx, x, y, r, col, center, stem) {
    if (stem) { ctx.strokeStyle = stem; ctx.lineWidth = r * 0.25; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + r * 0.4, y + r * 2, x, y + r * 3.6); ctx.stroke(); }
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + r; E(ctx, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.6, r * 0.36, col, a); }
    C(ctx, x, y, r * 0.34, center);
  }

  function grass(ctx, x0, x1, y0, y1, n, cols, hmin, hmax) {
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = R(x0, x1), y = R(y0, y1), k = 0.5 + (y - y0) / (y1 - y0 || 1), h = R(hmin || 8, hmax || 22) * k;
      ctx.strokeStyle = pick(cols); ctx.lineWidth = R(0.8, 2.2) * k;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + R(-4, 4), y - h * 0.6, x + R(-9, 9), y - h); ctx.stroke();
    }
  }

  function stars(ctx, n, x0, y0, x1, y1, maxR) {
    for (let i = 0; i < n; i++) {
      const x = R(x0, x1), y = R(y0, y1), r = Math.pow(RNG(), 4) * (maxR || 2.2) + 0.35;
      ctx.fillStyle = pick(['#ffffff', '#fff6d8', '#d8e6ff', '#ffe2f0']);
      ctx.globalAlpha = R(0.5, 1);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      if (r > 1.6) { glow(ctx, x, y, r * 6, '255,255,255', 0.25); ctx.fillRect(x - r * 5, y - 0.3, r * 10, 0.6); ctx.fillRect(x - 0.3, y - r * 5, 0.6, r * 10); }
    }
    ctx.globalAlpha = 1;
  }

  function sparkleStar(ctx, x, y, r, col) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
  }

  function birds(ctx, n, x0, y0, x1, y1, col) {
    ctx.strokeStyle = col; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = R(x0, x1), y = R(y0, y1), s = R(4, 10);
      ctx.lineWidth = s * 0.22;
      ctx.beginPath(); ctx.moveTo(x - s, y - s * 0.3); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.7, x, y);
      ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.7, x + s, y - s * 0.3); ctx.stroke();
    }
  }

  function house(ctx, x, y, w, h, wall, roof, lit) {
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.fillStyle = wall; ctx.fillRect(x, y - h, w, h); ctx.strokeRect(x, y - h, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x + w * 0.65, y - h, w * 0.35, h);
    poly(ctx, [[x - w * 0.12, y - h], [x + w / 2, y - h - h * 0.75], [x + w * 1.12, y - h]], roof, true);
    poly(ctx, [[x + w / 2, y - h - h * 0.75], [x + w * 1.12, y - h], [x + w * 0.6, y - h]], 'rgba(0,0,0,0.18)');
    const win = lit ? '#ffd56b' : '#5b7aa8';
    ctx.fillStyle = win;
    ctx.fillRect(x + w * 0.15, y - h * 0.75, w * 0.22, h * 0.25);
    ctx.fillRect(x + w * 0.6, y - h * 0.75, w * 0.22, h * 0.25);
    ctx.fillStyle = '#6b4329'; ctx.fillRect(x + w * 0.4, y - h * 0.42, w * 0.2, h * 0.42);
    if (lit) { glow(ctx, x + w * 0.26, y - h * 0.62, w * 0.5, '255,200,90', 0.35); glow(ctx, x + w * 0.71, y - h * 0.62, w * 0.5, '255,200,90', 0.35); }
  }

  function eye(ctx, x, y, r, iris) {
    C(ctx, x, y, r, '#ffffff', true);
    C(ctx, x + r * 0.08, y + r * 0.06, r * 0.66, iris || '#4a2d18');
    C(ctx, x + r * 0.1, y + r * 0.1, r * 0.38, '#111111');
    C(ctx, x - r * 0.15, y - r * 0.2, r * 0.22, '#ffffff');
    C(ctx, x + r * 0.28, y + r * 0.3, r * 0.1, '#ffffff');
  }
  function smile(ctx, x, y, w, col) {
    ctx.strokeStyle = col || '#3a1d10'; ctx.lineWidth = Math.max(1.5, w * 0.18); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y - w * 0.4, w, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }
  function blush(ctx, x, y, r) { E(ctx, x, y, r, r * 0.6, 'rgba(255,110,130,0.45)'); }
  function begin(ctx, x, y, s, flip, line) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.strokeStyle = line || '#3b2214';
  }

  /* ---------------- characters (feet at x,y; ~100 units tall at s=1) ---------------- */

  function fox(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip);
    ctx.beginPath(); ctx.moveTo(18, -12); ctx.bezierCurveTo(70, -5, 92, -55, 70, -88); ctx.bezierCurveTo(60, -60, 40, -40, 14, -40); ctx.closePath();
    ctx.fillStyle = '#e8742a'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(70, -88); ctx.bezierCurveTo(80, -70, 76, -58, 70, -52); ctx.bezierCurveTo(64, -62, 62, -72, 70, -88); ctx.fillStyle = '#fff6ea'; ctx.fill();
    E(ctx, 0, -36, 30, 36, '#e8742a', 0, true);
    E(ctx, 0, -32, 16, 25, '#fff6ea');
    E(ctx, -14, -3, 11, 6, '#3a2014', 0, true); E(ctx, 14, -3, 11, 6, '#3a2014', 0, true);
    poly(ctx, [[-26, -92], [-30, -128], [-6, -104]], '#e8742a', true); poly(ctx, [[-23, -98], [-26, -120], [-12, -104]], '#4a2414');
    poly(ctx, [[26, -92], [30, -128], [6, -104]], '#e8742a', true); poly(ctx, [[23, -98], [26, -120], [12, -104]], '#4a2414');
    E(ctx, 0, -82, 32, 25, '#e8742a', 0, true);
    E(ctx, -15, -72, 15, 10, '#fff6ea'); E(ctx, 15, -72, 15, 10, '#fff6ea');
    E(ctx, 0, -70, 10, 8, '#fff6ea');
    C(ctx, 0, -75, 4.5, '#2a1a10');
    eye(ctx, -12, -87, 6.5); eye(ctx, 12, -87, 6.5);
    blush(ctx, -22, -76, 5); blush(ctx, 22, -76, 5);
    smile(ctx, 0, -66, 5);
    ctx.restore();
  }

  function owl(ctx, x, y, s) {
    begin(ctx, x, y, s);
    E(ctx, 0, -45, 34, 45, '#8a5a3a', 0, true);
    E(ctx, 0, -38, 22, 32, '#e9d2b0');
    ctx.strokeStyle = '#b48a62'; ctx.lineWidth = 1.5;
    for (let r = 0; r < 5; r++) for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.arc(k * 8 + (r % 2) * 4, -56 + r * 9, 4, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke(); }
    ctx.strokeStyle = '#3b2214'; ctx.lineWidth = 2.4;
    E(ctx, -30, -45, 10, 26, '#6e4428', 0.25, true); E(ctx, 30, -45, 10, 26, '#6e4428', -0.25, true);
    poly(ctx, [[-28, -78], [-34, -102], [-12, -86]], '#8a5a3a', true); poly(ctx, [[28, -78], [34, -102], [12, -86]], '#8a5a3a', true);
    C(ctx, -14, -72, 14, '#f3c35a', true); C(ctx, 14, -72, 14, '#f3c35a', true);
    eye(ctx, -14, -72, 10, '#7a4a1a'); eye(ctx, 14, -72, 10, '#7a4a1a');
    poly(ctx, [[-5, -62], [5, -62], [0, -52]], '#f0a030', true);
    for (const fx of [-10, 10]) for (const d of [-4, 0, 4]) E(ctx, fx + d, -1, 2.5, 5, '#f0a030');
    ctx.restore();
  }

  function rabbit(ctx, x, y, s, flip, col) {
    col = col || '#d9d4cf';
    begin(ctx, x, y, s, flip);
    E(ctx, 22, -14, 10, 9, '#ffffff', 0, true);
    E(ctx, 0, -30, 26, 30, col, 0, true);
    E(ctx, 0, -26, 14, 20, '#f6f2ee');
    E(ctx, -12, -3, 11, 6, col, 0, true); E(ctx, 12, -3, 11, 6, col, 0, true);
    E(ctx, -10, -105, 8, 26, col, -0.15, true); E(ctx, -10, -105, 4, 19, '#f4a9b8', -0.15);
    E(ctx, 10, -105, 8, 26, col, 0.15, true); E(ctx, 10, -105, 4, 19, '#f4a9b8', 0.15);
    E(ctx, 0, -68, 25, 22, col, 0, true);
    eye(ctx, -9, -72, 5.5); eye(ctx, 9, -72, 5.5);
    E(ctx, 0, -62, 3.5, 2.6, '#e57a90');
    blush(ctx, -16, -61, 5); blush(ctx, 16, -61, 5);
    smile(ctx, 0, -55, 3.5);
    ctx.restore();
  }

  function hedgehog(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip);
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) { const a = Math.PI + i * Math.PI / 18, r = i % 2 ? 40 : 52; ctx.lineTo(Math.cos(a) * r * 1.1 + 5, Math.sin(a) * r * 0.9 - 8); }
    ctx.closePath(); ctx.fillStyle = '#6b4a35'; ctx.fill(); ctx.stroke();
    E(ctx, -30, -18, 22, 18, '#e9c9a0', 0, true);
    C(ctx, -50, -20, 4, '#2a1a10');
    eye(ctx, -32, -26, 4.5);
    blush(ctx, -36, -14, 4);
    E(ctx, -18, -2, 8, 5, '#4a3020', 0, true); E(ctx, 18, -2, 8, 5, '#4a3020', 0, true);
    ctx.restore();
  }

  function dragon(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip, '#2a1840');
    // tail
    ctx.beginPath(); ctx.moveTo(30, -20); ctx.bezierCurveTo(90, -10, 120, -40, 140, -80); ctx.lineTo(150, -76); ctx.bezierCurveTo(130, -20, 90, 10, 20, 0); ctx.closePath();
    ctx.fillStyle = '#8e5bd6'; ctx.fill(); ctx.stroke();
    poly(ctx, [[140, -80], [162, -100], [158, -70], [150, -76]], '#ff9d5c', true);
    // wings
    ctx.beginPath(); ctx.moveTo(10, -90); ctx.lineTo(70, -170); ctx.quadraticCurveTo(80, -130, 105, -125); ctx.quadraticCurveTo(80, -110, 90, -85); ctx.quadraticCurveTo(55, -95, 25, -70); ctx.closePath();
    ctx.fillStyle = '#5ec8b8'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -90); ctx.lineTo(-60, -160); ctx.quadraticCurveTo(-68, -125, -88, -118); ctx.quadraticCurveTo(-68, -105, -74, -85); ctx.quadraticCurveTo(-45, -92, -20, -70); ctx.closePath();
    ctx.fillStyle = '#4bb0a2'; ctx.fill(); ctx.stroke();
    // body
    E(ctx, 0, -55, 44, 56, '#8e5bd6', 0, true);
    E(ctx, 0, -48, 28, 42, '#ffd977');
    ctx.strokeStyle = '#e0b04a'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-24 + Math.abs(i - 2.5) * 2, -80 + i * 12); ctx.lineTo(24 - Math.abs(i - 2.5) * 2, -80 + i * 12); ctx.stroke(); }
    ctx.strokeStyle = '#2a1840'; ctx.lineWidth = 2.4;
    E(ctx, -24, -6, 16, 9, '#7b49c4', 0, true); E(ctx, 24, -6, 16, 9, '#7b49c4', 0, true);
    E(ctx, -38, -62, 10, 18, '#8e5bd6', 0.5, true); E(ctx, 38, -62, 10, 18, '#8e5bd6', -0.5, true);
    // head
    poly(ctx, [[-22, -150], [-34, -186], [-8, -160]], '#ffd977', true);
    poly(ctx, [[22, -150], [34, -186], [8, -160]], '#ffd977', true);
    E(ctx, 0, -130, 40, 34, '#8e5bd6', 0, true);
    E(ctx, 0, -114, 26, 16, '#a983e6', 0, true);
    C(ctx, -8, -118, 3, '#2a1840'); C(ctx, 8, -118, 3, '#2a1840');
    eye(ctx, -16, -140, 9, '#3fa86a'); eye(ctx, 16, -140, 9, '#3fa86a');
    blush(ctx, -30, -122, 7); blush(ctx, 30, -122, 7);
    smile(ctx, 0, -104, 7, '#2a1840');
    ctx.restore();
  }

  function catAstronaut(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
    ctx.lineWidth = 2.4; ctx.strokeStyle = '#26324a'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#c9d3e6'; ctx.fillRect(-46, -70, 20, 46); ctx.strokeRect(-46, -70, 20, 46);
    E(ctx, -18, -8, 12, 22, '#f2f4fa', 0.3, true); E(ctx, 18, -8, 12, 22, '#f2f4fa', -0.3, true);
    E(ctx, -18, 12, 13, 8, '#ff7b54', 0, true); E(ctx, 18, 12, 13, 8, '#ff7b54', 0, true);
    E(ctx, 0, -45, 30, 34, '#f2f4fa', 0, true);
    ctx.fillStyle = '#5aa0ff'; ctx.fillRect(-12, -54, 24, 16); ctx.strokeRect(-12, -54, 24, 16);
    C(ctx, -6, -46, 3, '#ff5470'); C(ctx, 4, -46, 3, '#ffd23f');
    E(ctx, -34, -48, 10, 20, '#f2f4fa', 0.6, true); E(ctx, 36, -58, 10, 20, '#f2f4fa', -1.1, true);
    C(ctx, 48, -72, 8, '#ff7b54', true);
    // head inside helmet
    C(ctx, 0, -105, 40, 'rgba(180,220,255,0.35)', true);
    poly(ctx, [[-22, -112], [-26, -140], [-6, -122]], '#f4a24a', true);
    poly(ctx, [[22, -112], [26, -140], [6, -122]], '#f4a24a', true);
    E(ctx, 0, -100, 26, 22, '#f4a24a', 0, true);
    ctx.strokeStyle = '#c66f1e'; ctx.lineWidth = 2.5;
    for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(k * 7, -121); ctx.lineTo(k * 6, -111); ctx.stroke(); }
    ctx.strokeStyle = '#26324a'; ctx.lineWidth = 2.4;
    E(ctx, 0, -92, 12, 8, '#fff3e0');
    eye(ctx, -10, -104, 6, '#3fae5a'); eye(ctx, 10, -104, 6, '#3fae5a');
    E(ctx, 0, -95, 3.5, 2.5, '#e86a7a');
    ctx.lineWidth = 1; for (const sx of [-1, 1]) for (const d of [-3, 2]) { ctx.beginPath(); ctx.moveTo(sx * 12, -93 + d); ctx.lineTo(sx * 30, -96 + d * 2); ctx.stroke(); }
    E(ctx, -18, -128, 14, 6, 'rgba(255,255,255,0.6)', -0.5);
    ctx.restore();
  }

  function octopus(ctx, x, y, s) {
    begin(ctx, x, y, s, false, '#6a1f3a');
    for (let i = 0; i < 8; i++) {
      const bx = -45 + i * 13, dir = i < 4 ? -1 : 1, len = R(60, 85);
      ctx.beginPath(); ctx.moveTo(bx - 7, -40);
      ctx.bezierCurveTo(bx - 7 + dir * 10, -10, bx + dir * 30, 0, bx + dir * (20 + len * 0.3), len * 0.35 - 20);
      ctx.bezierCurveTo(bx + dir * (24 + len * 0.3), len * 0.35 - 6, bx + dir * 18, -5, bx + 7, -40);
      ctx.fillStyle = '#f07a9a'; ctx.fill(); ctx.stroke();
      for (let k = 0; k < 3; k++) C(ctx, bx + dir * (6 + k * 7), -22 + k * 8, 2.5, '#ffd0dc');
    }
    E(ctx, 0, -78, 54, 52, '#f07a9a', 0, true);
    for (let i = 0; i < 6; i++) C(ctx, R(-35, 35), R(-115, -85), R(3, 6), '#e35d84');
    eye(ctx, -18, -72, 12, '#5a2d82'); eye(ctx, 18, -72, 12, '#5a2d82');
    blush(ctx, -34, -56, 8); blush(ctx, 34, -56, 8);
    smile(ctx, 0, -52, 9, '#6a1f3a');
    ctx.restore();
  }

  function turtle(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip, '#1f4a32');
    E(ctx, -50, -10, 20, 9, '#8bd17c', -0.6, true); E(ctx, 40, -6, 20, 9, '#8bd17c', 0.6, true);
    E(ctx, -40, -50, 26, 10, '#8bd17c', 0.5, true); E(ctx, 46, -48, 22, 9, '#8bd17c', -0.6, true);
    E(ctx, -78, -40, 22, 18, '#8bd17c', 0, true);
    eye(ctx, -84, -45, 6); smile(ctx, -84, -33, 4, '#1f4a32');
    E(ctx, 0, -32, 62, 34, '#3f8f5a', 0, true);
    ctx.fillStyle = '#5fb070';
    for (const [hx, hy] of [[0, -40], [-28, -32], [28, -32], [-14, -16], [14, -16], [-14, -50], [14, -50]]) {
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.lineTo(hx + Math.cos(a) * 11, hy + Math.sin(a) * 9); } ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    E(ctx, -18, -54, 14, 5, 'rgba(255,255,255,0.3)', -0.3);
    ctx.restore();
  }

  function fish(ctx, x, y, s, col, stripe, flip) {
    begin(ctx, x, y, s, flip, 'rgba(0,0,0,0.5)');
    poly(ctx, [[22, 0], [44, -16], [40, 0], [44, 16]], stripe, true);
    E(ctx, 0, 0, 28, 17, col, 0, true);
    poly(ctx, [[-4, -15], [10, -26], [16, -12]], stripe, true);
    ctx.fillStyle = stripe; ctx.fillRect(2, -15, 6, 30);
    eye(ctx, -14, -3, 5, '#123');
    ctx.restore();
  }

  function crab(ctx, x, y, s) {
    begin(ctx, x, y, s, false, '#7a1b10');
    ctx.lineWidth = 4;
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sx * 20, -14 + k * 4); ctx.lineTo(sx * (36 + k * 4), -6 + k * 6); ctx.lineTo(sx * (40 + k * 5), 4 + k * 3); ctx.stroke(); }
    ctx.lineWidth = 2.4;
    for (const sx of [-1, 1]) { E(ctx, sx * 46, -42, 14, 11, '#ef5a3c', sx * 0.4, true); poly(ctx, [[sx * 50, -48], [sx * 64, -58], [sx * 58, -40]], '#ffe7d8'); ctx.beginPath(); ctx.moveTo(sx * 24, -22); ctx.lineTo(sx * 40, -36); ctx.stroke(); }
    E(ctx, 0, -20, 30, 20, '#ef5a3c', 0, true);
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 8, -36); ctx.lineTo(sx * 10, -48); ctx.stroke(); eye(ctx, sx * 10, -52, 6, '#223'); }
    smile(ctx, 0, -14, 6, '#7a1b10');
    ctx.restore();
  }

  function cow(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip, '#2a2a2a');
    for (const lx of [-34, -18, 18, 34]) { ctx.fillStyle = '#f6f2ea'; ctx.fillRect(lx - 6, -30, 12, 30); ctx.strokeRect(lx - 6, -30, 12, 30); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(lx - 6, -6, 12, 6); }
    E(ctx, 0, -48, 52, 30, '#f6f2ea', 0, true);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, -48, 52, 30, 0, 0, TAU); ctx.clip();
    for (const [px, py, r] of [[-20, -60, 16], [18, -40, 14], [36, -62, 10], [-38, -36, 9]]) E(ctx, px, py, r * 1.3, r, '#2f2f2f', R(0, 3));
    ctx.restore();
    ctx.strokeStyle = '#2a2a2a'; ctx.beginPath(); ctx.moveTo(50, -56); ctx.quadraticCurveTo(66, -40, 58, -22); ctx.stroke(); C(ctx, 58, -20, 4, '#2f2f2f');
    E(ctx, -26, -14, 9, 6, '#f6a8b8', 0, true);
    // head
    poly(ctx, [[-62, -96], [-70, -110], [-56, -100]], '#f3e2b0', true); poly(ctx, [[-38, -96], [-30, -110], [-44, -100]], '#f3e2b0', true);
    E(ctx, -72, -88, 12, 6, '#f6f2ea', 0.4, true); E(ctx, -28, -88, 12, 6, '#f6f2ea', -0.4, true);
    E(ctx, -50, -76, 24, 26, '#f6f2ea', 0, true);
    E(ctx, -50, -58, 22, 14, '#f6b6c4', 0, true);
    C(ctx, -57, -58, 3, '#9a5060'); C(ctx, -43, -58, 3, '#9a5060');
    E(ctx, -40, -88, 9, 7, '#2f2f2f');
    eye(ctx, -58, -82, 5.5); eye(ctx, -42, -82, 5.5);
    ctx.restore();
  }

  function pig(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip, '#8a3d4f');
    for (const lx of [-24, -10, 12, 26]) { ctx.fillStyle = '#f5a6b8'; ctx.fillRect(lx - 5, -18, 10, 18); ctx.strokeRect(lx - 5, -18, 10, 18); }
    ctx.beginPath(); ctx.moveTo(38, -34); ctx.bezierCurveTo(52, -40, 50, -26, 44, -28); ctx.bezierCurveTo(40, -30, 46, -40, 54, -36); ctx.stroke();
    E(ctx, 0, -34, 40, 24, '#f8b4c4', 0, true);
    poly(ctx, [[-44, -66], [-50, -82], [-34, -70]], '#f5a6b8', true); poly(ctx, [[-22, -66], [-16, -82], [-30, -70]], '#f5a6b8', true);
    E(ctx, -34, -50, 22, 20, '#f8b4c4', 0, true);
    E(ctx, -40, -42, 10, 7, '#f392aa', 0, true);
    C(ctx, -44, -42, 2, '#8a3d4f'); C(ctx, -36, -42, 2, '#8a3d4f');
    eye(ctx, -42, -56, 4.5); eye(ctx, -26, -56, 4.5);
    blush(ctx, -20, -44, 4);
    ctx.restore();
  }

  function chicken(ctx, x, y, s, flip, col) {
    begin(ctx, x, y, s, flip, '#5a3a14');
    ctx.strokeStyle = '#e09a20'; ctx.lineWidth = 3;
    for (const lx of [-6, 6]) { ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx, 0); ctx.lineTo(lx - 5, 2); ctx.moveTo(lx, 0); ctx.lineTo(lx + 5, 2); ctx.stroke(); }
    ctx.strokeStyle = '#5a3a14'; ctx.lineWidth = 2;
    poly(ctx, [[18, -30], [34, -48], [30, -26]], col || '#ffffff', true);
    E(ctx, 0, -28, 22, 16, col || '#ffffff', 0, true);
    E(ctx, 4, -28, 12, 7, 'rgba(0,0,0,0.08)', 0.3);
    C(ctx, -16, -46, 11, col || '#ffffff', true);
    poly(ctx, [[-22, -56], [-20, -64], [-16, -58], [-12, -65], [-10, -55]], '#e5322d', true);
    poly(ctx, [[-26, -46], [-34, -43], [-26, -40]], '#f0a020', true);
    E(ctx, -24, -36, 3, 5, '#e5322d');
    C(ctx, -18, -48, 2.4, '#111');
    ctx.restore();
  }

  function sheep(ctx, x, y, s, flip) {
    begin(ctx, x, y, s, flip, '#5a5048');
    for (const lx of [-20, -8, 10, 22]) { ctx.fillStyle = '#3a3330'; ctx.fillRect(lx - 4, -18, 8, 18); }
    for (let i = 0; i < 14; i++) C(ctx, R(-30, 30), R(-48, -24), R(10, 15), '#fbf8f2', true);
    for (let i = 0; i < 10; i++) C(ctx, R(-28, 28), R(-48, -26), R(8, 12), '#ffffff');
    E(ctx, -36, -46, 13, 16, '#3a3330', 0.3, true);
    E(ctx, -46, -52, 8, 4, '#3a3330', 0.4);
    eye(ctx, -40, -50, 3.8);
    for (let i = 0; i < 4; i++) C(ctx, -34 + R(-6, 6), -60 + R(-3, 3), 6, '#ffffff', true);
    ctx.restore();
  }

  function bee(ctx, x, y, s) {
    begin(ctx, x, y, s, false, '#2a1a00');
    E(ctx, -4, -10, 7, 10, 'rgba(220,240,255,0.8)', -0.4, true); E(ctx, 6, -10, 7, 10, 'rgba(220,240,255,0.8)', 0.4, true);
    E(ctx, 0, 0, 12, 8, '#ffcc33', 0, true);
    ctx.fillStyle = '#2a1a00'; ctx.fillRect(-3, -7, 4, 14); ctx.fillRect(5, -6, 3, 12);
    C(ctx, -9, -2, 2, '#2a1a00');
    ctx.restore();
  }

  function butterfly(ctx, x, y, s, c1, c2) {
    begin(ctx, x, y, s, false, '#2a1a20');
    E(ctx, -9, -6, 10, 12, c1, -0.5, true); E(ctx, 9, -6, 10, 12, c1, 0.5, true);
    E(ctx, -7, 8, 7, 8, c2, 0.4, true); E(ctx, 7, 8, 7, 8, c2, -0.4, true);
    C(ctx, -9, -8, 3, 'rgba(255,255,255,0.7)'); C(ctx, 9, -8, 3, 'rgba(255,255,255,0.7)');
    E(ctx, 0, 0, 2.5, 12, '#2a1a20');
    ctx.restore();
  }

  function mushroom(ctx, x, y, s, cap) {
    begin(ctx, x, y, s, false, '#4a2a1a');
    ctx.fillStyle = '#f4ead8'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-6, -18, -6, -24); ctx.lineTo(6, -24); ctx.quadraticCurveTo(6, -18, 8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, -22); ctx.quadraticCurveTo(-22, -48, 0, -50); ctx.quadraticCurveTo(22, -48, 24, -22); ctx.closePath();
    ctx.fillStyle = cap || '#e2382f'; ctx.fill(); ctx.stroke();
    for (const [dx, dy, r] of [[-12, -34, 4], [4, -42, 3.5], [12, -30, 3], [-2, -28, 2.5]]) C(ctx, dx, dy, r, '#fff8f0');
    ctx.restore();
  }

  /* ---------------- scenes ---------------- */

  function meadowForeground(ctx, top, cols) {
    const pts = hills(ctx, top, 30, cols.base, 0.6);
    ctx.save(); ctx.beginPath(); ctx.moveTo(-10, DH); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW + 10, DH); ctx.clip();
    ctx.fillStyle = lg(ctx, 0, top - 30, 0, DH, [[0, cols.base], [1, cols.dark]]); ctx.fillRect(0, top - 40, DW, DH);
    for (let i = 0; i < 1600; i++) { E(ctx, R(0, DW), R(top - 30, DH), R(3, 10), R(1.5, 4), pick(cols.dabs), R(-0.4, 0.4)); }
    ctx.restore();
    return pts;
  }

  const scenes = [];

  scenes.push({
    id: 'alpine-lake', title: 'Alpine Lake at Dawn', category: 'nature', seed: 101,
    draw(ctx, c) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 560, [[0, '#1f3c7a'], [0.4, '#6d74b4'], [0.72, '#efa38e'], [1, '#ffe2ae']]);
      ctx.fillRect(0, 0, DW, 580);
      glow(ctx, 1000, 470, 420, '255,214,160', 0.85);
      C(ctx, 1000, 470, 34, '#fff3d4');
      for (let i = 0; i < 18; i++) cloud(ctx, R(-50, DW + 50), R(50, 360), R(70, 230), pick(['#f9cdbc', '#f3b6c0', '#fde0c8']), pick(['#b78aa8', '#9c86b4', '#c993a6']));
      birds(ctx, 14, 300, 160, 700, 300, 'rgba(40,30,60,0.7)');
      mountains(ctx, { low: 520, high: 120, color: '#8c90c4', snow: 270, haze: '240,190,170', rough: 0.55 });
      mountains(ctx, { low: 545, high: 250, color: '#5b679a', snow: 340, haze: '230,170,160', rough: 0.5 });
      const near = hills(ctx, 560, 110, '#3d5c55', 0.55, 600);
      for (let x = -10; x < DW + 10; x += R(5, 10)) pine(ctx, x, yOn(near, x) + R(20, 60), R(28, 70), pick(['#1f3d33', '#244a3a', '#183429', '#2c5444']));
      for (let x = -10; x < DW + 10; x += R(6, 11)) pine(ctx, x, 566 + R(-4, 4), R(40, 95), pick(['#163026', '#1d3b2f', '#122a20']));
      // lake + reflection
      ctx.fillStyle = lg(ctx, 0, 565, 0, 860, [[0, '#7c86b5'], [1, '#2b4a6e']]); ctx.fillRect(0, 565, DW, 300);
      reflect(ctx, c, 566, 290, 0.8);
      ctx.fillStyle = lg(ctx, 0, 566, 0, 860, [[0, 'rgba(40,70,120,0.15)'], [1, 'rgba(20,40,70,0.65)']]); ctx.fillRect(0, 566, DW, 300);
      for (let i = 0; i < 1400; i++) { const y = R(568, 860), w = R(6, 40) * (0.4 + (y - 566) / 300); ctx.fillStyle = RNG() < 0.6 ? `rgba(255,230,210,${R(0.08, 0.3)})` : `rgba(10,20,50,${R(0.08, 0.25)})`; ctx.fillRect(R(0, DW), y, w, R(0.6, 1.8)); }
      glow(ctx, 1000, 640, 160, '255,220,170', 0.25);
      for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,240,200,${R(0.2, 0.7)})`; ctx.fillRect(1000 + R(-60, 60) * (1 + R(0, 2)), R(580, 800), R(8, 30), 1.4); }
      // shore
      const sp = meadowForeground(ctx, 845, { base: '#4f7a3a', dark: '#2b4a24', dabs: ['#5c8a40', '#3e6a32', '#6f9a48', '#36592b'] });
      for (let i = 0; i < 22; i++) { const x = R(0, DW), y = R(860, 990), r = R(10, 34); E(ctx, x, y, r * 1.4, r, '#7d7a80'); E(ctx, x - r * 0.3, y - r * 0.3, r * 0.9, r * 0.55, '#a5a2a6'); E(ctx, x + r * 0.2, y + r * 0.4, r * 1.1, r * 0.4, 'rgba(0,0,0,0.25)'); }
      grass(ctx, 0, DW, 850, 1000, 3200, ['#6da04a', '#4e7e36', '#88b85a', '#3b6a2c'], 10, 26);
      for (let i = 0; i < 700; i++) { const y = R(860, 1000); flower(ctx, R(0, DW), y, R(2.5, 6) * (0.6 + (y - 850) / 200), pick(['#ffd34d', '#ffffff', '#ff8fb1', '#b58cff', '#ff6b4a', '#7fc8ff']), pick(['#f5a623', '#ffcf3d', '#7a4a1a'])); }
    }
  });

  scenes.push({
    id: 'enchanted-forest', title: 'Enchanted Forest', category: 'nature', seed: 202,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, DH, [[0, '#cfe8c0'], [0.5, '#7fb07a'], [1, '#2f5a36']]);
      ctx.fillRect(0, 0, DW, DH);
      glow(ctx, 760, 180, 600, '255,250,210', 0.8);
      for (let layer = 0; layer < 4; layer++) {
        const k = layer / 3;
        const col = ['#a9cba0', '#7aa676', '#4f7d52', '#2d5235'][layer];
        for (let i = 0; i < 20 - layer * 3; i++) {
          const x = R(-40, DW + 40), w = R(14, 30) * (1 + k * 2.2);
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(x - w * 0.5, 0); ctx.lineTo(x + w * 0.5, 0); ctx.lineTo(x + w * 0.6, 700 + layer * 60); ctx.lineTo(x - w * 0.8, 700 + layer * 60); ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + w * 0.1, 0, w * 0.45, 700 + layer * 60);
          if (layer > 1) for (let j = 0; j < 40; j++) { ctx.fillStyle = `rgba(${RNG() < 0.5 ? '0,0,0' : '255,255,220'},0.1)`; ctx.fillRect(x - w * 0.4 + R(0, w * 0.8), R(0, 720), R(1, 3), R(10, 40)); }
        }
        const canopy = ['#9cc48e', '#6f9e64', '#4a7a46', '#2b5530'][layer];
        for (let i = 0; i < 70; i++) C(ctx, R(-50, DW + 50), R(-40, 130 - layer * 20), R(40, 110), canopy);
        for (let i = 0; i < 50; i++) C(ctx, R(-50, DW + 50), R(-40, 150 - layer * 20), R(10, 30), shade(canopy, 0.15));
      }
      // light rays
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) { const x = R(450, 1100), w = R(20, 70); ctx.fillStyle = lg(ctx, 0, 0, 0, 900, [[0, 'rgba(255,250,200,0.22)'], [1, 'rgba(255,250,200,0)']]); poly(ctx, [[x, -10], [x + w, -10], [x + w + 260 + R(0, 120), 950], [x + 140, 950]], ctx.fillStyle); }
      ctx.restore();
      // ground
      ctx.fillStyle = lg(ctx, 0, 680, 0, DH, [[0, '#5b7d3e'], [1, '#2f4a24']]);
      ctx.beginPath(); ctx.moveTo(0, 720); ctx.bezierCurveTo(400, 680, 900, 760, DW, 700); ctx.lineTo(DW, DH); ctx.lineTo(0, DH); ctx.fill();
      // path
      ctx.fillStyle = '#c4a46e';
      ctx.beginPath(); ctx.moveTo(640, 712); ctx.bezierCurveTo(600, 800, 820, 860, 560, DH + 10); ctx.lineTo(900, DH + 10); ctx.bezierCurveTo(980, 880, 720, 800, 700, 712); ctx.fill();
      for (let i = 0; i < 400; i++) E(ctx, R(560, 960), R(720, DH), R(2, 6), R(1, 3), pick(['#a88a58', '#d8bc88', '#8f7449']));
      // big foreground trunks
      for (const [x, w, col] of [[90, 120, '#3b2a20'], [1300, 150, '#33251c'], [420, 60, '#4a3627']]) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(x - w / 2, -10); ctx.lineTo(x + w / 2, -10); ctx.quadraticCurveTo(x + w * 0.45, 600, x + w * 0.9, 900); ctx.lineTo(x - w * 0.9, 900); ctx.quadraticCurveTo(x - w * 0.45, 600, x - w / 2, -10); ctx.fill();
        for (let j = 0; j < 160; j++) { ctx.strokeStyle = `rgba(${RNG() < 0.5 ? '0,0,0' : '200,170,130'},${R(0.1, 0.3)})`; ctx.lineWidth = R(1, 3); const xx = x + R(-w * 0.45, w * 0.45), yy = R(0, 860); ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + R(-3, 3), yy + R(15, 50)); ctx.stroke(); }
        for (let j = 0; j < 50; j++) C(ctx, x + R(-w * 0.5, w * 0.1), R(200, 880), R(4, 12), pick(['#6f9a3c', '#86b04a', '#557d2e']));
      }
      // ferns
      for (let i = 0; i < 70; i++) {
        const x = R(0, DW), y = R(740, DH), h = R(40, 110), a0 = R(-2.3, -0.8);
        ctx.strokeStyle = pick(['#4f8a3a', '#3c7030', '#6aa848']); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); const ex = x + Math.cos(a0) * h, ey = y + Math.sin(a0) * h; ctx.quadraticCurveTo(x, y - h * 0.5, ex, ey); ctx.stroke();
        for (let k = 1; k < 12; k++) { const t = k / 12, px = x + (ex - x) * t, py = y + (ey - y) * t - Math.sin(t * Math.PI) * h * 0.1, l = (1 - t) * h * 0.28; E(ctx, px - l * 0.5, py - 2, l * 0.5, 3, ctx.strokeStyle, -0.6); E(ctx, px + l * 0.5, py - 2, l * 0.5, 3, ctx.strokeStyle, 0.6); }
      }
      grass(ctx, 0, DW, 720, DH, 2200, ['#6aa848', '#4f8a3a', '#8cc060', '#355f28'], 8, 24);
      for (let i = 0; i < 26; i++) mushroom(ctx, R(30, DW - 30), R(780, 990), R(0.5, 1.3), pick(['#e2382f', '#e2382f', '#f08a24', '#b7643a']));
      for (let i = 0; i < 260; i++) flower(ctx, R(0, DW), R(740, DH), R(2, 5), pick(['#fff6c0', '#ffffff', '#c7b3ff', '#ffc2d6']), '#f5c242');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 160; i++) { const x = R(0, DW), y = R(250, 950); glow(ctx, x, y, R(6, 16), '220,255,120', 0.6); C(ctx, x, y, 1.6, '#fbffd0'); }
      ctx.restore();
      for (let i = 0; i < 9; i++) butterfly(ctx, R(200, 1200), R(300, 800), R(0.7, 1.2), pick(['#ffb347', '#7fd3ff', '#ff8fd1', '#fff27a']), pick(['#ff7a3c', '#4aa3e0', '#d65aa8']));
    }
  });

  scenes.push({
    id: 'northern-lights', title: 'Northern Lights over the Cabin', category: 'nature', seed: 303,
    draw(ctx, c) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 700, [[0, '#030817'], [0.5, '#0b1f45'], [1, '#1d4a6e']]);
      ctx.fillRect(0, 0, DW, 720);
      // milky way
      ctx.save(); ctx.translate(700, 300); ctx.rotate(-0.5);
      for (let i = 0; i < 2500; i++) { const x = R(-900, 900), y = (RNG() + RNG() + RNG() - 1.5) * 90; ctx.fillStyle = `rgba(220,220,255,${R(0.1, 0.6)})`; ctx.fillRect(x, y, R(0.6, 1.6), R(0.6, 1.6)); }
      for (let i = 0; i < 40; i++) glow(ctx, R(-800, 800), R(-50, 50), R(40, 120), '150,140,220', 0.06);
      ctx.restore();
      stars(ctx, 1500, 0, 0, DW, 650, 2.8);
      // aurora curtains
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [base, amp, hue, ph] of [[300, 90, '80,255,170', 0], [380, 70, '60,220,255', 2], [240, 60, '200,110,255', 4]]) {
        for (let x = -20; x < DW + 20; x += 1.6) {
          const y = base + Math.sin(x * 0.006 + ph) * amp + Math.sin(x * 0.017 + ph * 2) * amp * 0.35;
          const h = 160 + Math.sin(x * 0.011 + ph) * 80 + R(0, 50);
          ctx.fillStyle = lg(ctx, 0, y - h, 0, y + 20, [[0, `rgba(${hue},0)`], [0.7, `rgba(${hue},${R(0.04, 0.09)})`], [0.95, `rgba(${hue},0.16)`], [1, `rgba(${hue},0)`]]);
          ctx.fillRect(x, y - h, 1.8, h + 20);
        }
      }
      ctx.restore();
      mountains(ctx, { low: 640, high: 380, color: '#24395a', snow: 520, snowColor: '#9fb6d6', haze: '30,70,110', rough: 0.55 });
      const ground = hills(ctx, 690, 50, '#cfe0f2', 0.5);
      ctx.fillStyle = lg(ctx, 0, 640, 0, DH, [[0, '#d6e6f6'], [0.6, '#9fbad6'], [1, '#6f8fb6']]); ctx.beginPath(); ctx.moveTo(0, DH); ground.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW, DH); ctx.fill();
      // frozen lake reflecting aurora
      ctx.fillStyle = '#163a5c'; E(ctx, 420, 790, 330, 60, '#1a3d60');
      ctx.save(); ctx.beginPath(); ctx.ellipse(420, 790, 330, 60, 0, 0, TAU); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(${pick(['80,255,170', '60,220,255', '200,110,255'])},${R(0.05, 0.2)})`; ctx.fillRect(R(90, 750), R(735, 850), R(2, 5), R(10, 50)); }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(255,255,255,${R(0.1, 0.4)})`; ctx.fillRect(R(90, 750), R(735, 850), R(10, 40), 1); }
      ctx.restore();
      for (let x = -10; x < DW + 10; x += R(14, 30)) { const y = yOn(ground, x) + R(5, 20); if (x > 60 && x < 780 && y > 720 && y < 860) continue; pine(ctx, x, y, R(60, 150), pick(['#0f2a2a', '#12302e', '#0c2424']), true); }
      // cabin
      const cx = 940, cy = 760;
      glow(ctx, cx + 80, cy - 40, 260, '255,190,90', 0.35);
      ctx.fillStyle = '#5a3a26'; ctx.fillRect(cx, cy - 90, 170, 90);
      for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#6a4630' : '#4e321f'; ctx.fillRect(cx, cy - 90 + i * 11.25, 170, 11.25); }
      poly(ctx, [[cx - 25, cy - 88], [cx + 85, cy - 170], [cx + 195, cy - 88]], '#3a2a20');
      poly(ctx, [[cx - 30, cy - 86], [cx + 85, cy - 178], [cx + 200, cy - 86], [cx + 190, cy - 98], [cx + 85, cy - 162], [cx - 20, cy - 98]], '#f2f7ff');
      ctx.fillStyle = '#4a3a30'; ctx.fillRect(cx + 120, cy - 185, 18, 50);
      for (let i = 0; i < 18; i++) C(ctx, cx + 129 + i * 6 + Math.sin(i) * 10, cy - 195 - i * 14, 8 + i * 1.5, `rgba(200,210,230,${0.25 - i * 0.012})`);
      for (const wx of [cx + 20, cx + 115]) { ctx.fillStyle = '#ffcf66'; ctx.fillRect(wx, cy - 66, 34, 30); ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 3; ctx.strokeRect(wx, cy - 66, 34, 30); ctx.beginPath(); ctx.moveTo(wx + 17, cy - 66); ctx.lineTo(wx + 17, cy - 36); ctx.moveTo(wx, cy - 51); ctx.lineTo(wx + 34, cy - 51); ctx.stroke(); }
      ctx.fillStyle = '#3a2416'; ctx.fillRect(cx + 66, cy - 60, 34, 60);
      E(ctx, cx + 85, cy + 4, 140, 14, '#ffffff');
      // footprints & snow sparkle
      for (let i = 0; i < 30; i++) { const t = i / 30; E(ctx, cx + 80 - t * 500 + (i % 2) * 10, cy + 20 + t * 200, 4 + t * 4, 2 + t * 2, 'rgba(70,100,150,0.45)'); }
      for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(255,255,255,${R(0.3, 0.9)})`; ctx.fillRect(R(0, DW), R(700, DH), 1.3, 1.3); }
      for (let i = 0; i < 300; i++) E(ctx, R(0, DW), R(820, DH), R(20, 70), R(3, 8), `rgba(90,120,170,${R(0.08, 0.2)})`);
    }
  });

  scenes.push({
    id: 'autumn-valley', title: 'Autumn Valley Village', category: 'nature', seed: 404,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 420, [[0, '#4f8fd6'], [1, '#cfe6f7']]); ctx.fillRect(0, 0, DW, 460);
      for (let i = 0; i < 16; i++) cloud(ctx, R(-50, DW + 50), R(40, 260), R(80, 240), '#ffffff', '#c9d8ea');
      birds(ctx, 10, 800, 120, 1200, 240, 'rgba(40,40,60,0.6)');
      mountains(ctx, { low: 380, high: 220, color: '#7d93b5', haze: '200,220,240', rough: 0.5 });
      const h1 = hills(ctx, 430, 80, '#a5a74e', 0.5);
      for (let i = 0; i < 260; i++) { const x = R(0, DW); tree(ctx, x, yOn(h1, x) + R(10, 40), R(20, 36), pick([['#c45a1c', '#e07b2a', '#f2a94a'], ['#a8321f', '#d24a2a', '#ef7a4a'], ['#c99a1c', '#e8c03a', '#f6dc6a'], ['#5a7a2a', '#7a9a3a', '#9cba4a']])); }
      const h2 = hills(ctx, 560, 90, '#8c9a3e', 0.5);
      // fields patchwork
      ctx.save(); ctx.beginPath(); ctx.moveTo(-10, DH); h2.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW + 10, DH); ctx.clip();
      for (let i = 0; i < 26; i++) {
        const x = R(-100, DW), y = R(500, 760), w = R(140, 300), hh = R(40, 90), col = pick(['#d9b84a', '#b6a43e', '#8ea33a', '#c98a3a', '#a7b85a', '#e0c870']);
        ctx.save(); ctx.translate(x, y); ctx.rotate(R(-0.12, 0.12)); ctx.fillStyle = col; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1.5; for (let k = 0; k < w; k += 7) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + 6, hh); ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
      // river
      ctx.fillStyle = lg(ctx, 0, 560, 0, DH, [[0, '#8fc3e8'], [1, '#3f7fb8']]);
      ctx.beginPath(); ctx.moveTo(780, 560); ctx.bezierCurveTo(700, 650, 980, 720, 760, 820); ctx.bezierCurveTo(600, 890, 560, 940, 520, DH + 5); ctx.lineTo(820, DH + 5); ctx.bezierCurveTo(820, 920, 1000, 860, 1010, 790); ctx.bezierCurveTo(1020, 700, 820, 650, 800, 560); ctx.fill();
      for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(255,255,255,${R(0.15, 0.5)})`; ctx.fillRect(R(540, 1000), R(600, DH), R(4, 18), 1.2); }
      // village
      for (let i = 0; i < 18; i++) { const x = R(150, 650) + (i > 10 ? 520 : 0), y = R(600, 700); house(ctx, x, y, R(30, 50), R(26, 38), pick(['#f3e6cf', '#efd9b4', '#fff4e0', '#e8d0c0']), pick(['#b5432c', '#9a3a26', '#c8653a', '#6a4a3a']), false); }
      // church
      ctx.fillStyle = '#efe3cf'; ctx.fillRect(420, 590, 36, 90); poly(ctx, [[414, 590], [438, 510], [462, 590]], '#5a5a6a'); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(432, 620, 12, 16);
      // bridge
      ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(700, 830); ctx.quadraticCurveTo(820, 780, 960, 820); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = '#5a4030'; for (let k = 0; k < 10; k++) { const t = k / 9, bx = 700 + 260 * t, by = 830 - Math.sin(t * Math.PI) * 32 - 10 * t; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 20); ctx.stroke(); }
      // foreground autumn trees
      for (let i = 0; i < 70; i++) { const x = R(-30, DW + 30), y = R(800, 1050); if (x > 500 && x < 1010 && y < 960) continue; tree(ctx, x, y, R(80, 220), pick([['#a8321f', '#d24a2a', '#ef7a4a', '#ffb07a'], ['#c45a1c', '#e07b2a', '#f2a94a', '#ffd27a'], ['#c99a1c', '#e8c03a', '#f6dc6a', '#fff2a8']])); }
      for (let i = 0; i < 1500; i++) E(ctx, R(0, DW), R(820, DH), R(2, 5), R(1.2, 3), pick(['#e07b2a', '#d24a2a', '#f2c040', '#8a4a1a']), R(0, 3));
      for (let i = 0; i < 12; i++) { const x = R(100, 1300), y = R(680, 780); E(ctx, x, y, 14, 10, '#e8c870'); E(ctx, x - 3, y - 3, 8, 6, '#f6dc8a'); }
    }
  });

  scenes.push({
    id: 'lavender-sunset', title: 'Lavender Fields at Sunset', category: 'nature', seed: 505,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 480, [[0, '#3b3a8a'], [0.35, '#a65c9e'], [0.7, '#f39a6a'], [1, '#ffd98a']]); ctx.fillRect(0, 0, DW, 500);
      glow(ctx, 520, 430, 500, '255,210,140', 0.8); C(ctx, 520, 430, 60, '#fff0c0');
      for (let i = 0; i < 14; i++) { const w = R(150, 400), x = R(-100, DW), y = R(80, 360); E(ctx, x, y, w, R(8, 20), `rgba(${pick(['255,170,150', '220,120,160', '255,200,160'])},${R(0.4, 0.8)})`); }
      birds(ctx, 9, 820, 160, 1150, 280, 'rgba(60,30,60,0.75)');
      const far = hills(ctx, 470, 40, '#7a5a8a', 0.5, 520);
      const mid = hills(ctx, 500, 30, '#5f6a4a', 0.5, 540);
      // farmhouse & cypress
      ctx.fillStyle = '#e8c8a0'; ctx.fillRect(980, 455, 120, 55); poly(ctx, [[970, 457], [1040, 425], [1110, 457]], '#b85a3a');
      ctx.fillStyle = '#ffd27a'; ctx.fillRect(1000, 470, 14, 14); ctx.fillRect(1050, 470, 14, 14); ctx.fillStyle = '#6a4a3a'; ctx.fillRect(1025, 480, 16, 30);
      for (const x of [940, 1130, 1155, 1180, 300]) { ctx.fillStyle = '#2f3a24'; ctx.beginPath(); ctx.ellipse(x, 470, 10, 60, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,180,120,0.2)'; ctx.beginPath(); ctx.ellipse(x - 3, 465, 4, 50, 0, 0, TAU); ctx.fill(); }
      tree(ctx, 220, 520, 110, ['#3a4a2a', '#56653a', '#7a8a4a']);
      // lavender rows converging to vanishing point
      const vx = 700, vy = 500;
      ctx.fillStyle = lg(ctx, 0, 510, 0, DH, [[0, '#6a6a4a'], [1, '#4a5a2a']]); ctx.fillRect(0, 510, DW, DH);
      const rows = 26;
      for (let r = 0; r < rows; r++) {
        const bx = -2200 + r * (6400 / rows);
        const steps = 520;
        for (let k = 0; k < steps; k++) {
          const t = Math.pow(k / steps, 1.8);
          const y = vy + 12 + (DH + 60 - vy) * t, x = vx + (bx - vx) * t;
          if (x < -60 || x > DW + 60) continue;
          const sz = 2 + 36 * t;
          ctx.fillStyle = pick(['#7b5bc4', '#8e6bd6', '#a07ae0', '#6a4ab0', '#b494f0', '#5a3e9a']);
          E(ctx, x + R(-1, 1) * sz * 0.9, y - R(0, 1) * sz * 0.5, sz * 0.32, sz * 0.6, ctx.fillStyle, R(-0.3, 0.3));
          if (t > 0.35 && RNG() < 0.5) { ctx.strokeStyle = '#5a7a3a'; ctx.lineWidth = sz * 0.05; ctx.beginPath(); ctx.moveTo(x + R(-1, 1) * sz * 0.6, y); ctx.lineTo(x + R(-1, 1) * sz, y - sz * 1.2); ctx.stroke(); C(ctx, x + R(-1, 1) * sz, y - sz * R(1, 1.4), sz * 0.12, pick(['#9a7ae6', '#c0a2ff'])); }
        }
      }
      ctx.fillStyle = lg(ctx, 0, 500, 0, 700, [[0, 'rgba(255,190,140,0.5)'], [1, 'rgba(255,190,140,0)']]); ctx.fillRect(0, 500, DW, 220);
      for (let i = 0; i < 14; i++) bee(ctx, R(100, 1300), R(700, 950), R(0.8, 1.4));
      for (let i = 0; i < 6; i++) butterfly(ctx, R(100, 1300), R(600, 900), R(0.7, 1.1), '#fff2a0', '#ffb347');
    }
  });

  scenes.push({
    id: 'seaside-lighthouse', title: 'Seaside Lighthouse', category: 'nature', seed: 606,
    draw(ctx, c) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 470, [[0, '#2f7fd0'], [1, '#bfe4f7']]); ctx.fillRect(0, 0, DW, 480);
      glow(ctx, 260, 140, 260, '255,250,220', 0.8); C(ctx, 260, 140, 40, '#fffbe8');
      for (let i = 0; i < 14; i++) cloud(ctx, R(-50, DW + 50), R(60, 320), R(90, 260), '#ffffff', '#cddff0');
      birds(ctx, 16, 500, 120, 1300, 330, '#ffffff');
      birds(ctx, 6, 500, 160, 1300, 330, '#2a3a4a');
      // sea
      ctx.fillStyle = lg(ctx, 0, 460, 0, DH, [[0, '#2a7ab8'], [0.5, '#1f8fb0'], [1, '#2bb5b8']]); ctx.fillRect(0, 460, DW, 560);
      for (let i = 0; i < 2600; i++) { const y = R(462, DH), k = (y - 460) / 540; ctx.strokeStyle = RNG() < 0.55 ? `rgba(255,255,255,${R(0.15, 0.5)})` : `rgba(10,50,90,${R(0.1, 0.3)})`; ctx.lineWidth = 0.6 + k * 2.2; const x = R(0, DW), w = R(6, 30) * (0.3 + k * 1.6); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 3 * k - 1, x + w, y); ctx.stroke(); }
      for (let i = 0; i < 4; i++) { const x = R(400, 1200), y = R(480, 560); poly(ctx, [[x, y], [x + 4, y - 50], [x + 34, y - 6]], '#ffffff'); poly(ctx, [[x - 2, y - 4], [x + 2, y - 44], [x - 24, y - 6]], '#f1f1f1'); poly(ctx, [[x - 26, y], [x + 40, y], [x + 30, y + 10], [x - 18, y + 10]], pick(['#c0392b', '#2c3e50', '#d35400'])); }
      // cliffs right
      ctx.fillStyle = '#8a7a64';
      ctx.beginPath(); ctx.moveTo(DW + 10, 300); ctx.lineTo(1150, 320); ctx.lineTo(1080, 400); ctx.lineTo(1020, 470); ctx.lineTo(960, 600); ctx.lineTo(900, 760); ctx.lineTo(860, DH + 10); ctx.lineTo(DW + 10, DH + 10); ctx.fill();
      for (let i = 0; i < 500; i++) { const x = R(870, DW), y = R(330, DH); ctx.fillStyle = `rgba(${pick(['60,50,40', '200,180,150', '110,95,80'])},${R(0.2, 0.5)})`; poly(ctx, [[x, y], [x + R(10, 40), y + R(-8, 8)], [x + R(5, 30), y + R(15, 40)]], ctx.fillStyle); }
      ctx.fillStyle = '#5f9a3e'; ctx.beginPath(); ctx.moveTo(DW + 10, 290); ctx.lineTo(1150, 312); ctx.quadraticCurveTo(1200, 330, 1260, 326); ctx.lineTo(DW + 10, 330); ctx.fill();
      grass(ctx, 1150, DW, 300, 330, 400, ['#5f9a3e', '#7ab84a', '#4a7a30'], 6, 16);
      // lighthouse
      const lx = 1270, ly = 312;
      ctx.save(); ctx.beginPath(); ctx.moveTo(lx - 34, ly); ctx.lineTo(lx - 22, ly - 210); ctx.lineTo(lx + 22, ly - 210); ctx.lineTo(lx + 34, ly); ctx.closePath(); ctx.clip();
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#d63a32' : '#fafafa'; ctx.fillRect(lx - 40, ly - 210 + i * 35, 80, 35); }
      ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(lx + 6, ly - 220, 40, 230);
      ctx.restore();
      ctx.fillStyle = '#333'; ctx.fillRect(lx - 30, ly - 216, 60, 8);
      ctx.fillStyle = '#ffe9a0'; ctx.fillRect(lx - 18, ly - 250, 36, 34); glow(ctx, lx, ly - 233, 90, '255,240,170', 0.6);
      poly(ctx, [[lx - 26, ly - 250], [lx, ly - 280], [lx + 26, ly - 250]], '#d63a32');
      // beach left
      ctx.fillStyle = lg(ctx, 0, 820, 0, DH, [[0, '#f2deae'], [1, '#d8b47a']]);
      ctx.beginPath(); ctx.moveTo(-10, 760); ctx.bezierCurveTo(300, 800, 600, 900, 880, DH + 10); ctx.lineTo(-10, DH + 10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-10, 765); ctx.bezierCurveTo(300, 806, 600, 905, 880, DH + 10); ctx.stroke();
      for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(${pick(['160,120,70', '255,245,220', '190,150,100'])},${R(0.3, 0.7)})`; ctx.fillRect(R(0, 800), R(780, DH), 1.4, 1.4); }
      for (let i = 0; i < 40; i++) { const x = R(20, 700), y = R(830, 990); if (y < 760 + x * 0.25) continue; E(ctx, x, y, R(5, 12), R(4, 8), pick(['#fff6ee', '#f6c9b8', '#e8d0a8', '#ffffff']), R(0, 3)); }
      for (let i = 0; i < 6; i++) { const x = R(60, 600), y = R(880, 980); sparkleStar(ctx, x, y, R(10, 16), '#f08a5a'); }
      // dune grass
      grass(ctx, 0, 380, 790, 900, 600, ['#9ab868', '#b8c878', '#7a9a50'], 20, 50);
    }
  });

  /* ---- Kids & stories ---- */

  scenes.push({
    id: 'whisperwood-picnic', title: 'Picnic in Whisperwood', category: 'kids', seed: 707,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 500, [[0, '#7cc7f2'], [1, '#e2f5ff']]); ctx.fillRect(0, 0, DW, 520);
      for (let i = 0; i < 12; i++) cloud(ctx, R(-50, DW + 50), R(40, 250), R(90, 220), '#ffffff', '#d6e8f6');
      hills(ctx, 420, 80, '#9fd47a', 0.5);
      for (let i = 0; i < 40; i++) { const x = R(0, DW); tree(ctx, x, R(430, 470), R(70, 110), pick([['#4f9a46', '#6dbb58', '#93d672'], ['#3f8a40', '#5cab50', '#86c86a']])); }
      const g = hills(ctx, 520, 40, '#7cc35a', 0.5);
      ctx.fillStyle = lg(ctx, 0, 480, 0, DH, [[0, '#86cc60'], [1, '#4f9a3a']]); ctx.beginPath(); ctx.moveTo(0, DH); g.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW, DH); ctx.fill();
      // big tree for owl
      tree(ctx, 1180, 760, 620, ['#3f8a40', '#5cab50', '#86c86a', '#ff6b7a'], '#6b4a30');
      ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.moveTo(1180, 420); ctx.quadraticCurveTo(1060, 420, 980, 380); ctx.lineTo(985, 370); ctx.quadraticCurveTo(1080, 400, 1180, 400); ctx.fill();
      owl(ctx, 1030, 384, 0.9);
      // stream
      ctx.fillStyle = '#7fd0f0'; ctx.beginPath(); ctx.moveTo(0, 560); ctx.bezierCurveTo(200, 560, 220, 620, 120, 680); ctx.bezierCurveTo(40, 730, 60, 800, -10, 820); ctx.lineTo(-10, 560); ctx.fill();
      for (let i = 0; i < 80; i++) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(R(0, 160), R(570, 800), R(6, 16), 1.5); }
      // blanket
      ctx.save(); ctx.translate(640, 800); ctx.transform(1, 0, -0.5, 0.55, 0, 0);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { ctx.fillStyle = (i + j) % 2 ? '#e5484d' : '#fff4f0'; ctx.fillRect(-240 + i * 60, -240 + j * 60, 60, 60); }
      ctx.fillStyle = 'rgba(229,72,77,0.35)'; for (let i = 0; i < 8; i++) { ctx.fillRect(-240 + i * 60, -240, 30, 480); ctx.fillRect(-240, -240 + i * 60, 480, 30); }
      ctx.restore();
      // basket, food
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#5a3a14';
      ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.moveTo(560, 740); ctx.lineTo(680, 740); ctx.lineTo(665, 800); ctx.lineTo(575, 800); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#8a5a24'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(565 + i * 3, 750 + i * 9); ctx.lineTo(675 - i * 3, 750 + i * 9); ctx.stroke(); }
      ctx.strokeStyle = '#5a3a14'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(620, 740, 50, Math.PI, TAU); ctx.stroke();
      ctx.lineWidth = 2.4; C(ctx, 590, 735, 12, '#e5322d', true); C(ctx, 612, 730, 11, '#7ac142', true);
      // cake
      ctx.fillStyle = '#ffd6e6'; ctx.fillRect(700, 790, 70, 40); ctx.strokeRect(700, 790, 70, 40); E(ctx, 735, 790, 35, 10, '#fff4f8', 0, true);
      for (let i = 0; i < 6; i++) C(ctx, 708 + i * 11, 792, 4, '#e5322d');
      ctx.fillStyle = '#7ac1ff'; ctx.fillRect(733, 760, 5, 22); glow(ctx, 735, 754, 14, '255,200,80', 0.8); E(ctx, 735, 754, 3, 6, '#ffb030');
      for (const [x, y] of [[480, 860], [520, 870], [820, 850]]) { E(ctx, x, y, 22, 8, '#ffffff', 0, true); C(ctx, x, y - 6, 10, pick(['#ffcf4d', '#f4a1c0', '#9be07a']), true); }
      // characters
      fox(ctx, 420, 830, 1.5);
      rabbit(ctx, 880, 860, 1.35, true);
      hedgehog(ctx, 300, 950, 1.1);
      rabbit(ctx, 960, 880, 0.8, true, '#c9a98a');
      // flowers & bugs
      grass(ctx, 0, DW, 540, DH, 2400, ['#5aa83a', '#7cc35a', '#9be07a', '#3f8a30'], 8, 22);
      for (let i = 0; i < 520; i++) { const x = R(0, DW), y = R(540, DH); if (x > 300 && x < 1000 && y > 640 && y < 940) continue; flower(ctx, x, y, R(3, 9) * (0.5 + (y - 540) / 460), pick(['#ffd34d', '#ffffff', '#ff8fb1', '#b58cff', '#ff6b4a', '#7fc8ff']), '#f5a623'); }
      for (let i = 0; i < 10; i++) butterfly(ctx, R(100, 1300), R(350, 900), R(0.9, 1.5), pick(['#ffb347', '#7fd3ff', '#ff8fd1', '#fff27a']), pick(['#ff7a3c', '#4aa3e0', '#d65aa8']));
      for (let i = 0; i < 6; i++) bee(ctx, R(100, 1300), R(500, 950), 1.3);
    }
  });

  scenes.push({
    id: 'dragon-castle', title: "The Friendly Dragon's Castle", category: 'kids', seed: 808,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 600, [[0, '#ff9ec8'], [0.5, '#ffd1a8'], [1, '#fff3c8']]); ctx.fillRect(0, 0, DW, 620);
      // rainbow
      const rb = ['#ff5a5a', '#ff9f43', '#ffd93d', '#6bcB77', '#4d96ff', '#9b5de5'];
      ctx.lineWidth = 22; rb.forEach((col, i) => { ctx.strokeStyle = col; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(420, 620, 470 - i * 22, Math.PI, TAU); ctx.stroke(); });
      ctx.globalAlpha = 1;
      for (let i = 0; i < 14; i++) cloud(ctx, R(-50, DW + 50), R(40, 330), R(90, 240), '#ffffff', '#f6d6e6');
      // balloons
      for (let i = 0; i < 5; i++) {
        const x = R(150, 1300), y = R(80, 330), r = R(28, 46), col = pick(['#ff5a5a', '#ffd93d', '#4d96ff', '#9b5de5', '#6bcb77']);
        E(ctx, x, y, r, r * 1.15, col); for (let k = 0; k < 4; k++) E(ctx, x, y, r * (1 - k * 0.3), r * 1.15, k % 2 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.08)');
        ctx.strokeStyle = '#6a4a3a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + r); ctx.lineTo(x - r * 0.3, y + r * 1.7); ctx.moveTo(x + r * 0.6, y + r); ctx.lineTo(x + r * 0.3, y + r * 1.7); ctx.stroke();
        ctx.fillStyle = '#a5683a'; ctx.fillRect(x - r * 0.32, y + r * 1.7, r * 0.64, r * 0.4);
      }
      const hb = hills(ctx, 560, 90, '#8fd17a', 0.5);
      // castle
      const cx = 950, cy = 560;
      const stone = '#e8e0f4', dark = '#c4b8dc';
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#5a4a7a';
      ctx.fillStyle = stone; ctx.fillRect(cx - 160, cy - 150, 320, 150); ctx.strokeRect(cx - 160, cy - 150, 320, 150);
      for (let i = 0; i < 9; i++) { ctx.fillStyle = stone; ctx.fillRect(cx - 160 + i * 36, cy - 168, 22, 18); ctx.strokeRect(cx - 160 + i * 36, cy - 168, 22, 18); }
      for (const [tx, w, h, roof] of [[-200, 70, 260, '#ff6fa8'], [200, 70, 260, '#ff6fa8'], [-60, 60, 330, '#9b5de5'], [60, 60, 300, '#4d96ff']]) {
        ctx.fillStyle = stone; ctx.fillRect(cx + tx - w / 2, cy - h, w, h); ctx.strokeRect(cx + tx - w / 2, cy - h, w, h);
        ctx.fillStyle = dark; ctx.fillRect(cx + tx + w * 0.15, cy - h, w * 0.35, h);
        poly(ctx, [[cx + tx - w / 2 - 10, cy - h], [cx + tx, cy - h - w * 1.3], [cx + tx + w / 2 + 10, cy - h]], roof, true);
        ctx.beginPath(); ctx.moveTo(cx + tx, cy - h - w * 1.3); ctx.lineTo(cx + tx, cy - h - w * 1.3 - 40); ctx.stroke();
        poly(ctx, [[cx + tx, cy - h - w * 1.3 - 40], [cx + tx + 30, cy - h - w * 1.3 - 32], [cx + tx, cy - h - w * 1.3 - 24]], pick(['#ffd93d', '#ff5a5a', '#6bcb77']), true);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.ellipse(cx + tx, cy - h + 40 + k * 60, 9, 14, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
      }
      ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.moveTo(cx - 40, cy); ctx.lineTo(cx - 40, cy - 70); ctx.arc(cx, cy - 70, 40, Math.PI, TAU); ctx.lineTo(cx + 40, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,74,122,0.35)'; ctx.lineWidth = 1;
      for (let y = cy - 140; y < cy; y += 16) for (let x = cx - 160 + ((y / 16) % 2) * 14; x < cx + 160; x += 28) ctx.strokeRect(x, y, 28, 16);
      const hf = hills(ctx, 640, 60, '#6fc25a', 0.5);
      ctx.fillStyle = lg(ctx, 0, 600, 0, DH, [[0, '#7cd060'], [1, '#3f9a3a']]); ctx.beginPath(); ctx.moveTo(0, DH); hf.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW, DH); ctx.fill();
      // path to castle
      ctx.fillStyle = '#f2d7a0'; ctx.beginPath(); ctx.moveTo(930, 600); ctx.bezierCurveTo(900, 720, 1100, 800, 1000, DH + 5); ctx.lineTo(1250, DH + 5); ctx.bezierCurveTo(1250, 800, 1000, 720, 970, 600); ctx.fill();
      for (let i = 0; i < 120; i++) E(ctx, R(950, 1200), R(640, DH), R(4, 10), R(3, 6), pick(['#e0c088', '#cfae76', '#fae8c0']));
      dragon(ctx, 420, 920, 2.1);
      // little knight kid
      ctx.save(); ctx.translate(760, 930); ctx.scale(1.3, 1.3); ctx.lineWidth = 2.4; ctx.strokeStyle = '#3a2a4a';
      ctx.fillStyle = '#4d96ff'; ctx.fillRect(-12, -14, 9, 14); ctx.fillRect(3, -14, 9, 14);
      ctx.fillStyle = '#c0c8d8'; ctx.beginPath(); ctx.moveTo(-20, -14); ctx.lineTo(20, -14); ctx.lineTo(16, -58); ctx.lineTo(-16, -58); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.moveTo(-6, -54); ctx.lineTo(6, -54); ctx.lineTo(0, -22); ctx.fill();
      C(ctx, 0, -78, 22, '#ffd8b8', true); ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.arc(0, -82, 22, Math.PI, TAU); ctx.fill();
      eye(ctx, -8, -78, 4.5); eye(ctx, 8, -78, 4.5); blush(ctx, -14, -70, 4); blush(ctx, 14, -70, 4); smile(ctx, 0, -66, 4);
      ctx.fillStyle = '#c98a3a'; ctx.fillRect(22, -70, 4, 50); ctx.strokeRect(22, -70, 4, 50); poly(ctx, [[18, -46], [30, -46], [24, -52]], '#888');
      E(ctx, -26, -36, 14, 18, '#ffd93d', 0, true); sparkleStar(ctx, -26, -36, 8, '#ff5a5a');
      ctx.restore();
      grass(ctx, 0, DW, 640, DH, 2200, ['#5aa83a', '#7cd060', '#9be07a', '#3f8a30'], 8, 22);
      for (let i = 0; i < 420; i++) flower(ctx, R(0, DW), R(650, DH), R(3, 8), pick(['#ff5a5a', '#ffd93d', '#ffffff', '#ff9ec8', '#9b5de5']), '#ffb030');
      for (let i = 0; i < 24; i++) sparkleStar(ctx, R(0, DW), R(20, 520), R(5, 12), '#fff6b0');
    }
  });

  scenes.push({
    id: 'space-explorers', title: 'Space Explorers', category: 'kids', seed: 909,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, DW, DH, [[0, '#0b0730'], [0.5, '#1d1460'], [1, '#2a0d4a']]); ctx.fillRect(0, 0, DW, DH);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) glow(ctx, 300 + R(-250, 700), 300 + R(-200, 200), R(80, 220), pick(['255,80,180', '80,120,255', '120,255,230', '200,90,255']), 0.12);
      ctx.restore();
      stars(ctx, 1800, 0, 0, DW, DH, 2.6);
      for (let i = 0; i < 18; i++) sparkleStar(ctx, R(0, DW), R(0, 700), R(4, 10), '#fff6b0');
      // ringed planet
      const px = 1080, py = 230;
      ctx.lineWidth = 2;
      C(ctx, px, py, 120, '#ffb36b');
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, 120, 0, TAU); ctx.clip();
      for (let i = 0; i < 9; i++) { ctx.fillStyle = pick(['#ff9a5a', '#ffd08a', '#e87a4a', '#ffc27a']); ctx.fillRect(px - 130, py - 120 + i * 28 + R(-6, 6), 260, R(10, 22)); }
      C(ctx, px + 50, py + 40, 120, 'rgba(60,20,80,0.35)');
      C(ctx, px - 40, py - 30, 18, 'rgba(255,255,255,0.15)');
      ctx.restore();
      ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(255,230,190,0.9)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.ellipse(0, 0, 200, 46, 0, 0.05 * Math.PI, 0.95 * Math.PI); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,150,255,0.8)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 0, 225, 56, 0, 0.05 * Math.PI, 0.95 * Math.PI); ctx.stroke();
      ctx.restore();
      // small planets
      for (const [x, y, r, a, b] of [[220, 160, 60, '#6bd4ff', '#2a8ad0'], [620, 120, 30, '#9bff8a', '#3aa04a'], [1300, 560, 44, '#ff8ac8', '#c0408a'], [500, 480, 20, '#ffe066', '#d0a020']]) {
        ctx.fillStyle = rg(ctx, x - r * 0.4, y - r * 0.4, r * 0.1, r * 1.2, [[0, a], [1, b]]); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        for (let k = 0; k < 5; k++) C(ctx, x + R(-0.6, 0.6) * r, y + R(-0.6, 0.6) * r, r * R(0.08, 0.2), 'rgba(0,0,0,0.12)');
      }
      // comet
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) C(ctx, 760 - i * 9, 60 + i * 4, 8 - i * 0.18, `rgba(150,220,255,${0.4 - i * 0.009})`);
      ctx.restore(); C(ctx, 760, 60, 7, '#ffffff');
      // rocket
      ctx.save(); ctx.translate(380, 460); ctx.rotate(0.6); ctx.lineWidth = 3; ctx.strokeStyle = '#2a2a4a';
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 30; i++) C(ctx, R(-12, 12), 110 + i * 7, 18 - i * 0.4, `rgba(255,${150 + i * 3},60,${0.35 - i * 0.01})`); ctx.restore();
      poly(ctx, [[-40, 70], [-70, 120], [-30, 105]], '#ff5a5a', true); poly(ctx, [[40, 70], [70, 120], [30, 105]], '#ff5a5a', true);
      ctx.beginPath(); ctx.moveTo(0, -130); ctx.bezierCurveTo(60, -80, 50, 40, 36, 105); ctx.lineTo(-36, 105); ctx.bezierCurveTo(-50, 40, -60, -80, 0, -130); ctx.fillStyle = '#f2f4fa'; ctx.fill(); ctx.stroke();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(-60, -140, 120, 50); ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(10, -140, 60, 260); ctx.restore();
      C(ctx, 0, -20, 24, '#6bd4ff', true); C(ctx, -8, -28, 8, 'rgba(255,255,255,0.7)');
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(-14, 60, 28, 10);
      ctx.restore();
      // moon surface
      ctx.fillStyle = lg(ctx, 0, 760, 0, DH, [[0, '#b8b2d6'], [1, '#7a72a6']]);
      ctx.beginPath(); ctx.moveTo(-10, 800); ctx.bezierCurveTo(300, 740, 700, 800, 1000, 760); ctx.bezierCurveTo(1200, 740, 1300, 780, DW + 10, 770); ctx.lineTo(DW + 10, DH + 10); ctx.lineTo(-10, DH + 10); ctx.fill();
      for (let i = 0; i < 40; i++) { const x = R(0, DW), y = R(800, DH), r = R(10, 50); E(ctx, x, y, r, r * 0.35, '#8e86b8'); E(ctx, x, y - r * 0.06, r * 0.85, r * 0.26, '#6f679a'); E(ctx, x + r * 0.15, y + r * 0.1, r * 0.6, r * 0.12, 'rgba(255,255,255,0.15)'); }
      for (let i = 0; i < 1200; i++) { ctx.fillStyle = `rgba(${RNG() < 0.5 ? '255,255,255' : '50,40,90'},${R(0.15, 0.5)})`; ctx.fillRect(R(0, DW), R(780, DH), 1.5, 1.5); }
      // alien plants
      for (let i = 0; i < 8; i++) { const x = R(40, 1360), y = R(820, 960), h = R(40, 90), col = pick(['#5affc0', '#ff7ae0', '#ffe066']); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 20, y - h / 2, x, y - h); ctx.stroke(); glow(ctx, x, y - h, 26, '255,255,255', 0.25); C(ctx, x, y - h, 10, col); }
      // flag
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(1150, 800); ctx.lineTo(1150, 680); ctx.stroke();
      poly(ctx, [[1150, 680], [1230, 692], [1150, 716]], '#ffd93d'); sparkleStar(ctx, 1176, 696, 8, '#ff5a5a');
      catAstronaut(ctx, 820, 600, 1.5, -0.25);
      // tiny UFO
      ctx.save(); ctx.translate(250, 640); ctx.lineWidth = 2; ctx.strokeStyle = '#2a2a4a';
      E(ctx, 0, 0, 70, 18, '#9fa6c8', 0, true); C(ctx, 0, -14, 30, 'rgba(160,240,255,0.6)', true);
      C(ctx, 0, -12, 14, '#7aff8a', true); eye(ctx, -5, -16, 4); eye(ctx, 5, -16, 4);
      for (let k = -2; k <= 2; k++) C(ctx, k * 25, 4, 4, pick(['#ffd93d', '#ff5a5a', '#6bd4ff']));
      ctx.fillStyle = lg(ctx, 0, 18, 0, 140, [[0, 'rgba(180,255,200,0.35)'], [1, 'rgba(180,255,200,0)']]); poly(ctx, [[-30, 18], [30, 18], [60, 140], [-60, 140]], ctx.fillStyle);
      ctx.restore();
    }
  });

  scenes.push({
    id: 'under-the-sea', title: 'Under the Sea Party', category: 'kids', seed: 1001,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, DH, [[0, '#5fd4f0'], [0.5, '#1f8fc8'], [1, '#0d4a8a']]); ctx.fillRect(0, 0, DW, DH);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) { const x = R(0, DW), w = R(30, 90); ctx.fillStyle = lg(ctx, 0, 0, 0, 800, [[0, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]); poly(ctx, [[x, -10], [x + w, -10], [x + w + 200, 820], [x + 120, 820]], ctx.fillStyle); }
      ctx.restore();
      for (let i = 0; i < 200; i++) { ctx.strokeStyle = `rgba(255,255,255,${R(0.1, 0.4)})`; ctx.lineWidth = 1.5; ctx.beginPath(); const x = R(0, DW), y = R(0, 40); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 15, y + 6, x + 30, y); ctx.stroke(); }
      // far reef silhouettes
      for (let i = 0; i < 30; i++) E(ctx, R(0, DW), R(700, 780), R(40, 120), R(30, 90), 'rgba(20,80,130,0.5)');
      // sand
      ctx.fillStyle = lg(ctx, 0, 780, 0, DH, [[0, '#f2d79a'], [1, '#d8b06a']]);
      ctx.beginPath(); ctx.moveTo(-10, 820); ctx.bezierCurveTo(400, 770, 900, 850, DW + 10, 790); ctx.lineTo(DW + 10, DH + 10); ctx.lineTo(-10, DH + 10); ctx.fill();
      for (let i = 0; i < 2000; i++) { ctx.fillStyle = `rgba(${pick(['180,140,80', '255,240,200'])},${R(0.3, 0.6)})`; ctx.fillRect(R(0, DW), R(790, DH), 1.5, 1.5); }
      // seaweed
      for (let i = 0; i < 30; i++) { const x = R(0, DW), y = R(800, 980), h = R(120, 380); ctx.strokeStyle = pick(['#2fae6a', '#3fc47a', '#1f8a52', '#7ad66a']); ctx.lineWidth = R(8, 16); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 1; k <= 8; k++) ctx.lineTo(x + Math.sin(k * 0.9 + i) * 18, y - h * k / 8); ctx.stroke(); }
      // corals
      for (let i = 0; i < 18; i++) {
        const x = R(0, DW), y = R(820, 990), col = pick(['#ff6f91', '#ff9671', '#ffc75f', '#c34a9a', '#f9f871']);
        ctx.strokeStyle = col; ctx.lineCap = 'round';
        const branch = (bx, by, len, ang, d) => { if (d > 4) return; const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len; ctx.lineWidth = 14 - d * 2.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke(); branch(ex, ey, len * 0.75, ang - R(0.3, 0.6), d + 1); branch(ex, ey, len * 0.75, ang + R(0.3, 0.6), d + 1); };
        branch(x, y, R(30, 50), -Math.PI / 2, 0);
      }
      for (let i = 0; i < 12; i++) { const x = R(0, DW), y = R(860, 990), r = R(20, 40); E(ctx, x, y, r, r * 0.7, pick(['#9b5de5', '#ff9671', '#00c9a7'])); for (let k = 0; k < 12; k++) C(ctx, x + R(-r, r) * 0.8, y + R(-r, r) * 0.5, 3, 'rgba(255,255,255,0.5)'); }
      // treasure chest
      ctx.save(); ctx.translate(1120, 900); ctx.lineWidth = 3; ctx.strokeStyle = '#3a2410';
      glow(ctx, 0, -60, 140, '255,220,100', 0.5);
      ctx.fillStyle = '#9a5a2a'; ctx.fillRect(-80, -60, 160, 70); ctx.strokeRect(-80, -60, 160, 70);
      ctx.save(); ctx.translate(-80, -60); ctx.rotate(-0.5); ctx.fillStyle = '#b06a32'; ctx.fillRect(0, -50, 160, 50); ctx.strokeRect(0, -50, 160, 50); ctx.restore();
      for (let i = 0; i < 30; i++) C(ctx, R(-70, 70), R(-70, -55), 8, pick(['#ffd93d', '#ffe680', '#f0b020']), true);
      sparkleStar(ctx, -40, -80, 10, '#ff5a8a'); sparkleStar(ctx, 30, -90, 8, '#5affc0');
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(-80, -30, 160, 8); ctx.fillRect(-10, -45, 20, 25);
      ctx.restore();
      // characters
      octopus(ctx, 650, 860, 1.9);
      turtle(ctx, 1000, 420, 1.6, false);
      crab(ctx, 280, 940, 1.3);
      for (let i = 0; i < 26; i++) fish(ctx, R(40, 1360), R(80, 760), R(0.6, 1.4), pick(['#ffd93d', '#ff9671', '#4d96ff', '#ff6f91', '#00c9a7']), pick(['#ffffff', '#2a2a4a', '#ff5a5a']), RNG() < 0.5);
      // school of fish
      for (let i = 0; i < 40; i++) fish(ctx, 200 + (i % 8) * 30 + R(-6, 6), 200 + Math.floor(i / 8) * 22 + R(-5, 5), 0.42, '#9fe8ff', '#4d96ff', true);
      // bubbles
      for (let i = 0; i < 160; i++) { const x = R(0, DW), y = R(0, 900), r = R(2, 14); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); C(ctx, x - r * 0.35, y - r * 0.35, r * 0.25, 'rgba(255,255,255,0.8)'); }
      for (let i = 0; i < 16; i++) sparkleStar(ctx, R(0, DW), R(820, DH), R(10, 18), pick(['#ff9671', '#ffc75f', '#ff6f91']));
    }
  });

  scenes.push({
    id: 'sunny-farm', title: 'Sunny Farmyard', category: 'kids', seed: 1102,
    draw(ctx) {
      ctx.fillStyle = lg(ctx, 0, 0, 0, 460, [[0, '#6ec3f4'], [1, '#e6f7ff']]); ctx.fillRect(0, 0, DW, 480);
      glow(ctx, 1220, 110, 220, '255,240,150', 0.8); C(ctx, 1220, 110, 60, '#ffe066');
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (let k = 0; k < 12; k++) { const a = k * TAU / 12; ctx.beginPath(); ctx.moveTo(1220 + Math.cos(a) * 80, 110 + Math.sin(a) * 80); ctx.lineTo(1220 + Math.cos(a) * 110, 110 + Math.sin(a) * 110); ctx.stroke(); }
      for (let i = 0; i < 12; i++) cloud(ctx, R(-50, 1100), R(40, 260), R(90, 220), '#ffffff', '#d2e6f4');
      birds(ctx, 8, 200, 100, 700, 220, 'rgba(40,40,60,0.6)');
      const h1 = hills(ctx, 420, 70, '#a6d86a', 0.5);
      // distant patchwork
      ctx.save(); ctx.beginPath(); ctx.moveTo(-10, DH); h1.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW + 10, DH); ctx.clip();
      for (let i = 0; i < 20; i++) { ctx.fillStyle = pick(['#c8e07a', '#9ccc5a', '#e8d878', '#7fbf50']); ctx.save(); ctx.translate(R(-100, DW), R(360, 480)); ctx.rotate(R(-0.1, 0.1)); ctx.fillRect(0, 0, R(120, 260), R(30, 60)); ctx.restore(); }
      ctx.restore();
      for (let i = 0; i < 30; i++) { const x = R(0, DW); tree(ctx, x, yOn(h1, x) + R(20, 50), R(50, 80), [['#4f9a46', '#6dbb58', '#93d672']][0]); }
      const g = hills(ctx, 520, 30, '#86cc5a', 0.5);
      ctx.fillStyle = lg(ctx, 0, 490, 0, DH, [[0, '#8fd060'], [1, '#56a03a']]); ctx.beginPath(); ctx.moveTo(0, DH); g.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(DW, DH); ctx.fill();
      // barn
      const bx = 180, by = 640;
      ctx.lineWidth = 3; ctx.strokeStyle = '#5a1a14';
      ctx.fillStyle = '#d6402f'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 200); ctx.lineTo(bx + 60, by - 290); ctx.lineTo(bx + 260, by - 290); ctx.lineTo(bx + 320, by - 200); ctx.lineTo(bx + 320, by); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,26,20,0.4)'; ctx.lineWidth = 2; for (let x = bx + 16; x < bx + 320; x += 16) { ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x, by - 200 - Math.min(x - bx, bx + 320 - x, 60) * 1.5); ctx.stroke(); }
      ctx.strokeStyle = '#5a1a14'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx - 14, by - 196); ctx.lineTo(bx + 56, by - 300); ctx.lineTo(bx + 264, by - 300); ctx.lineTo(bx + 334, by - 196); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(bx + 100, by - 120, 120, 120);
      ctx.fillStyle = '#b8352a'; ctx.fillRect(bx + 108, by - 112, 104, 112);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx + 108, by - 112); ctx.lineTo(bx + 212, by); ctx.moveTo(bx + 212, by - 112); ctx.lineTo(bx + 108, by); ctx.stroke();
      ctx.fillStyle = '#fff3c0'; ctx.fillRect(bx + 130, by - 230, 60, 50); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.strokeRect(bx + 130, by - 230, 60, 50);
      for (let i = 0; i < 12; i++) E(ctx, bx + 160 + R(-25, 25), by - 200 + R(-8, 14), 10, 4, '#e8c86a', R(0, 3));
      // silo
      ctx.lineWidth = 3; ctx.strokeStyle = '#4a4a5a';
      ctx.fillStyle = '#c8ccd8'; ctx.fillRect(bx + 340, by - 260, 80, 260); ctx.strokeRect(bx + 340, by - 260, 80, 260);
      ctx.beginPath(); ctx.arc(bx + 380, by - 260, 40, Math.PI, TAU); ctx.fillStyle = '#9aa0b4'; ctx.fill(); ctx.stroke();
      for (let y = by - 240; y < by; y += 22) { ctx.beginPath(); ctx.moveTo(bx + 340, y); ctx.lineTo(bx + 420, y); ctx.stroke(); }
      // fence
      ctx.strokeStyle = '#8a5a2a'; ctx.fillStyle = '#c98a4a'; ctx.lineWidth = 2;
      for (let x = 560; x < DW; x += 46) { ctx.fillRect(x, 560, 12, 70); ctx.strokeRect(x, 560, 12, 70); }
      ctx.fillRect(560, 574, DW - 560, 10); ctx.fillRect(560, 604, DW - 560, 10);
      // sunflowers
      for (let i = 0; i < 16; i++) {
        const x = 600 + i * 50 + R(-10, 10), y = 560 + R(-20, 10), h = R(90, 150);
        ctx.strokeStyle = '#3f8a30'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y + 80); ctx.lineTo(x, y + 80 - h); ctx.stroke();
        E(ctx, x - 12, y + 30, 14, 6, '#4f9a3a', -0.5); E(ctx, x + 12, y + 10, 14, 6, '#4f9a3a', 0.5);
        for (let k = 0; k < 14; k++) { const a = k * TAU / 14; E(ctx, x + Math.cos(a) * 18, y + 80 - h + Math.sin(a) * 18, 12, 5, '#ffd23f', a); }
        C(ctx, x, y + 80 - h, 13, '#6a3a14'); for (let k = 0; k < 10; k++) C(ctx, x + R(-8, 8), y + 80 - h + R(-8, 8), 1.5, '#3a1a04');
      }
      // tractor
      ctx.save(); ctx.translate(1140, 720); ctx.lineWidth = 3; ctx.strokeStyle = '#1a3a1a';
      ctx.fillStyle = '#3fa34d'; ctx.fillRect(-100, -80, 130, 50); ctx.strokeRect(-100, -80, 130, 50);
      ctx.fillRect(0, -150, 80, 120); ctx.strokeRect(0, -150, 80, 120); ctx.fillStyle = '#bfe8ff'; ctx.fillRect(12, -138, 56, 50); ctx.strokeRect(12, -138, 56, 50);
      ctx.fillStyle = '#555'; ctx.fillRect(-80, -110, 12, 32);
      for (const [wx, r] of [[-70, 30], [50, 52]]) { C(ctx, wx, -10, r, '#2a2a2a', true); C(ctx, wx, -10, r * 0.55, '#ffd23f', true); C(ctx, wx, -10, r * 0.15, '#2a2a2a'); }
      ctx.restore();
      // hay bales
      for (const [x, y] of [[620, 700], [700, 690], [660, 650]]) { E(ctx, x, y, 44, 30, '#e8c86a', 0, false); for (let k = 0; k < 18; k++) { ctx.strokeStyle = '#c8a040'; ctx.lineWidth = 1.5; ctx.beginPath(); const a = R(0, TAU); ctx.moveTo(x + Math.cos(a) * 10, y + Math.sin(a) * 8); ctx.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 26); ctx.stroke(); } }
      // animals
      cow(ctx, 900, 840, 1.6);
      pig(ctx, 480, 880, 1.6, true);
      sheep(ctx, 1210, 900, 1.5);
      for (let i = 0; i < 6; i++) chicken(ctx, R(150, 1300), R(900, 990), R(0.9, 1.3), RNG() < 0.5, pick(['#ffffff', '#c97a3a', '#f4e0c0']));
      for (let i = 0; i < 5; i++) { const x = R(300, 1100), y = R(930, 990); C(ctx, x, y, 7, '#ffe066'); C(ctx, x - 6, y - 7, 5, '#ffe066'); C(ctx, x - 8, y - 8, 1.2, '#111'); }
      grass(ctx, 0, DW, 620, DH, 2400, ['#5aa83a', '#7cc35a', '#9be07a', '#3f8a30'], 8, 22);
      for (let i = 0; i < 360; i++) flower(ctx, R(0, DW), R(640, DH), R(3, 7), pick(['#ffffff', '#ffd34d', '#ff8fb1', '#b58cff']), '#f5a623');
      for (let i = 0; i < 6; i++) butterfly(ctx, R(100, 1300), R(500, 900), R(0.9, 1.3), pick(['#ffb347', '#7fd3ff', '#ff8fd1']), pick(['#ff7a3c', '#4aa3e0']));
    }
  });

  /* ---------------- rendering ---------------- */

  function reflect(ctx, c, yAxis, h, alpha) {
    const k = c.width / DW;
    const tmp = document.createElement('canvas');
    tmp.width = c.width; tmp.height = Math.ceil(h * k);
    tmp.getContext('2d').drawImage(c, 0, (yAxis - h) * k, c.width, h * k, 0, 0, c.width, h * k);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(0, 2 * yAxis); ctx.scale(1, -1);
    ctx.drawImage(tmp, 0, yAxis - h, DW, h);
    ctx.restore();
    tmp.width = tmp.height = 0;
  }

  function finish(ctx, W, H, seed) {
    // vignette
    ctx.fillStyle = (() => { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.22)'); return g; })();
    ctx.fillRect(0, 0, W, H);
    // painterly grain, processed in strips to keep memory low
    let s = seed * 9301 + 49297;
    const strip = 256;
    for (let y = 0; y < H; y += strip) {
      const h = Math.min(strip, H - y);
      const id = ctx.getImageData(0, y, W, h), d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        const n = ((s >> 8) & 31) - 15.5;
        d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
      ctx.putImageData(id, 0, y);
    }
  }

  function render(id, W, H, opts) {
    opts = opts || {};
    const sc = scenes.find(s => s.id === id);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: false });
    RNG = rand(sc.seed);
    ctx.save();
    ctx.scale(W / DW, H / DH);
    sc.draw(ctx, c);
    ctx.restore();
    if (opts.grain) finish(ctx, W, H, sc.seed);
    RNG = Math.random;
    return c;
  }

  window.ART = {
    scenes: scenes.map(s => ({ id: s.id, title: s.title, category: s.category })),
    render, aspect: DW / DH, fullSize: [4200, 3000]
  };
})();
