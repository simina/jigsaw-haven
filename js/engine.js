/* Jigsaw engine: piece generation, rendering, drag / snap, zoom / pan.
   World coordinates = source-image pixels. The finished picture occupies (0,0)-(W,H). */
(function () {
  'use strict';

  const PAD_F = 0.38; // tab overhang as a fraction of the smallest piece side

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Pick cols x rows close to `target` pieces with roughly square pieces. */
  function chooseGrid(target, W, H) {
    let best = null;
    for (let cols = 2; cols <= 250; cols++) {
      const pw = W / cols;
      const rows = Math.max(2, Math.round(H / pw));
      const ph = H / rows;
      const n = cols * rows;
      const score = Math.abs(n - target) / target + Math.abs(Math.log(pw / ph)) * 0.6;
      if (!best || score < best.score) best = { cols, rows, score };
    }
    return { cols: best.cols, rows: best.rows };
  }

  function makeEdge(rng) {
    const j = 0.03;
    const u = () => (rng() * 2 - 1) * j;
    return { s: rng() < 0.5 ? 1 : -1, t: 0.085 + rng() * 0.02, a: u(), b: u(), c: u(), d: u(), e: u() };
  }

  // Classic knob shape as 3 cubic beziers; u = along edge (0..1), v = perpendicular (x min side)
  function edgeNorm(E) {
    const { t, a, b, c, d, e } = E;
    return [
      [0, 0], [0.2, a], [0.5 + b + d, -t + c], [0.5 - t + b, t + c],
      [0.5 - 2 * t + b - d, 3 * t + c], [0.5 + 2 * t + b - d, 3 * t + c], [0.5 + t + b, t + c],
      [0.5 + b + d, -t + c], [0.8, e], [1, 0]
    ];
  }

  class JigsawGame {
    /**
     * opts: { image (canvas|ImageBitmap), cols, rows, seed, saved, onProgress(placed,total),
     *         onComplete(), onChange(), sound(kind) }
     */
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.opts = opts;
      this.img = opts.image;
      this.W = this.img.width;
      this.H = this.img.height;
      this.cols = opts.cols;
      this.rows = opts.rows;
      this.seed = opts.seed >>> 0;
      this.pw = this.W / this.cols;
      this.ph = this.H / this.rows;
      this.sz = Math.min(this.pw, this.ph);
      this.pad = this.sz * PAD_F;
      this.view = { x: 0, y: 0, z: 1 };
      this.ghost = false;
      this.edgesOnly = false;
      this.placedAlpha = 1;      // 0 hides pieces already placed on the board so loose ones stand out
      this.completed = false;
      this.elapsed = 0;
      this.pointers = new Map();
      this.drag = null; this.pan = null; this.pinch = null;
      this.selected = new Set(); // ids of loose groups picked with the selection box
      this.selectMode = false;   // touch-friendly: drag on empty table draws a box instead of panning
      this.marquee = null;
      this.tweens = null;
      this.fx = [];
      this.hitCtx = document.createElement('canvas').getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this._listeners = [];
    }

    /* ---------- setup ---------- */

    async init(onLoadProgress) {
      this.buildPieces();
      await this.buildSprites(onLoadProgress);
      if (this.opts.saved) this.restore(this.opts.saved);
      else this.scatter();
      this.attach();
      this.resize();
      this.fitView();
      this.placedCount = this.pieces.filter(p => p.placed).length;
      this.completed = this.placedCount === this.pieces.length;
      this.emitProgress();
      this.timer = setInterval(() => {
        if (!document.hidden && !this.completed) { this.elapsed++; this.opts.onTick && this.opts.onTick(this.elapsed); }
      }, 1000);
    }

    buildPieces() {
      const rng = mulberry32(this.seed);
      const { cols, rows } = this;
      this.hE = []; this.vE = [];
      for (let r = 0; r < rows; r++) {
        this.hE[r] = []; this.vE[r] = [];
        for (let c = 0; c < cols; c++) {
          this.hE[r][c] = r > 0 ? makeEdge(rng) : null;
          this.vE[r][c] = c > 0 ? makeEdge(rng) : null;
        }
      }
      this.pieces = [];
      this.grid = [];
      this.groups = new Map();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const id = r * cols + c;
          const p = {
            id, col: c, row: r, x: 0, y: 0, group: id, placed: false,
            edge: r === 0 || c === 0 || r === rows - 1 || c === cols - 1,
            path: this.piecePath(c, r), sprite: null
          };
          this.pieces.push(p);
          this.grid[id] = p;
          this.groups.set(id, { id, pieces: [p], hasEdge: p.edge });
        }
      }
      this.order = this.pieces.slice();
    }

    piecePath(col, row) {
      const { pw, ph, sz, cols, rows } = this;
      const P = new Path2D();
      P.moveTo(0, 0);
      const seg = pts => {
        for (let i = 1; i < 10; i += 3) P.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
      };
      if (row === 0) P.lineTo(pw, 0);
      else { const E = this.hE[row][col]; seg(edgeNorm(E).map(([u, v]) => [u * pw, v * E.s * sz])); }
      if (col === cols - 1) P.lineTo(pw, ph);
      else { const E = this.vE[row][col + 1]; seg(edgeNorm(E).map(([u, v]) => [pw + v * E.s * sz, u * ph])); }
      if (row === rows - 1) P.lineTo(0, ph);
      else { const E = this.hE[row + 1][col]; seg(edgeNorm(E).map(([u, v]) => [u * pw, ph + v * E.s * sz]).reverse()); }
      if (col === 0) P.lineTo(0, 0);
      else { const E = this.vE[row][col]; seg(edgeNorm(E).map(([u, v]) => [v * E.s * sz, u * ph]).reverse()); }
      P.closePath();
      return P;
    }

    /** Paint one piece (image + bevel) in piece-local coordinates. */
    paintPiece(ctx, p, hairline) {
      const { pw, ph, pad, W, H, sz } = this;
      ctx.save();
      ctx.clip(p.path);
      const sx0 = Math.max(0, p.col * pw - pad), sy0 = Math.max(0, p.row * ph - pad);
      const sx1 = Math.min(W, (p.col + 1) * pw + pad), sy1 = Math.min(H, (p.row + 1) * ph + pad);
      ctx.drawImage(this.img, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0 - p.col * pw, sy0 - p.row * ph, sx1 - sx0, sy1 - sy0);
      const o = sz * 0.016;
      ctx.lineWidth = sz * 0.04;
      ctx.translate(-o, -o);
      ctx.strokeStyle = 'rgba(0,0,0,0.30)';
      ctx.stroke(p.path);
      ctx.translate(2 * o, 2 * o);
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.stroke(p.path);
      ctx.restore();
      ctx.lineWidth = hairline;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke(p.path);
    }

    async buildSprites(onProg) {
      const n = this.pieces.length;
      const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      const budget = (coarse ? 110 : 260) * 1e6;
      const targetPx = coarse ? 90 : 130;
      const cellW = this.pw + 2 * this.pad, cellH = this.ph + 2 * this.pad;
      let s = Math.min(1, targetPx / this.sz);
      if (n * cellW * cellH * 4 * s * s > budget) s = Math.sqrt(budget / (n * cellW * cellH * 4));
      this.spriteScale = s;
      const sw = Math.ceil(cellW * s), sh = Math.ceil(cellH * s);
      for (let i = 0; i < n; i++) {
        const p = this.pieces[i];
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        const g = c.getContext('2d');
        g.scale(s, s);
        g.translate(this.pad, this.pad);
        this.paintPiece(g, p, 1 / s);
        p.sprite = c;
        if (i % 40 === 39) {
          onProg && onProg((i + 1) / n);
          await new Promise(r => setTimeout(r, 0));
        }
      }
      onProg && onProg(1);
    }

    /* ---------- layout ---------- */

    makeSlots(n) {
      const { W, H, pw, ph } = this;
      const sx = pw * 1.25, sy = ph * 1.25, gap = this.sz * 0.7;
      let m = Math.max(sx, sy) * 2;
      let slots = [];
      for (let iter = 0; iter < 200; iter++) {
        slots = [];
        for (let y = -m; y <= H + m - ph; y += sy) {
          for (let x = -m * 1.15; x <= W + m * 1.15 - pw; x += sx) {
            if (x + pw > -gap && x < W + gap && y + ph > -gap && y < H + gap) continue;
            slots.push([x, y]);
          }
        }
        if (slots.length >= n) break;
        m += Math.max(sx, sy);
      }
      return slots;
    }

    distToBoard(x, y) {
      const dx = Math.max(-x, 0, x - this.W), dy = Math.max(-y, 0, y - this.H);
      return Math.hypot(dx, dy);
    }

    shuffle(arr, rng) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    scatter() {
      const rng = mulberry32(this.seed ^ 0x9e3779b9);
      const slots = this.shuffle(this.makeSlots(this.pieces.length), rng);
      const jit = this.sz * 0.12;
      this.pieces.forEach((p, i) => {
        const [x, y] = slots[i];
        p.x = x + (rng() - 0.5) * jit; p.y = y + (rng() - 0.5) * jit;
      });
      this.shuffle(this.order, rng);
    }

    /**
     * Rearrange loose single pieces around the board; edge pieces nearest the board.
     * Once half the puzzle is placed they gather beside the remaining gaps instead.
     * Returns true when the pieces were gathered beside the gaps.
     */
    tidy(edgesFirst) {
      const loose = this.pieces.filter(p => !p.placed && this.groups.get(p.group).pieces.length === 1);
      if (!loose.length) return false;
      const nearGaps = this.placedCount * 2 >= this.pieces.length;
      const rng = mulberry32((Date.now() & 0xffffff) ^ this.seed);
      // near the gaps, offer spare slots so pieces can stack up on one side
      let slots = this.makeSlots(loose.length * (nearGaps ? 4 : 1) + this.blockedSlots());
      // drop slots overlapped by multi-piece groups
      const big = [...this.groups.values()].filter(g => g.pieces.length > 1).map(g => this.groupBounds(g));
      slots = slots.filter(([x, y]) => !big.some(b => x + this.pw > b.x0 && x < b.x1 && y + this.ph > b.y0 && y < b.y1));
      if (nearGaps) slots = this.slotsByGaps(slots, loose.length, rng);
      slots.sort((a, b) => this.distToBoard(a[0], a[1]) - this.distToBoard(b[0], b[1]));
      let list;
      if (edgesFirst) {
        const edges = this.shuffle(loose.filter(p => p.edge), rng);
        const inner = this.shuffle(loose.filter(p => !p.edge), rng);
        const innerSlots = this.shuffle(slots.slice(edges.length, edges.length + inner.length), rng);
        list = edges.map((p, i) => [p, slots[i]]).concat(inner.map((p, i) => [p, innerSlots[i]]));
      } else {
        const sl = this.shuffle(slots.slice(0, loose.length), rng);
        list = loose.map((p, i) => [p, sl[i]]);
      }
      const jit = this.sz * 0.1;
      this.animateTo(list.filter(([, s]) => s).map(([p, s]) => [p, s[0] + (rng() - 0.5) * jit, s[1] + (rng() - 0.5) * jit]));
      return nearGaps;
    }

    /**
     * Pick n slots beside the empty cells of the board: each gap cell takes the nearest free slot,
     * so bigger gaps get more slots. Uses only where the gaps are, never which piece fits where.
     */
    slotsByGaps(slots, n, rng) {
      const toEdge = p => Math.min(p.col, this.cols - 1 - p.col, p.row, this.rows - 1 - p.row);
      const gaps = this.shuffle(this.pieces.filter(p => !p.placed), rng).slice(0, n)
        .sort((a, b) => toEdge(a) - toEdge(b));
      const free = slots.slice(), picked = [];
      for (const p of gaps) {
        if (!free.length) break;
        const gx = p.col * this.pw, gy = p.row * this.ph;
        let best = 0, bestD = Infinity;
        for (let i = 0; i < free.length; i++) {
          const dx = free[i][0] - gx, dy = free[i][1] - gy, d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; best = i; }
        }
        picked.push(free[best]);
        free[best] = free[free.length - 1];
        free.pop();
      }
      return picked;
    }

    blockedSlots() {
      let n = 0;
      for (const g of this.groups.values()) if (g.pieces.length > 1) n += g.pieces.length * 2;
      return n;
    }

    groupBounds(g) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of g.pieces) {
        x0 = Math.min(x0, p.x - this.pad); y0 = Math.min(y0, p.y - this.pad);
        x1 = Math.max(x1, p.x + this.pw + this.pad); y1 = Math.max(y1, p.y + this.ph + this.pad);
      }
      return { x0, y0, x1, y1 };
    }

    animateTo(list) {
      const start = performance.now(), dur = 550;
      const items = list.map(([p, x, y]) => ({ p, fx: p.x, fy: p.y, tx: x, ty: y }));
      const step = now => {
        const k = Math.min(1, (now - start) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        for (const it of items) { it.p.x = it.fx + (it.tx - it.fx) * e; it.p.y = it.fy + (it.ty - it.fy) * e; }
        this.render();
        if (k < 1) requestAnimationFrame(step);
        else this.changed();
      };
      requestAnimationFrame(step);
    }

    /* ---------- view ---------- */

    resize() {
      const r = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width * this.dpr)), h = Math.max(1, Math.round(r.height * this.dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        const cx = this.canvas.width / 2, cy = this.canvas.height / 2;
        this.canvas.width = w; this.canvas.height = h;
        this.canvas.style.width = r.width + 'px'; this.canvas.style.height = r.height + 'px';
        this.view.x += w / 2 - cx; this.view.y += h / 2 - cy;
      }
      this.requestRender();
    }

    tableBounds() {
      let x0 = 0, y0 = 0, x1 = this.W, y1 = this.H;
      for (const p of this.pieces) {
        if (this.isHidden(p)) continue;
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x + this.pw); y1 = Math.max(y1, p.y + this.ph);
      }
      return { x0: x0 - this.pad, y0: y0 - this.pad, x1: x1 + this.pad, y1: y1 + this.pad };
    }

    fitRect(b, margin = 0.04) {
      const cw = this.canvas.width, ch = this.canvas.height;
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      const z = Math.min(cw / w, ch / h) * (1 - margin * 2);
      this.view.z = z;
      this.view.x = cw / 2 - (b.x0 + w / 2) * z;
      this.view.y = ch / 2 - (b.y0 + h / 2) * z;
      this.requestRender();
    }

    fitView() { this.fitRect(this.tableBounds()); }
    fitBoard() { this.fitRect({ x0: 0, y0: 0, x1: this.W, y1: this.H }, 0.03); }

    zoomAt(bx, by, factor) {
      const v = this.view;
      const tb = this.tableBounds();
      const minZ = Math.min(this.canvas.width / (tb.x1 - tb.x0), this.canvas.height / (tb.y1 - tb.y0)) * 0.5;
      const maxZ = (this.dpr * 700) / this.sz;
      const nz = Math.max(minZ, Math.min(maxZ, v.z * factor));
      v.x = bx - (bx - v.x) * (nz / v.z);
      v.y = by - (by - v.y) * (nz / v.z);
      v.z = nz;
      this.requestRender();
    }

    zoomBy(f) { this.zoomAt(this.canvas.width / 2, this.canvas.height / 2, f); }

    /* ---------- rendering ---------- */

    requestRender() {
      if (this.raf) return;
      this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
    }

    isHidden(p) {
      return this.edgesOnly && !p.placed && !this.groups.get(p.group).hasEdge;
    }

    render() {
      const { ctx, canvas, view, pw, ph, pad, W, H } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(view.z, 0, 0, view.z, view.x, view.y);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // board
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 18 * this.dpr;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      if (this.ghost) {
        ctx.globalAlpha = 0.28;
        ctx.drawImage(this.img, 0, 0);
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 1.5 / view.z * this.dpr;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.strokeRect(0, 0, W, H);

      const vx0 = -view.x / view.z, vy0 = -view.y / view.z;
      const vx1 = (canvas.width - view.x) / view.z, vy1 = (canvas.height - view.y) / view.z;
      const hi = view.z > this.spriteScale * 1.2;
      const hair = 1 / view.z;
      const lifted = this.drag ? new Set(this.drag.groups.map(g => g.id)) : null;
      const shadowDrag = this.drag && this.drag.count <= 80;
      const sel = this.selected.size ? this.selected : null;
      const selPieces = [];

      for (const p of this.order) {
        if (p.x + pw + pad < vx0 || p.x - pad > vx1 || p.y + ph + pad < vy0 || p.y - pad > vy1) continue;
        if (this.isHidden(p)) continue;
        if (p.placed && this.placedAlpha < 1) {
          if (this.placedAlpha <= 0) continue;
          ctx.globalAlpha = this.placedAlpha;
        } else ctx.globalAlpha = 1;
        if (sel && sel.has(p.group)) selPieces.push(p);
        if (shadowDrag && lifted.has(p.group)) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 14 * this.dpr;
          ctx.shadowOffsetX = 5 * this.dpr; ctx.shadowOffsetY = 7 * this.dpr;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fill(p.path);
          ctx.restore();
        }
        if (hi) {
          ctx.save();
          ctx.translate(p.x, p.y);
          this.paintPiece(ctx, p, hair);
          ctx.restore();
        } else {
          ctx.drawImage(p.sprite, p.x - pad, p.y - pad, pw + 2 * pad, ph + 2 * pad);
        }
      }
      ctx.globalAlpha = 1;
      if (selPieces.length) this.renderSelection(ctx, selPieces);
      if (this.marquee) this.renderMarquee(ctx);
      if (this.fx.length) this.renderFx(ctx);
    }

    renderSelection(ctx, list) {
      const z = this.view.z, d = this.dpr;
      ctx.save();
      ctx.lineJoin = 'round';
      for (const p of list) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = 'rgba(120,200,255,0.16)';
        ctx.fill(p.path);
        ctx.strokeStyle = 'rgba(120,200,255,0.95)';
        ctx.lineWidth = Math.max(2.5 * d / z, this.sz * 0.025);
        ctx.stroke(p.path);
        ctx.restore();
      }
      ctx.restore();
    }

    renderMarquee(ctx) {
      const m = this.marquee, z = this.view.z, d = this.dpr;
      const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1), w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
      ctx.save();
      ctx.fillStyle = 'rgba(120,200,255,0.12)';
      ctx.fillRect(x, y, w, h);
      ctx.setLineDash([8 * d / z, 6 * d / z]);
      ctx.lineWidth = 1.5 * d / z;
      ctx.strokeStyle = 'rgba(160,220,255,0.95)';
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    /* ---------- selection ---------- */

    setSelectMode(v) { this.selectMode = v; if (!v) this.marquee = null; this.requestRender(); }

    clearSelection() {
      if (!this.selected.size) return;
      this.selected.clear();
      this.emitSelection();
      this.requestRender();
    }

    emitSelection() {
      let n = 0;
      for (const id of this.selected) { const g = this.groups.get(id); if (g) n += g.pieces.length; }
      this.opts.onSelect && this.opts.onSelect(n);
    }

    // drop ids of groups that were merged away, placed or hidden by the edges-only filter
    pruneSelection() {
      for (const id of [...this.selected]) {
        const g = this.groups.get(id);
        if (!g || this.isHidden(g.pieces[0])) this.selected.delete(id);
      }
    }

    finishMarquee(add) {
      const m = this.marquee;
      this.marquee = null;
      const x0 = Math.min(m.x0, m.x1), x1 = Math.max(m.x0, m.x1), y0 = Math.min(m.y0, m.y1), y1 = Math.max(m.y0, m.y1);
      if (!add) this.selected.clear();
      if (m.moved) {
        const { pw, ph } = this;
        for (const p of this.pieces) {
          if (p.placed || this.isHidden(p)) continue;
          const cx = p.x + pw / 2, cy = p.y + ph / 2;
          if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) this.selected.add(p.group);
        }
      }
      this.emitSelection();
      this.requestRender();
    }

    /* ---------- snap effects ---------- */

    addFx(pieces, kind) {
      const list = pieces.length > 60 ? pieces.slice(-60) : pieces.slice();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of list) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + this.pw); y1 = Math.max(y1, p.y + this.ph); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const sparks = [];
      const n = kind === 'place' ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const v = this.sz * (0.9 + Math.random() * 0.9);
        sparks.push({ a, v, r: this.sz * (0.04 + Math.random() * 0.04) });
      }
      this.fx.push({ pieces: list, kind, t0: performance.now(), cx, cy, sparks, dur: kind === 'place' ? 650 : 480 });
      this.requestRender();
    }

    renderFx(ctx) {
      const now = performance.now();
      this.fx = this.fx.filter(f => now - f.t0 < f.dur);
      const gold = 'rgba(255,214,102,';
      for (const f of this.fx) {
        const k = (now - f.t0) / f.dur, e = 1 - k;
        for (const p of f.pieces) {
          ctx.save();
          ctx.translate(p.x, p.y);
          // brief bright flash over the piece
          ctx.fillStyle = `rgba(255,255,240,${0.45 * e * e})`;
          ctx.fill(p.path);
          // glowing outline that widens and fades
          ctx.lineJoin = 'round';
          ctx.strokeStyle = gold + (0.9 * e) + ')';
          ctx.lineWidth = this.sz * (0.03 + 0.09 * k);
          ctx.stroke(p.path);
          ctx.restore();
        }
        // sparkles flying outwards
        const d = Math.sqrt(k);
        for (const s of f.sparks) {
          const x = f.cx + Math.cos(s.a) * s.v * d * (f.kind === 'place' ? 1.4 : 1);
          const y = f.cy + Math.sin(s.a) * s.v * d * (f.kind === 'place' ? 1.4 : 1);
          const r = s.r * (1 - k * 0.6);
          ctx.fillStyle = gold + e + ')';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4, rr = i % 2 ? r * 0.35 : r * 1.6;
            ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill();
        }
      }
      if (this.fx.length) this.requestRender();
    }

    /* ---------- interaction ---------- */

    attach() {
      const c = this.canvas;
      const on = (t, el, ev, fn, o) => { el.addEventListener(ev, fn, o); this._listeners.push([el, ev, fn, o]); };
      on(this, c, 'pointerdown', e => this.onDown(e));
      on(this, c, 'pointermove', e => this.onMove(e));
      on(this, c, 'pointerup', e => this.onUp(e));
      on(this, c, 'pointercancel', e => this.onUp(e));
      on(this, c, 'wheel', e => this.onWheel(e), { passive: false });
      on(this, c, 'contextmenu', e => e.preventDefault());
      on(this, c, 'dblclick', e => {
        const [wx, wy] = this.toWorld(e.clientX, e.clientY);
        if (!this.hit(wx, wy)) this.fitView();
      });
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(c.parentElement);
    }

    destroy() {
      for (const [el, ev, fn, o] of this._listeners) el.removeEventListener(ev, fn, o);
      this.ro && this.ro.disconnect();
      clearInterval(this.timer);
      if (this.raf) cancelAnimationFrame(this.raf);
      for (const p of this.pieces) { if (p.sprite) { p.sprite.width = p.sprite.height = 0; } p.sprite = null; }
    }

    toWorld(cx, cy) {
      const r = this.canvas.getBoundingClientRect();
      const bx = (cx - r.left) * this.dpr, by = (cy - r.top) * this.dpr;
      return [(bx - this.view.x) / this.view.z, (by - this.view.y) / this.view.z, bx, by];
    }

    hit(wx, wy) {
      const { pw, ph, pad } = this;
      for (let i = this.order.length - 1; i >= 0; i--) {
        const p = this.order[i];
        if (p.placed) break; // placed pieces are kept at the start of the order
        if (wx < p.x - pad || wx > p.x + pw + pad || wy < p.y - pad || wy > p.y + ph + pad) continue;
        if (this.isHidden(p)) continue;
        if (this.hitCtx.isPointInPath(p.path, wx - p.x, wy - p.y)) return p;
      }
      return null;
    }

    bringToTop(g) { this.bringGroupsToTop([g]); }

    bringGroupsToTop(gs) {
      const ids = new Set(gs.map(g => g.id));
      const top = this.order.filter(p => !p.placed && ids.has(p.group));
      this.order = this.order.filter(p => p.placed || !ids.has(p.group)).concat(top);
    }

    onDown(e) {
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or lost pointer */ }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        const [wx, wy] = this.toWorld(e.clientX, e.clientY);
        const p = e.button === 0 && !this.completed ? this.hit(wx, wy) : null;
        if (p) {
          const g = this.groups.get(p.group);
          let groups = [g];
          if (this.selected.has(g.id)) {
            this.pruneSelection();
            groups = [...this.selected].map(id => this.groups.get(id));
          } else if (this.selected.size && !e.shiftKey) {
            this.clearSelection();
          }
          const count = groups.reduce((n, q) => n + q.pieces.length, 0);
          this.drag = { group: g, groups, count, id: e.pointerId, lx: wx, ly: wy, moved: false };
          this.bringGroupsToTop(groups);
          this.canvas.style.cursor = 'grabbing';
        } else if (!this.completed && (e.button === 0 || e.pointerType !== 'mouse') && (e.shiftKey || this.selectMode)) {
          this.marquee = { id: e.pointerId, x0: wx, y0: wy, x1: wx, y1: wy, bx: e.clientX, by: e.clientY, moved: false, add: e.shiftKey };
          this.canvas.style.cursor = 'crosshair';
        } else {
          this.pan = { id: e.pointerId, lx: e.clientX, ly: e.clientY, sx: e.clientX, sy: e.clientY };
          this.canvas.style.cursor = 'move';
        }
        this.requestRender();
      } else if (this.pointers.size === 2) {
        if (this.drag) this.endDrag();
        this.pan = null; this.marquee = null;
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      }
    }

    onMove(e) {
      if (!this.pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse') {
          const [wx, wy] = this.toWorld(e.clientX, e.clientY);
          this.canvas.style.cursor = this.hit(wx, wy) ? 'grab' : 'default';
        }
        return;
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const r = this.canvas.getBoundingClientRect();
        this.view.x += (mx - this.pinch.mx) * this.dpr;
        this.view.y += (my - this.pinch.my) * this.dpr;
        this.zoomAt((mx - r.left) * this.dpr, (my - r.top) * this.dpr, d / (this.pinch.d || d));
        this.pinch = { d, mx, my };
      } else if (this.drag && e.pointerId === this.drag.id) {
        const [wx, wy] = this.toWorld(e.clientX, e.clientY);
        const dx = wx - this.drag.lx, dy = wy - this.drag.ly;
        for (const g of this.drag.groups) for (const p of g.pieces) { p.x += dx; p.y += dy; }
        this.drag.lx = wx; this.drag.ly = wy; this.drag.moved = true;
        this.requestRender();
      } else if (this.marquee && e.pointerId === this.marquee.id) {
        const [wx, wy] = this.toWorld(e.clientX, e.clientY);
        this.marquee.x1 = wx; this.marquee.y1 = wy;
        if (Math.hypot(e.clientX - this.marquee.bx, e.clientY - this.marquee.by) > 4) this.marquee.moved = true;
        this.requestRender();
      } else if (this.pan && e.pointerId === this.pan.id) {
        this.view.x += (e.clientX - this.pan.lx) * this.dpr;
        this.view.y += (e.clientY - this.pan.ly) * this.dpr;
        this.pan.lx = e.clientX; this.pan.ly = e.clientY;
        this.requestRender();
      }
    }

    onUp(e) {
      this.pointers.delete(e.pointerId);
      if (this.drag && e.pointerId === this.drag.id) this.endDrag();
      if (this.marquee && e.pointerId === this.marquee.id) this.finishMarquee(this.marquee.add);
      if (this.pan && e.pointerId === this.pan.id) {
        // a plain click / tap on the empty table drops the selection
        if (e.type === 'pointerup' && Math.hypot(e.clientX - this.pan.sx, e.clientY - this.pan.sy) < 5) this.clearSelection();
        this.pan = null;
      }
      if (this.pinch && this.pointers.size < 2) {
        this.pinch = null;
        const rest = [...this.pointers.entries()][0];
        if (rest) this.pan = { id: rest[0], lx: rest[1].x, ly: rest[1].y };
      }
      if (e.pointerType === 'mouse') this.canvas.style.cursor = 'default';
    }

    onWheel(e) {
      e.preventDefault();
      const [, , bx, by] = this.toWorld(e.clientX, e.clientY);
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.6 && e.deltaMode === 0 && Math.abs(e.deltaY) < 50) {
        // two-finger trackpad scroll => pan
        this.view.x -= e.deltaX * this.dpr; this.view.y -= e.deltaY * this.dpr;
        this.requestRender();
        return;
      }
      this.zoomAt(bx, by, Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0015)));
    }

    /* ---------- snapping ---------- */

    endDrag() {
      const { group: g, groups, moved } = this.drag;
      this.drag = null;
      // a selection moves as one block: only snap when a single group was dragged
      if (moved && groups.length === 1) this.snap(g);
      if (this.selected.size) { this.pruneSelection(); this.emitSelection(); }
      this.requestRender();
      this.changed();
    }

    snap(g) {
      const tol = Math.min(this.sz * 0.42, Math.max(this.sz * 0.2, (16 * this.dpr) / this.view.z));
      let joined = false;
      for (let guard = 0; guard < 12; guard++) {
        const m = this.findNeighbour(g, tol);
        if (!m) break;
        for (const p of g.pieces) { p.x += m.dx; p.y += m.dy; }
        g = this.merge(g, this.groups.get(m.q.group));
        joined = true;
      }
      const p0 = g.pieces[0];
      if (Math.abs(p0.x - p0.col * this.pw) < tol && Math.abs(p0.y - p0.row * this.ph) < tol) {
        const pieces = g.pieces.slice();
        this.place(g);
        this.addFx(pieces, 'place');
        this.opts.sound && this.opts.sound('place');
      } else if (joined) {
        this.addFx(g.pieces, 'join');
        this.opts.sound && this.opts.sound('join');
      }
    }

    findNeighbour(g, tol) {
      const { cols, rows, pw, ph } = this;
      for (const p of g.pieces) {
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c = p.col + dc, r = p.row + dr;
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          const q = this.grid[r * cols + c];
          if (q.placed || q.group === g.id || this.isHidden(q)) continue;
          const ex = p.x + dc * pw, ey = p.y + dr * ph;
          if (Math.abs(q.x - ex) < tol && Math.abs(q.y - ey) < tol) return { q, dx: q.x - ex, dy: q.y - ey };
        }
      }
      return null;
    }

    merge(a, b) {
      if (a.pieces.length < b.pieces.length) [a, b] = [b, a];
      for (const p of b.pieces) { p.group = a.id; a.pieces.push(p); }
      a.hasEdge = a.hasEdge || b.hasEdge;
      this.groups.delete(b.id);
      this.bringToTop(a);
      return a;
    }

    place(g) {
      for (const p of g.pieces) {
        p.x = p.col * this.pw; p.y = p.row * this.ph; p.placed = true; p.group = -1;
      }
      this.groups.delete(g.id);
      this.order = this.order.filter(p => p.placed).concat(this.order.filter(p => !p.placed));
      this.placedCount += g.pieces.length;
      this.emitProgress();
      if (this.placedCount === this.pieces.length && !this.completed) {
        this.completed = true;
        this.fitBoard();
        setTimeout(() => this.opts.onComplete && this.opts.onComplete(this.elapsed), 350);
      }
    }

    emitProgress() { this.opts.onProgress && this.opts.onProgress(this.placedCount, this.pieces.length); }
    changed() { this.opts.onChange && this.opts.onChange(); }

    setGhost(v) { this.ghost = v; this.requestRender(); }
    setEdgesOnly(v) { this.edgesOnly = v; this.requestRender(); }
    setPlacedAlpha(a) { this.placedAlpha = a; this.requestRender(); }

    /* ---------- persistence ---------- */

    serialize() {
      return {
        v: 1, cols: this.cols, rows: this.rows, seed: this.seed, elapsed: this.elapsed,
        placed: this.placedCount, total: this.pieces.length, done: this.completed,
        p: this.order.map(p => [p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, p.placed ? -1 : p.group])
      };
    }

    restore(s) {
      this.groups = new Map();
      const order = [];
      for (const [id, x, y, gid] of s.p) {
        const p = this.grid[id];
        p.x = x; p.y = y;
        if (gid === -1) { p.placed = true; p.group = -1; }
        else {
          p.placed = false; p.group = gid;
          let g = this.groups.get(gid);
          if (!g) { g = { id: gid, pieces: [], hasEdge: false }; this.groups.set(gid, g); }
          g.pieces.push(p); g.hasEdge = g.hasEdge || p.edge;
        }
        order.push(p);
      }
      this.order = order.filter(p => p.placed).concat(order.filter(p => !p.placed));
      this.elapsed = s.elapsed || 0;
    }
  }

  window.Jigsaw = { JigsawGame, chooseGrid, mulberry32 };
})();
