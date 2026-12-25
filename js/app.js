/* App shell: gallery, setup, loading, saves, toolbar. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { JigsawGame, chooseGrid } = window.Jigsaw;
  const COUNTS = [100, 300, 500, 1000, 1500, 2000, 3000];
  const MIN_PIECE_PX = 34;
  const MAX_IMAGE_SIDE = 5200;
  const TABLES = ['#2e4a3c', '#5a3d2b', '#2b2f3a', '#3a2f4a', '#6b6f73', '#d9d2c5'];

  /* ---------------- photo collection (Wikimedia Commons) ---------------- */
  const PHOTO_MAX = 3840; // load photos at up to 3840 px wide: plenty for 3000 pieces
  const PHOTO_KINDS = { mountain: 'Mountains', lake: 'Lakes', waterfall: 'Waterfalls', river: 'Rivers', forest: 'Forests', meadow: 'Meadows', coast: 'Coasts', glacier: 'Glaciers', volcano: 'Volcanoes', canyon: 'Canyons', desert: 'Deserts', village: 'Seaside villages', athos: 'Mount Athos' };
  const PHOTOS = window.PHOTOS || [];
  function photoUrl(ph, size) {
    if (ph.src === 'pexels') {
      const base = `https://images.pexels.com/photos/${ph.id}/pexels-photo-${ph.id}.jpeg`;
      return ph.w > size ? `${base}?auto=compress&cs=tinysrgb&w=${size}` : base;
    }
    const n = encodeURIComponent(ph.t.replace(/ /g, '_'));
    return ph.w > size
      ? `https://upload.wikimedia.org/wikipedia/commons/thumb/${ph.p}/${n}/${size}px-${n}`
      : `https://upload.wikimedia.org/wikipedia/commons/${ph.p}/${n}`;
  }
  const photoPage = ph => ph.src === 'pexels' ? ph.url : 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(ph.t.replace(/ /g, '_'));
  function photoItem(ph) {
    const s = Math.min(1, PHOTO_MAX / ph.w);
    return {
      kind: 'photo', key: 'photo:' + ph.t, id: ph.t, title: ph.place, photo: ph,
      w: Math.round(ph.w * s), h: Math.round(ph.h * s), cat: 'Photo · ' + PHOTO_KINDS[ph.kind]
    };
  }
  function fillCredit(el, it) {
    el.textContent = '';
    if (!it || it.kind !== 'photo') { el.classList.add('hidden'); return; }
    const ph = it.photo, a = document.createElement('a');
    a.href = photoPage(ph); a.target = '_blank'; a.rel = 'noopener'; a.textContent = ph.src === 'pexels' ? 'Pexels' : 'Wikimedia Commons';
    el.append(`Photo by ${ph.by} · ${ph.lic} · `, a);
    el.classList.remove('hidden');
  }
  let photoKind = 'all';

  let category = 'all';
  let game = null;
  let current = null; // { key, title, kind: 'art'|'custom', id, w, h, record }
  let selectedCount = 1000;
  let saveTimer = 0;
  const thumbCache = new Map();

  /* ---------------- storage ---------------- */
  const saveKey = key => 'jig:save:' + key;
  const loadSave = key => { try { return JSON.parse(localStorage.getItem(saveKey(key))); } catch (e) { return null; } };
  // "In progress" = not finished, and at least one piece placed on the board or joined to another.
  // A loose piece keeps its own id as its group id; joining gives it another piece's id.
  const isStarted = s => !!s && !s.done && (s.placed > 0 || (s.p || []).some(([id, , , gid]) => gid !== -1 && gid !== id));
  const writeSave = (key, s) => { try { localStorage.setItem(saveKey(key), JSON.stringify(s)); } catch (e) { toast('Could not save progress (storage full)'); } };

  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('jigsaw-haven', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('images', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction('images', mode);
      const req = fn(tx.objectStore('images'));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
    });
  }
  const allImages = () => idb('readonly', s => s.getAll());
  const putImage = rec => idb('readwrite', s => s.put(rec));
  const delImage = id => idb('readwrite', s => s.delete(id));

  /* ---------------- helpers ---------------- */
  function fmtTime(s) {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  let toastT = 0;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }
  function screen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }

  let audio = null;
  let muted = localStorage.getItem('jig:muted') === '1';

  /** Synthesised "cardboard click": a sharp snap plus a short body thump; placing on the board adds a soft chime. */
  function sound(kind) {
    if (navigator.vibrate) navigator.vibrate(kind === 'place' ? 18 : 10);
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + 0.005;
      const out = audio.createGain(); out.gain.value = 0.9; out.connect(audio.destination);

      const snap = (at, vol, freq) => {
        const len = 0.03, buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 8);
        const src = audio.createBufferSource(); src.buffer = buf;
        const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
        const g = audio.createGain(); g.gain.value = vol;
        src.connect(f).connect(g).connect(out); src.start(at);
      };
      const thump = (at, vol, f0) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, at + 0.07);
        g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
        o.connect(g).connect(out); o.start(at); o.stop(at + 0.1);
      };

      snap(t, kind === 'place' ? 1.1 : 0.85, kind === 'place' ? 2600 : 3200);
      thump(t, kind === 'place' ? 0.55 : 0.35, kind === 'place' ? 190 : 240);
      if (kind === 'place') {
        for (const [f, dt] of [[1318.5, 0.04], [1975.5, 0.1]]) {
          const o = audio.createOscillator(), g = audio.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t + dt);
          g.gain.exponentialRampToValueAtTime(0.09, t + dt + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.35);
          o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + 0.4);
        }
      }
    } catch (e) { /* audio optional */ }
  }

  function setMuted(m) {
    muted = m;
    localStorage.setItem('jig:muted', m ? '1' : '0');
    $('btnSound').classList.toggle('off', m);
    $('btnSound').title = m ? 'Sound off (M)' : 'Sound on (M)';
  }

  /* ---------------- gallery ---------------- */
  function thumbFor(item) {
    if (item.kind === 'art') {
      if (!thumbCache.has(item.key)) thumbCache.set(item.key, ART.render(item.id, 560, 400));
      const c = thumbCache.get(item.key);
      const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
      copy.getContext('2d').drawImage(c, 0, 0);
      return copy;
    }
    const img = new Image();
    img.alt = item.title;
    if (item.kind === 'photo') { img.loading = 'lazy'; img.crossOrigin = 'anonymous'; img.src = photoUrl(item.photo, 500); }
    else img.src = item.thumb;
    return img;
  }

  function buildSubtabs() {
    const st = $('subtabs');
    st.classList.toggle('hidden', category !== 'photos');
    if (category !== 'photos' || st.childElementCount) return;
    const kinds = ['all', ...Object.keys(PHOTO_KINDS).filter(k => PHOTOS.some(p => p.kind === k))];
    for (const k of kinds) {
      const b = document.createElement('button');
      b.textContent = k === 'all' ? `All photos (${PHOTOS.length})` : `${PHOTO_KINDS[k]} (${PHOTOS.filter(p => p.kind === k).length})`;
      b.className = k === photoKind ? 'on' : '';
      b.onclick = () => { photoKind = k; st.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); buildGallery(); };
      st.append(b);
    }
  }

  // allPhotos: ignore the photo sub-filter (used to find started puzzles everywhere)
  async function itemsFor(category, allPhotos) {
    if (category === 'progress') return [];
    let items = [];
    if (category === 'all' || category === 'nature' || category === 'kids') {
      items = ART.scenes.filter(s => category === 'all' || s.category === category)
        .map(s => ({ kind: 'art', key: 'art:' + s.id, id: s.id, title: s.title, w: ART.fullSize[0], h: ART.fullSize[1], cat: s.category === 'kids' ? 'Kids & Stories' : 'Nature' }));
    }
    if (category === 'photos' || category === 'all') {
      items = items.concat(PHOTOS.filter(p => allPhotos || category === 'all' || photoKind === 'all' || p.kind === photoKind).map(photoItem));
    }
    if (category === 'mine' || category === 'all') {
      const imgs = await allImages().catch(() => []);
      imgs.sort((a, b) => b.created - a.created);
      items = items.concat(imgs.map(r => ({ kind: 'custom', key: 'custom:' + r.id, id: r.id, title: r.name, w: r.w, h: r.h, thumb: r.thumb, cat: 'My image', record: r })));
    }
    return items;
  }

  async function buildGallery() {
    const g = $('gallery');
    $('mineHint').classList.toggle('hidden', category !== 'mine');
    buildSubtabs();
    let items = await itemsFor(category);
    const started = (await itemsFor('all', true)).map(it => ({ it, s: loadSave(it.key) })).filter(x => isStarted(x.s));
    $('progressCount').textContent = started.length;
    if (category === 'progress') {
      // most recently played first; saves from before "updated" existed go last
      items = started.sort((a, b) => (b.s.updated || 0) - (a.s.updated || 0)).map(x => x.it);
    }
    $('progressHint').classList.toggle('hidden', category !== 'progress' || items.length > 0);
    g.innerHTML = ''; // cleared after the awaits so quick tab clicks don't stack two lists
    const pending = [];
    for (const it of items) {
      const card = document.createElement('button');
      card.className = 'card';
      const thumb = document.createElement('div'); thumb.className = 'thumb';
      const meta = document.createElement('div'); meta.className = 'meta';
      const s = loadSave(it.key);
      meta.innerHTML = `<b></b><span></span>`;
      meta.querySelector('b').textContent = it.title;
      meta.querySelector('span').textContent = it.kind === 'photo'
        ? `${it.cat} · by ${it.photo.by}`
        : `${it.cat} · ${it.w}×${it.h}`;
      card.append(thumb, meta);
      if (s) {
        const b = document.createElement('div');
        b.className = 'badge' + (s.done ? ' done' : '');
        const pct = Math.round((s.placed / s.total) * 100);
        b.textContent = s.done ? `✓ Completed ${s.total}` : pct === 0 && isStarted(s) ? `Started · ${s.total}` : `${pct}% of ${s.total}`;
        card.append(b);
      }
      card.onclick = () => openSetup(it);
      g.append(card);
      pending.push([thumb, it]);
    }
    // paint thumbnails progressively so the menu appears instantly
    let i = 0;
    const next = () => {
      if (i >= pending.length) return;
      const [el, it] = pending[i++];
      if (el.isConnected) el.append(thumbFor(it));
      setTimeout(next, 0);
    };
    next();
  }

  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    category = b.dataset.cat;
    $('tabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    buildGallery();
  });

  /* ---------------- custom images ---------------- */
  $('fileInput').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f);
        const tc = document.createElement('canvas');
        const k = 560 / bmp.width; tc.width = 560; tc.height = Math.round(bmp.height * k);
        tc.getContext('2d').drawImage(bmp, 0, 0, tc.width, tc.height);
        await putImage({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          name: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60) || 'My picture',
          blob: f, w: bmp.width, h: bmp.height, thumb: tc.toDataURL('image/jpeg', 0.85), created: Date.now()
        });
        bmp.close && bmp.close();
      } catch (err) { alert('Could not read ' + f.name); }
    }
    buildGallery();
  });

  /* ---------------- setup dialog ---------------- */
  function maxPiecesFor(w, h) {
    const s = Math.min(1, MAX_IMAGE_SIDE / Math.max(w, h));
    return Math.floor((w * s / MIN_PIECE_PX) * (h * s / MIN_PIECE_PX));
  }

  function openSetup(it) {
    current = it;
    $('setupTitle').textContent = it.title;
    fillCredit($('setupCredit'), it);
    const pv = $('setupPreview'); pv.innerHTML = ''; pv.append(thumbFor(it));
    const s = loadSave(it.key);
    if (s && !s.done) {
      show('resumeBox');
      $('resumeInfo').textContent = `${s.placed} of ${s.total} pieces placed · ${fmtTime(s.elapsed || 0)}`;
    } else hide('resumeBox');
    $('btnDeleteImg').classList.toggle('hidden', it.kind !== 'custom');
    const maxN = maxPiecesFor(it.w, it.h);
    const box = $('counts'); box.innerHTML = '';
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(it.w, it.h));
    for (const n of COUNTS) {
      const g = chooseGrid(n, it.w * scale, it.h * scale);
      const b = document.createElement('button');
      b.innerHTML = `<b>${n}</b><small>${g.cols}×${g.rows}</small>`;
      b.disabled = n > maxN;
      b.onclick = () => { selectedCount = n; markCount(); };
      b.dataset.n = n;
      box.append(b);
    }
    if (selectedCount > maxN) selectedCount = COUNTS.filter(n => n <= maxN).pop() || 100;
    markCount();
    $('setupNote').textContent = maxN < 1000 ? `This image is ${it.w}×${it.h}px. Use a larger image for 1000+ pieces.` : '';
    show('setup');
  }
  function markCount() {
    $('counts').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.n === selectedCount));
    const s = current && loadSave(current.key);
    $('btnStart').textContent = s && !s.done ? 'Start over' : 'Start puzzle';
  }
  $('setupClose').onclick = () => hide('setup');
  $('setup').addEventListener('click', e => { if (e.target.id === 'setup') hide('setup'); });
  $('btnStart').onclick = () => {
    const s = loadSave(current.key);
    if (s && !s.done && !confirm('Start over? Your current progress on this picture will be replaced.')) return;
    hide('setup'); startGame(current, null);
  };
  $('btnResume').onclick = () => { hide('setup'); startGame(current, loadSave(current.key)); };
  $('btnDeleteImg').onclick = async () => {
    if (!confirm('Delete this image and its saved progress?')) return;
    await delImage(current.id);
    localStorage.removeItem(saveKey(current.key));
    hide('setup'); buildGallery();
  };

  /* ---------------- game ---------------- */
  function setLoad(msg, k) { $('loadMsg').textContent = msg; $('loadBar').style.width = Math.round(k * 100) + '%'; }
  const nextFrame = () => new Promise(r => setTimeout(r, 30));

  async function getImage(it) {
    if (it.kind === 'art') {
      setLoad('Painting the picture…', 0.05); await nextFrame();
      return ART.render(it.id, ART.fullSize[0], ART.fullSize[1], { grain: true });
    }
    let bmp;
    if (it.kind === 'photo') {
      setLoad('Downloading the photo…', 0.03); await nextFrame();
      bmp = await new Promise((res, rej) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('the photo could not be downloaded. Check your internet connection and try again.'));
        img.src = photoUrl(it.photo, PHOTO_MAX);
      });
    } else {
      setLoad('Loading your image…', 0.05); await nextFrame();
      bmp = await createImageBitmap(it.record.blob);
    }
    const s = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    return c;
  }

  async function startGame(it, saved) {
    show('loading'); setLoad('Preparing…', 0);
    try {
      if (game) { game.destroy(); game = null; }
      const img = await getImage(it);
      let cols, rows, seed;
      if (saved) ({ cols, rows, seed } = saved);
      else { ({ cols, rows } = chooseGrid(selectedCount, img.width, img.height)); seed = (Math.random() * 2 ** 32) >>> 0; }
      screen('game');
      $('gTitle').textContent = it.title;
      $('gTime').textContent = fmtTime(saved ? saved.elapsed || 0 : 0);
      setLoad(`Cutting ${cols * rows} pieces…`, 0.1);
      await nextFrame();
      game = new JigsawGame($('board'), {
        image: img, cols, rows, seed, saved, sound,
        onProgress: (n, total) => {
          $('gCount').textContent = `${n} / ${total}`;
          $('gBar').style.width = (n / total * 100) + '%';
        },
        onTick: s => { $('gTime').textContent = fmtTime(s); if (s % 15 === 0) save(); },
        onChange: () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); },
        onSelect: n => { if (n) toast(n === 1 ? '1 piece selected: drag it to move' : `${n} pieces selected: drag any of them to move them all`); },
        onComplete: elapsed => { $('btnHidePlaced').classList.remove('on'); game.setPlacedAlpha(1); save(); celebrate(elapsed); }
      });
      await game.init(k => setLoad(`Cutting ${cols * rows} pieces…`, 0.1 + k * 0.9));
      game.setGhost(false); game.setEdgesOnly(false); game.setPlacedAlpha(1);
      ['btnGhost', 'btnEdges', 'btnSelect', 'btnHidePlaced'].forEach(b => $(b).classList.remove('on'));
      setupBoxLid(it);
      if (!saved) save();
      hide('loading');
      if (!saved) toast('Drag pieces onto the board · scroll or pinch to zoom');
    } catch (err) {
      console.error(err);
      hide('loading'); screen('menu');
      alert('Sorry, the puzzle could not be prepared: ' + err.message);
    }
  }

  function save() {
    if (!game || !current) return;
    writeSave(current.key, Object.assign(game.serialize(), { updated: Date.now() }));
  }

  /* ---------------- reference picture panel ---------------- */
  // Visible by default; drag by its bar, three sizes, all remembered between puzzles.
  const REF_KEY = 'jig:ref';
  const ref = Object.assign(
    { show: true, size: matchMedia('(max-width: 760px)').matches ? 0 : 1, x: null, y: null },
    (() => { try { return JSON.parse(localStorage.getItem(REF_KEY)) || {}; } catch (e) { return {}; } })()
  );
  const saveRef = () => localStorage.setItem(REF_KEY, JSON.stringify(ref));

  function refWidth() {
    const W = $('stage').clientWidth, H = $('stage').clientHeight;
    const aspect = game ? game.H / game.W : 0.7;
    let w = [Math.max(150, W * 0.2), Math.max(220, W * 0.33), Math.max(300, W * 0.6)][ref.size];
    w = Math.min(w, W - 24, (H - 24 - 34) / aspect); // keep the whole panel on screen
    return Math.max(120, w);
  }

  function layoutRef() {
    const lid = $('boxLid'), st = $('stage');
    lid.classList.toggle('hidden', !ref.show);
    $('btnBox').classList.toggle('on', ref.show);
    if (!ref.show || !st.clientWidth) return;
    lid.style.width = refWidth() + 'px';
    if (ref.x == null) { lid.style.left = lid.style.top = lid.style.right = lid.style.bottom = ''; return; }
    const W = st.clientWidth, H = st.clientHeight, w = lid.offsetWidth, h = lid.offsetHeight;
    const x = Math.max(4, Math.min(W - w - 4, ref.x * (W - w)));
    const y = Math.max(4, Math.min(H - h - 4, ref.y * (H - h)));
    lid.style.left = x + 'px'; lid.style.top = y + 'px';
    lid.style.right = lid.style.bottom = 'auto';
  }

  function setRef(changes) { Object.assign(ref, changes); saveRef(); layoutRef(); }

  function setupBoxLid(it) {
    const box = $('lidImg');
    box.innerHTML = '';
    let c;
    if (it.kind === 'art') c = ART.render(it.id, 1120, 800);
    else { c = document.createElement('canvas'); c.width = 1120; c.height = Math.round(1120 * game.H / game.W); c.getContext('2d').drawImage(game.img, 0, 0, c.width, c.height); }
    box.append(c);
    layoutRef();
  }

  (function dragRef() {
    const bar = $('lidBar');
    let d = null;
    bar.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const lid = $('boxLid'), r = lid.getBoundingClientRect();
      d = { dx: e.clientX - r.left, dy: e.clientY - r.top, s: $('stage').getBoundingClientRect() };
      lid.classList.add('dragging');
      bar.style.cursor = 'grabbing';
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    bar.addEventListener('pointermove', e => {
      if (!d) return;
      const lid = $('boxLid'), W = d.s.width, H = d.s.height, w = lid.offsetWidth, h = lid.offsetHeight;
      const x = Math.max(4, Math.min(W - w - 4, e.clientX - d.s.left - d.dx));
      const y = Math.max(4, Math.min(H - h - 4, e.clientY - d.s.top - d.dy));
      ref.x = W - w > 0 ? x / (W - w) : 0;
      ref.y = H - h > 0 ? y / (H - h) : 0;
      layoutRef();
    });
    const end = () => {
      if (!d) return;
      d = null;
      $('boxLid').classList.remove('dragging');
      bar.style.cursor = '';
      saveRef();
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  })();

  $('lidSmaller').onclick = () => setRef({ size: Math.max(0, ref.size - 1) });
  $('lidBigger').onclick = () => setRef({ size: Math.min(2, ref.size + 1) });
  $('lidImg').onclick = () => setRef({ size: (ref.size + 1) % 3 });
  $('lidClose').onclick = () => { setRef({ show: false }); toast('Reference picture hidden: press Picture (or P) to show it'); };
  window.addEventListener('resize', layoutRef);

  function leaveGame() {
    save();
    if (game) { game.destroy(); game = null; }
    hide('complete');
    screen('menu');
    buildGallery();
  }

  function celebrate(elapsed) {
    $('completeInfo').textContent = `${game.pieces.length} pieces in ${fmtTime(elapsed)}. Well done!`;
    fillCredit($('completeCredit'), current);
    const cf = $('confetti'); cf.innerHTML = '';
    const cols = ['#f4b740', '#e2574c', '#5ab0e6', '#7fd36b', '#c78cf2', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      const p = document.createElement('i');
      p.style.left = (Math.random() * 440 - 30) + 'px';
      p.style.background = cols[i % cols.length];
      p.style.animationDelay = (Math.random() * 0.8) + 's';
      cf.append(p);
    }
    sound('place');
    show('complete');
  }

  /* ---------------- toolbar ---------------- */
  const toggle = (btn, fn) => { const on = !$(btn).classList.contains('on'); $(btn).classList.toggle('on', on); fn(on); };
  $('btnBack').onclick = leaveGame;
  $('btnZoomIn').onclick = () => game && game.zoomBy(1.35);
  $('btnZoomOut').onclick = () => game && game.zoomBy(1 / 1.35);
  $('btnFit').onclick = () => game && game.fitView();
  $('btnGhost').onclick = () => game && toggle('btnGhost', v => game.setGhost(v));
  $('btnEdges').onclick = () => game && toggle('btnEdges', v => { game.setEdgesOnly(v); toast(v ? 'Showing edge pieces only' : 'Showing all pieces'); });
  $('btnHidePlaced').onclick = () => game && toggle('btnHidePlaced', v => { game.setPlacedAlpha(v ? 0 : 1); toast(v ? 'Placed pieces hidden: only loose pieces are shown' : 'Placed pieces shown again'); });
  $('btnTidy').onclick = () => { if (game) toast(game.tidy(true) ? 'Loose pieces moved next to the gaps' : 'Loose pieces sorted: edges closest to the board'); };
  $('btnBox').onclick = () => setRef({ show: !ref.show });
  $('btnSelect').onclick = () => game && toggle('btnSelect', v => {
    game.setSelectMode(v);
    if (!v) game.clearSelection();
    toast(v ? 'Select: drag a box around loose pieces, then drag one of them to move them all'
            : 'Select off: dragging the table pans again (Shift+drag still selects)');
  });
  $('btnFull').onclick = () => {
    const d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => toast('Full screen is not available here'))).call(el); }
  };
  $('btnSound').onclick = () => { setMuted(!muted); if (!muted) sound('join'); };
  setMuted(muted);
  $('btnAdmire').onclick = () => { hide('complete'); game && game.fitBoard(); };
  $('btnDone').onclick = leaveGame;

  function applyTable(col) {
    document.documentElement.style.setProperty('--table', col);
    localStorage.setItem('jig:table', col);
  }
  applyTable(localStorage.getItem('jig:table') || TABLES[0]);
  $('btnTable').onclick = e => {
    const pop = $('tablePop');
    if (!pop.classList.contains('hidden')) { hide('tablePop'); return; }
    pop.innerHTML = '';
    const cur = localStorage.getItem('jig:table');
    for (const col of TABLES) {
      const b = document.createElement('button');
      b.style.background = col; b.className = col === cur ? 'on' : '';
      b.title = 'Table colour';
      b.onclick = () => { applyTable(col); hide('tablePop'); };
      pop.append(b);
    }
    const r = e.currentTarget.getBoundingClientRect();
    pop.style.top = (r.bottom + 6) + 'px';
    pop.style.right = Math.max(8, innerWidth - r.right) + 'px';
    show('tablePop');
  };
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#tablePop') && !e.target.closest('#btnTable')) hide('tablePop');
  });

  document.addEventListener('keydown', e => {
    if (!game || !$('game').classList.contains('active') || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === '+' || k === '=') game.zoomBy(1.25);
    else if (k === '-') game.zoomBy(0.8);
    else if (k === 'f') game.fitView();
    else if (k === 'g') $('btnGhost').click();
    else if (k === 'e') $('btnEdges').click();
    else if (k === 'h') $('btnHidePlaced').click();
    else if (k === 'p') $('btnBox').click();
    else if (k === 't') $('btnTidy').click();
    else if (k === 'm') $('btnSound').click();
    else if (k === 's') $('btnSelect').click();
    else if (k === 'escape') { hide('tablePop'); game.clearSelection(); }
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  /* ---------------- boot ---------------- */
  window.jigsawDebug = () => game;
  buildGallery();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
