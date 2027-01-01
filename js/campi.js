'use strict';
/* ==========================================================
   Campi: si zappa la terra, si pianta e si raccoglie.
   Ogni zolla (1 × 1 m) è un pezzo costruito di tipo 'campo', quindi
   si salva e passa in rete come tutto il resto. Il suo stato sta in
   `cook` (è il campo che i server già conoscono):
     k = coltura ('' se vuota) · g = crescita 0–1 al momento t
     t = tempo di gioco dell'ultimo aggiornamento · w = bagnata fino a
   La crescita si calcola dal tempo, senza conti continui: avanza solo
   se la terra è bagnata (acqua dolce entro 5 m, pioggia o ciotola).
   ========================================================== */
(function () {
  const G = globalThis.G, C = (G.Campi = {}), V3 = THREE.Vector3, TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a), RI = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
  const RAG = 5; // metri dall'acqua
  // days = giorni di gioco (22 minuti l'uno) per maturare, se la terra è sempre bagnata
  C.CROPS = {
    grano: { n: 'Grano', seed: 'semi_grano', out: 'grano', days: 1.1, y: [2, 3], s: [1, 2] },
    mais: { n: 'Mais', seed: 'semi_mais', out: 'mais', days: 1.5, y: [2, 4], s: [0, 1] },
    carota: { n: 'Carote', seed: 'carota', out: 'carota', days: 0.9, y: [2, 4], s: [0, 0] },
    patata: { n: 'Patate', seed: 'patata', out: 'patata', days: 1.0, y: [2, 4], s: [0, 0] },
    pomodoro: { n: 'Pomodori', seed: 'semi_pomodoro', out: 'pomodoro', days: 1.3, y: [3, 5], s: [0, 1], again: 0.55 },
    zucca: { n: 'Zucca', seed: 'semi_zucca', out: 'zucca', days: 1.7, y: [1, 1], s: [0, 1] },
  };
  C.bySeed = {}; for (const k in C.CROPS) C.bySeed[C.CROPS[k].seed] = k;

  /* ---------------- STATO DI UNA ZOLLA ---------------- */
  C.irrigated = function (p) {
    if (p._irr !== undefined && p._irrT > G.clock) return p._irr;
    let ok = false; const L = G.lakeLevelAt; p._irrT = G.clock + 60;
    if (L) for (let r = 0.8; r <= RAG && !ok; r += 0.85) for (let i = 0, n = 6 + r * 4 | 0; i < n; i++) { const a = i / n * TAU, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, l = L(x, z); if (l !== null && l > G.heightAt(x, z) + 0.03 && Math.abs(l - p.y) < 3.5) { ok = true; break; } }
    return (p._irr = ok);
  };
  C.wet = (p) => p.vill || C.irrigated(p) || p.cook.w > G.time;
  C.grow = function (p) {
    const c = p.cook, k = C.CROPS[c.k]; if (!k) return 0; if (p.vill) return c.g;
    const to = C.irrigated(p) ? G.time : Math.min(G.time, c.w); return Math.min(1, c.g + Math.max(0, to - c.t) / k.days);
  };
  // fissa la crescita fatta finora (prima di cambiare acqua o coltura)
  const settle = (p) => { p.cook.g = +C.grow(p).toFixed(4); p.cook.t = +G.time.toFixed(5); };
  const send = (p) => { if (G.Net && G.Net.on) G.Net.send({ t: 'bupd', id: p.id, cook: { k: p.cook.k, g: p.cook.g, t: p.cook.t, w: p.cook.w } }); C.dirty = true; G.saveSoon(); };
  C.at = (x, z) => G.Build.pieces.find((p) => p.t === 'campo' && Math.abs(p.x - x) < 0.5 && Math.abs(p.z - z) < 0.5);
  function drop(p, id, n) { const P = G.Player; if (n < 1) return; P._popPos = { x: p.x, y: p.y + 0.35, z: p.z }; try { P.give(id, n); } finally { P._popPos = null; } }
  function remove(p) { if (G.Net && G.Net.on) G.Net.send({ t: 'bdel', id: p.id }); G.Build.remove(p); C.dirty = true; if (G.Prato) G.Prato.refresh(); G.saveSoon(); }

  /* ---------------- ZAPPARE ---------------- */
  function why(x, z, h) {
    if (h < G.SEA + 0.45) return 'Qui è troppo vicino al mare: la terra è salata';
    if (G.lakeLevelAt) { const l = G.lakeLevelAt(x, z); if (l !== null && l > h - 0.05) return 'Qui c’è l’acqua'; }
    const b = G.biomeAt(x, z), B = G.BIOME, hs = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, c]) => G.World.groundAt(x + a, z + c));
    if (G.coldAt && G.coldAt(x, z) > 0.6) return 'La terra è gelata: qui non cresce niente';
    if (h < 1.7 || b === B.DESERTO) return 'Qui è solo sabbia: cerca un prato';
    if (b === B.VULCANO) return 'Qui è solo cenere e roccia';
    if (Math.max(...hs) - Math.min(...hs) > 0.8) return 'Troppo ripido per zappare';
    if (G.Rocce && G.Rocce.groundAt(x, z, h + 1.5) > h + 0.12) return 'Qui c’è una roccia';
    if (G.Dig && Math.abs(G.Dig.ground(x, z, h + 0.6) - h) > 0.3) return 'Qui il terreno è scavato';
    for (const q of G.Build.boxes) if (x > q.x0 - 0.35 && x < q.x1 + 0.35 && z > q.z0 - 0.35 && z < q.z1 + 0.35 && h > q.y0 - 1 && h < q.y1 + 0.4) return 'Qui c’è una costruzione';
    let t = null; G.World.nearby(x, z, 0.45, (r) => { if (r.type === 'tree' || r.type === 'rock' || r.type === 'bush' || r.type === 'wood') t = r.type; });
    return t ? (t === 'rock' ? 'C’è un sasso in mezzo: toglilo prima' : t === 'bush' ? 'Togli prima il cespuglio' : 'Qui c’è un albero: le radici non lasciano zappare') : null;
  }
  C.why = why;
  C.till = function (P) {
    const o = P.cam.position, d = P.lookDir(new V3()), t = G.Build.terrainHit(o, d, 4.4); if (t < 0) return false;
    const x = Math.floor(o.x + d.x * t) + 0.5, z = Math.floor(o.z + d.z * t) + 0.5, y = G.World.groundAt(x, z);
    if (C.at(x, z)) return true;
    P.swingT = 1; P.actionCd = 0.55 / Math.sqrt(G.toolPower(P.held().id));
    const no = why(x, z, y); if (no) { G.UI.toast(no, 'warn'); return true; }
    const rm = []; G.World.nearby(x, z, 0.75, (r) => { if (['grass', 'plant', 'shell'].includes(r.type)) rm.push(r); }); for (const r of rm) G.World.removeResource(r);
    const p = G.Build.add({ t: 'campo', x, y: +y.toFixed(3), z, rot: 0, cook: { k: '', g: 0, t: +G.time.toFixed(5), w: 0 } }, true);
    if (G.Net && G.Net.on) G.Net.send({ t: 'badd', p: G.Build.serializeOne(p) });
    if (G.Prato) G.Prato.refresh(); if (G.Audio) G.Audio.dig(); G.FX.burst(x, y + 0.1, z, [0.30, 0.20, 0.12], 14, 2.2);
    G.Skills.add('contadino', 1); C.dirty = true; G.saveSoon();
    if (!P._zolla) { P._zolla = 1; G.UI.toast(C.wet(p) ? 'Terra zappata e già umida: l’acqua è vicina. Ora pianta i semi' : 'Terra zappata, ma è asciutta: serve acqua dolce entro 5 metri, la pioggia o una ciotola d’acqua', 'good'); }
    return true;
  };

  /* ---------------- PIANTARE, ANNAFFIARE, RACCOGLIERE ---------------- */
  C.harvest = function (p) {
    const k = C.CROPS[p.cook.k], P = G.Player; if (!k) return; const lucky = G.Skills.chance('contadino', 0.03) ? 1 : 0;
    drop(p, k.out, RI(k.y[0], k.y[1]) + lucky); if (k.seed !== k.out) drop(p, k.seed, RI(k.s[0], k.s[1]));
    p.cook.k = k.again ? p.cook.k : ''; p.cook.g = k.again || 0; p.cook.t = +G.time.toFixed(5); send(p);
    P.swingT = 0.7; P.actionCd = 0.3; if (G.Audio) G.Audio.hit('leaf'); G.FX.burst(p.x, p.y + 0.4, p.z, [0.45, 0.42, 0.16], 9, 1.8); G.Skills.add('contadino', 4);
  };
  // tasto destro (o «Usa»): vero se ha fatto qualcosa
  C.use = function (P) {
    if (P.boat || P.mount || P.swim) return false;
    const it = P.held(), id = it ? it.id : null, tg = P.target, p = tg && tg.kind === 'piece' && tg.piece.t === 'campo' ? tg.piece : null;
    if (p) {
      const c = p.cook, g = C.grow(p);
      if (c.k && g >= 1) { C.harvest(p); return true; }
      if (!c.k && C.bySeed[id]) {
        c.k = C.bySeed[id]; c.g = 0; c.t = +G.time.toFixed(5); P.take(id, 1); send(p); P.swingT = 0.6; P.actionCd = 0.22; if (G.Audio) G.Audio.hit('leaf'); G.Skills.add('contadino', 1);
        if (!P._semina) { P._semina = 1; G.UI.toast(C.wet(p) ? `${C.CROPS[c.k].n}: cresceranno piano piano` : 'Seminato, ma la terra è asciutta: senz’acqua non cresce', C.wet(p) ? 'good' : 'warn'); } return true;
      }
      if (id === 'ciotola_acqua' || id === 'ciotola_salata') {
        if (id === 'ciotola_salata') { G.UI.toast('L’acqua salata brucia le radici: serve acqua dolce', 'warn'); return true; }
        // una ciotola bagna la zolla e quelle attaccate
        P.take(id, 1); P.give('ciotola', 1, true); for (const q of G.Build.pieces) if (q.t === 'campo' && Math.hypot(q.x - p.x, q.z - p.z) < 1.5) { settle(q); q.cook.w = Math.max(q.cook.w, +(G.time + 0.7).toFixed(4)); send(q); }
        P.swingT = 0.6; P.actionCd = 0.4; if (G.Audio) G.Audio.splash(); G.FX.splash(p.x, p.y + 0.1, p.z, 8); return true;
      }
      if (id === 'osso_gallina' && c.k) { settle(p); c.g = Math.min(1, c.g + 0.25); P.take(id, 1); send(p); P.swingT = 0.6; P.actionCd = 0.3; G.FX.burst(p.x, p.y + 0.3, p.z, [0.9, 0.95, 0.75], 10, 1.2); if (G.Audio) G.Audio.hit('leaf'); return true; }
      if (G.toolClass(id) === 'zappa') return true;
      return false;
    }
    if (G.toolClass(id) === 'zappa') { if (P.wantsInteract() && tg.kind !== 'res') return false; if (G.Gesti.fn) return true; if (G.Build.terrainHit(P.cam.position, P.lookDir(new V3()), 4.4) < 0) return false; const a = G.Gesti.di(id); P.swingT = 1; P.actionCd = a.cd; G.Gesti.parte(P, a, () => { if (C.till(P)) G.Gesti.tocca(P, 0.6); }); return true; }
    if (/^semi_/.test(id || '')) { G.UI.toast('I semi vanno nella terra zappata: usa una zappa sul prato', 'warn'); return true; }
    return false;
  };
  // clic sinistro: raccoglie se è maturo, altrimenti strappa; sulla terra vuota la rimette a posto
  C.hit = function (P, p) {
    const c = p.cook, g = C.grow(p); if (c.k && g >= 1) { C.harvest(p); return; }
    if (G.Audio) G.Audio.hit(c.k ? 'leaf' : 'soft'); G.FX.burst(p.x, p.y + 0.15, p.z, c.k ? [0.25, 0.4, 0.15] : [0.30, 0.20, 0.12], 8, 1.8);
    if (c.k) { drop(p, C.CROPS[c.k].seed, 1); c.k = ''; c.g = 0; c.t = +G.time.toFixed(5); send(p); return; }
    p.hp = (p.hp === undefined ? 2 : p.hp) - 1; if (p.hp <= 0) remove(p);
  };
  C.html = function (p, k) {
    const c = p.cook, held = G.Player.held(), id = held && held.id, wet = C.wet(p), w = C.irrigated(p) ? 'irrigata' : wet ? 'bagnata' : 'asciutta: serve acqua';
    if (!c.k) return `<div class="tname">Terra zappata</div><div class="thint">${C.bySeed[id] ? `${k(G.useKey())} pianta · ` : 'pianta dei semi · '}${w}</div>`;
    const g = C.grow(p), q = C.CROPS[c.k]; if (g >= 1) return `<div class="tname">${q.n}</div><div class="thint">${k(G.useKey())} raccogli</div>`;
    return `<div class="tname">${q.n}</div><div class="thint">${id === 'ciotola_acqua' ? `${k(G.useKey())} annaffia · ` : id === 'osso_gallina' ? `${k(G.useKey())} concima · ` : ''}terra ${w}</div><div class="thp"><i style="transform:scaleX(${g.toFixed(3)})"></i></div>`;
  };

  /* ================= MODELLI ================= */
  // piccolo costruttore di geometrie con colori nei vertici (valori lineari)
  function Geo() { this.p = []; this.n = []; this.c = []; this.i = []; }
  const _a = new V3(), _b = new V3(), _c = new V3(), UP = new V3(0, 1, 0);
  Geo.prototype = {
    v(x, y, z, nx, ny, nz, c, k) { k = k === undefined ? 1 : k; this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0] * k, c[1] * k, c[2] * k); return this.p.length / 3 - 1; },
    // foglia: nervatura centrale piegata a V, larghezza a fuso, cade col peso
    leaf(x, y, z, yaw, len, w, rise, droop, c0, c1, seg, fold) {
      seg = seg || 4; fold = fold === undefined ? 0.35 : fold; const dx = Math.sin(yaw), dz = Math.cos(yaw), s = []; let r = 0, h = 0, a = rise;
      for (let i = 0; i <= seg; i++) { const t = i / seg, ww = w * Math.sin(Math.PI * Math.min(0.97, 0.10 + t * 0.90)) ** 0.8, c = c0.map((q, e) => q + (c1[e] - q) * t), nx = -dx * Math.sin(a), ny = Math.cos(a), nz = -dz * Math.sin(a), X = x + dx * r, Y = y + h, Z = z + dz * r;
        s.push([this.v(X - dz * ww, Y + ww * fold, Z + dx * ww, nx * 0.6 + dz * fold * 0.6, ny * 0.6 + 0.4, nz * 0.6 - dx * fold * 0.6, c), this.v(X, Y, Z, nx * 0.6, ny * 0.6 + 0.4, nz * 0.6, c, 0.78), this.v(X + dz * ww, Y + ww * fold, Z - dx * ww, nx * 0.6 - dz * fold * 0.6, ny * 0.6 + 0.4, nz * 0.6 + dx * fold * 0.6, c)]);
        const st = len / seg; r += Math.cos(a) * st; h += Math.sin(a) * st; a -= droop / seg; }
      for (let i = 0; i < seg; i++) { const A = s[i], B = s[i + 1]; this.i.push(A[0], B[0], A[1], A[1], B[0], B[1], A[1], B[1], A[2], A[2], B[1], B[2]); }
      return [x + dx * r, y + h, z + dz * r];
    },
    // gambo tondo attraverso i punti
    stalk(pts, r0, r1, c0, c1, n) {
      n = n || 5; const rows = []; pts.forEach((q, i) => { const t = i / (pts.length - 1), r = r0 + (r1 - r0) * t, c = c0.map((v, e) => v + (c1[e] - v) * t); _a.set(...(pts[i + 1] || q)).sub(_b.set(...(pts[i - 1] || q))).normalize(); _b.crossVectors(Math.abs(_a.y) > 0.9 ? _c.set(1, 0, 0) : UP, _a).normalize(); _c.crossVectors(_a, _b); const row = []; for (let k = 0; k <= n; k++) { const a = k / n * TAU, ca = Math.cos(a), sa = Math.sin(a), nx = _b.x * ca + _c.x * sa, ny = _b.y * ca + _c.y * sa, nz = _b.z * ca + _c.z * sa; row.push(this.v(q[0] + nx * r, q[1] + ny * r, q[2] + nz * r, nx, ny, nz, c)); } rows.push(row); });
      for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) this.i.push(rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
    },
    // frutto: sfera deformata, con spicchi (coste) facoltativi; f(t) = raggio lungo l'altezza
    ball(x, y, z, r, o) {
      o = o || {}; const n = o.n || 10, m = o.m || 7, sy = o.sy || 1, ribs = o.ribs || 0, dep = o.dep || 0, c0 = o.c, c1 = o.c1 || o.c, b = this.p.length / 3, tx = o.tx || 0, tz = o.tz || 0;
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m, a = i / n * TAU, ph = t * Math.PI, f = o.f ? o.f(t) : Math.sin(ph), rb = ribs ? 1 - dep * (1 - Math.abs(Math.sin(a * ribs / 2))) * Math.sin(ph) : 1, dp = o.dent ? 1 - o.dent * Math.exp(-((t / 0.18) ** 2)) : 1, h = Math.cos(ph) * sy * dp, X = Math.cos(a) * f * rb * r, Z = Math.sin(a) * f * rb * r, Y = h * r;
        const nx = Math.cos(a) * Math.sin(ph), nz = Math.sin(a) * Math.sin(ph), ny = Math.cos(ph) / sy, l = Math.hypot(nx, ny, nz) || 1, sh = 0.75 + 0.25 * (1 - t) - (ribs ? (1 - rb) * 2.2 : 0), c = c0.map((v, e) => c1[e] + (v - c1[e]) * t); this.v(x + X + tx * h * r, y + Y, z + Z + tz * h * r, nx / l, ny / l, nz / l, c, sh); }
      const w = n + 1; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = b + j * w + i; this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    },
    build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; },
  };
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), rnd = (s) => G.mulberry32(s >>> 0);
  const GR0 = [0.035, 0.095, 0.018], GR1 = [0.085, 0.21, 0.035], YL = [0.52, 0.36, 0.09], ST = [0.40, 0.29, 0.085];
  // filo o spiga: nastro stretto a due facce
  const DRAW = {
    grano(g, s, r, q) { // s = 0..4 (0 germoglio, 4 maturo)
      const H = [0.10, 0.30, 0.58, 0.86, 0.92][s], gold = [0, 0, 0.06, 0.38, 1][s], n = Math.round([34, 46, 44, 42, 42][s] * q), wd = q < 1 ? 1.7 : 1;
      for (let i = 0; i < n; i++) {
        const row = i % 2 ? 0.25 : -0.25, x = (i / n - 0.5) * 0.98 + (r() - 0.5) * 0.04, z = row + (r() - 0.5) * 0.17, h = H * (0.82 + r() * 0.3), yaw = r() * TAU, lx = Math.sin(yaw) * h * 0.13, lz = Math.cos(yaw) * h * 0.13;
        const a = mixc(GR0, ST, gold), b = mixc(GR1, YL, gold), c = mixc(b, [b[0] * 1.25, b[1] * 1.2, b[2]], r() * 0.6);
        if (s < 2) { for (let k = 0; k < 3; k++) g.leaf(x, 0, z, yaw + k * 2.1, h * (0.9 + r() * 0.3), 0.0065 * wd, 1.35 - r() * 0.3, 0.7 + r() * 0.6, a, c, 3); continue; }
        g.stalk([[x, 0, z], [x + lx * 0.3, h * 0.55, z + lz * 0.3], [x + lx, h, z + lz]], 0.0032 * wd, 0.0022 * wd, a, c, 3);
        for (let k = 0; k < (q < 1 ? 1 : 3); k++) { const t = 0.12 + k * 0.24 + r() * 0.08; g.leaf(x + lx * t * 0.4, h * t, z + lz * t * 0.4, yaw + k * 2.4 + 1, h * 0.34, 0.0070 * wd, 0.95, 1.9 + r(), a, mixc(c, ST, gold * 0.6), 4); }
        if (s >= 3) { // spiga: due file di chicchi e le ariste
          const L = 0.085 + r() * 0.02, nod = s === 4 ? 0.9 : 0.3, dx = Math.sin(yaw), dz = Math.cos(yaw), P = []; for (let k = 0; k <= 4; k++) { const t = k / 4, an = nod * t; P.push([x + lx + dx * Math.sin(an) * L * t, h + Math.cos(an) * L * t, z + lz + dz * Math.sin(an) * L * t]); }
          const e0 = mixc([0.10, 0.20, 0.04], [0.50, 0.33, 0.09], gold), e1 = mixc([0.16, 0.28, 0.06], [0.66, 0.47, 0.15], gold);
          if (q < 1) g.stalk(P, 0.010, 0.006, e0, e1, 4); else { g.stalk(P, 0.0055, 0.004, e0, e1, 4); for (let k = 0; k < 9; k++) { const t = 0.05 + k / 10, f = t * 4, j = Math.min(3, f | 0), u = f - j, sx = P[j][0] + (P[j + 1][0] - P[j][0]) * u, sy = P[j][1] + (P[j + 1][1] - P[j][1]) * u, sz = P[j][2] + (P[j + 1][2] - P[j][2]) * u, sd = k % 2 ? 1 : -1; g.leaf(sx, sy, sz, yaw + sd * 1.57, 0.020, 0.0052, 1.0, 0.2, e0, e1, 2, 0.7); g.leaf(sx, sy, sz, yaw + sd * 1.3, 0.075, 0.0009, 1.25, 0.25, e1, e1, 2, 0); } }
        }
      }
    },
    mais(g, s, r, q) {
      const H = [0.12, 0.50, 1.15, 1.75, 1.85][s], dry = s === 4 ? 0.35 : 0;
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 0.25 : -0.25) + (r() - 0.5) * 0.08, z = (i < 2 ? -0.25 : 0.25) + (r() - 0.5) * 0.06, h = H * (0.9 + r() * 0.18), y0 = r() * TAU, a = mixc(GR0, ST, dry * 0.5), b = mixc(GR1, YL, dry * 0.6), lx = (r() - 0.5) * 0.08 * h, lz = (r() - 0.5) * 0.08 * h;
        if (s) g.stalk([[x, -0.02, z], [x + lx * 0.4, h * 0.5, z + lz * 0.4], [x + lx, h, z + lz]], 0.005 + h * 0.0085, 0.004 + h * 0.002, mixc(a, [0.16, 0.20, 0.06], 0.6), b, q < 1 ? 4 : 7);
        const n = Math.round([4, 6, 9, 11, 11][s] * (q < 1 ? 0.7 : 1)); // foglie lunghe ad arco, a due a due
        for (let k = 0; k < n; k++) { const t = 0.06 + k / n * 0.86, L = (0.26 + 0.55 * Math.sin(Math.min(1, t + 0.18) * Math.PI)) * Math.min(1, h / 1.1) + 0.05; g.leaf(x + lx * t, h * t * (s ? 1 : 0.3), z + lz * t, y0 + (k % 2) * Math.PI + (r() - 0.5) * 0.7, L, 0.018 + 0.034 * Math.min(1, h), 1.05 + t * 0.2, 1.9 + r() * 0.7, a, mixc(b, ST, r() * 0.15 + dry * 0.5), q < 1 ? 4 : 7, 0.28); }
        if (s >= 3) { // pennacchio e pannocchia nelle brattee
          for (let k = 0; k < (q < 1 ? 4 : 9); k++) g.leaf(x + lx, h, z + lz, r() * TAU, 0.20 + r() * 0.08, 0.0035, 1.35 - r() * 0.5, 0.5, [0.30, 0.24, 0.08], [0.50, 0.38, 0.14], 3, 0.1);
          for (let e = 0; e < (r() < 0.6 ? 2 : 1); e++) { const yw = y0 + 1.2 + e * 2.6, t = 0.44 + e * 0.12, bx = x + lx * t + Math.sin(yw) * 0.045, bz = z + lz * t + Math.cos(yw) * 0.045, by = h * t, L = s === 4 ? 0.115 : 0.085, tx = Math.sin(yw) * 0.35, tz = Math.cos(yw) * 0.35;
            if (s === 4) g.ball(bx + tx * L * 0.5, by + L * 0.75, bz + tz * L * 0.5, 0.026, { sy: 3.4, n: 24, m: 12, c: [0.86, 0.50, 0.05], c1: [0.95, 0.62, 0.10], tx, tz, ribs: 12, dep: 0.10 });
            for (let k = 0; k < 6; k++) g.leaf(bx, by - 0.03, bz, yw + k * 1.05, L * (s === 4 ? 1.35 : 2.0), 0.024, 1.28, s === 4 && k % 2 ? 1.5 : -0.25, mixc(GR1, YL, dry * 0.7), mixc(GR1, YL, 0.2 + dry), 4, 0.8);
            for (let k = 0; k < 5; k++) g.leaf(bx + tx * L * 2, by + L * 1.7, bz + tz * L * 2, r() * TAU, 0.05, 0.0014, 1.0, 1.6, [0.20, 0.08, 0.02], [0.12, 0.04, 0.01], 3, 0); }
        }
      }
    },
    carota(g, s, r, q) {
      const H = [0.05, 0.14, 0.24, 0.32, 0.34][s];
      for (let i = 0; i < 8; i++) {
        const x = ((i % 4) - 1.5) * 0.25 + (r() - 0.5) * 0.05, z = (i < 4 ? -0.25 : 0.25) + (r() - 0.5) * 0.04, y0 = r() * TAU, n = Math.round([2, 4, 6, 8, 8][s] * (q < 1 ? 0.6 : 1));
        if (s >= 3) g.ball(x, s === 4 ? 0.012 : -0.004, z, s === 4 ? 0.026 : 0.017, { sy: 0.8, n: 9, m: 5, c: [0.80, 0.20, 0.02], c1: [0.62, 0.17, 0.03] });
        for (let k = 0; k < n; k++) { // fronde piumose: un gambo con tante foglioline
          const yw = y0 + k / n * TAU + r() * 0.4, L = H * (0.8 + r() * 0.4), rise = 1.25 - r() * 0.45, dr = 0.8 + r() * 0.5, dx = Math.sin(yw), dz = Math.cos(yw); let rr = 0.006, h = s === 4 ? 0.02 : 0, a = rise; const st = L / 6;
          g.leaf(x, h, z, yw, L, 0.0028, rise, dr, [0.10, 0.17, 0.04], GR1, 5, 0.1); for (let m = 1; m <= 6; m++) { rr += Math.cos(a) * st; h += Math.sin(a) * st; a -= dr / 6; if (m < 3) continue; const w = L * 0.24 * (1 - (m - 3) / 5); for (const sd of q < 1 ? [1.2, -1.2] : [1.35, -1.35, 0.7, -0.7]) g.leaf(x + dx * rr, h, z + dz * rr, yw + sd, w, 0.0062 * (q < 1 ? 2 : 1), a + 0.25, 0.6, GR0, mixc(GR1, [0.12, 0.30, 0.05], r()), 2, 0.3); }
        }
      }
    },
    patata(g, s, r, q) {
      const H = [0.06, 0.18, 0.32, 0.40, 0.36][s], old = s === 4 ? 0.45 : 0;
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 0.25 : -0.25) + (r() - 0.5) * 0.06, z = (i < 2 ? -0.25 : 0.25), n = Math.round([3, 6, 9, 11, 9][s] * (q < 1 ? 0.6 : 1)), y0 = r() * TAU;
        for (let k = 0; k < n; k++) { const yw = y0 + k * 2.4, el = 1.35 - (k / n) * 0.95, L = H * (0.75 + r() * 0.45), ex = x + Math.sin(yw) * Math.cos(el) * L, ey = Math.sin(el) * L, ez = z + Math.cos(yw) * Math.cos(el) * L; const a = mixc(GR0, ST, old * 0.5), b = mixc(GR1, YL, old * (0.4 + r() * 0.8));
          g.stalk([[x, 0, z], [(x + ex) / 2, ey * 0.6, (z + ez) / 2], [ex, ey, ez]], 0.005, 0.003, [0.08, 0.14, 0.04], b, 4);
          const w = 0.018 + H * 0.055; for (const [t, sd, sc] of [[1, 0, 1.15], [0.86, 1.1, 1], [0.86, -1.1, 1], [0.6, 1.35, 0.75], [0.6, -1.35, 0.75]]) g.leaf(x + (ex - x) * t, ey * (t < 1 ? t * 1.04 : 1), z + (ez - z) * t, yw + sd, w * 2.7 * sc, w * sc, 0.45, 1.0, a, b, q < 1 ? 2 : 4, 0.25); }
        if (s === 3) for (let k = 0; k < 3; k++) { const fx = x + (r() - 0.5) * 0.12, fz = z + (r() - 0.5) * 0.12, fy = H * 1.02; for (let m = 0; m < 5; m++) g.leaf(fx, fy, fz, m * 1.256, 0.020, 0.008, 0.5, 0.3, [0.75, 0.70, 0.80], [0.82, 0.80, 0.88], 2, 0.1); g.ball(fx, fy + 0.006, fz, 0.004, { n: 5, m: 3, c: [0.8, 0.5, 0.05] }); }
        if (s === 4) for (let k = 0; k < 3; k++) { const a = r() * TAU, d = 0.07 + r() * 0.07; g.ball(x + Math.cos(a) * d, 0.012, z + Math.sin(a) * d * 0.6, 0.026 + r() * 0.012, { sy: 0.75, n: 9, m: 6, c: [0.40, 0.25, 0.10], c1: [0.50, 0.33, 0.15] }); }
      }
    },
    pomodoro(g, s, r, q) {
      const H = [0.08, 0.34, 0.68, 0.95, 1.0][s];
      for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) {
        if ((x > 0) !== (z > 0)) continue; const y0 = r() * TAU;
        if (s) g.stalk([[x + 0.03, -0.05, z], [x + 0.035, 1.12, z + 0.01]], 0.0105, 0.0085, [0.26, 0.17, 0.09], [0.32, 0.22, 0.12], 6); // tutore
        const P = []; for (let k = 0; k <= 6; k++) { const t = k / 6; P.push([x + Math.sin(t * 6 + y0) * 0.022 * s / 4, H * t, z + Math.cos(t * 6 + y0) * 0.022 * s / 4]); } g.stalk(P, 0.008, 0.004, [0.08, 0.13, 0.04], GR1, 5);
        if (s >= 2) for (const t of [0.35, 0.7]) g.ball(x + 0.022, H * t, z, 0.015, { sy: 0.4, n: 8, m: 4, c: [0.45, 0.35, 0.2] }); // legacci
        const n = Math.round([3, 7, 12, 16, 15][s] * (q < 1 ? 0.6 : 1));
        for (let k = 0; k < n; k++) { const t = 0.10 + k / n * 0.88, yw = y0 + k * 2.4, L = (0.10 + 0.17 * Math.sin(Math.min(1, t + 0.25) * Math.PI)) * Math.min(1, 0.4 + H), h = H * t, dx = Math.sin(yw), dz = Math.cos(yw), c0 = GR0, c1 = mixc(GR1, [0.12, 0.24, 0.04], r());
          g.leaf(x, h, z, yw, L, 0.003, 0.55, 0.9, GR0, GR1, 3, 0.1); for (const [u, sd, sc] of [[1, 0, 1.2], [0.75, 1.15, 1], [0.75, -1.15, 1], [0.45, 1.25, 0.8], [0.45, -1.25, 0.8]]) g.leaf(x + dx * L * u * 0.86, h + L * u * 0.36 - L * u * u * 0.20, z + dz * L * u * 0.86, yw + sd, L * 0.42 * sc, L * 0.13 * sc, 0.25, 1.1, c0, c1, q < 1 ? 2 : 4, 0.3); }
        if (s >= 3) for (let k = 0; k < (q < 1 ? 4 : 8); k++) { const t = 0.22 + (k / 8) * 0.62, yw = y0 + k * 2.1, d = 0.055 + r() * 0.045, red = s === 4 ? 0.65 + r() * 0.35 : r() * 0.25, rr = (s === 4 ? 0.030 : 0.021) * (0.85 + r() * 0.3), fx = x + Math.sin(yw) * d, fz = z + Math.cos(yw) * d, fy = H * t - 0.03, col = mixc([0.13, 0.24, 0.05], [0.68, 0.022, 0.010], red);
          g.ball(fx, fy, fz, rr, { sy: 0.88, n: q < 1 ? 7 : 12, m: q < 1 ? 5 : 8, c: col, c1: mixc(col, [0.55, 0.10, 0.02], 0.25), dent: 0.18 }); for (let m = 0; m < 5; m++) g.leaf(fx, fy + rr * 0.78, fz, m * 1.256, rr * 0.8, rr * 0.16, 0.15, 0.8, GR0, GR1, 2, 0.1); }
      }
    },
    zucca(g, s, r, q) {
      const n = Math.round([3, 6, 11, 15, 14][s] * (q < 1 ? 0.65 : 1)), W = [0.05, 0.11, 0.155, 0.175, 0.165][s], y0 = r() * TAU, ext = [0.05, 0.2, 0.36, 0.44, 0.45][s], old = s === 4 ? 0.25 : 0;
      // tralci che strisciano e foglie grandi tonde su un picciolo
      for (let k = 0; k < (s ? 4 : 1); k++) { const a = y0 + k * 1.57, P = []; for (let m = 0; m <= 5; m++) { const t = m / 5; P.push([Math.sin(a + Math.sin(t * 4) * 0.5) * ext * t, 0.06 + Math.sin(t * 9 + k) * 0.012 - Math.abs(Math.cos(a)) * 0.02, Math.cos(a + Math.sin(t * 4) * 0.5) * ext * t]); } g.stalk(P, 0.009, 0.004, [0.10, 0.16, 0.05], GR1, 5); }
      for (let k = 0; k < n; k++) {
        const yw = y0 + k * 2.4, d = ext * Math.sqrt((k + 0.6) / n), x = Math.sin(yw) * d, z = Math.cos(yw) * d, h = 0.08 + W * (0.7 + r() * 0.9), w = W * (0.75 + r() * 0.45), c0 = mixc([0.030, 0.085, 0.018], ST, old * r()), c1 = mixc([0.075, 0.18, 0.035], YL, old * r() * 1.4), tl = 0.25 + r() * 0.3;
        if (s === 4 && Math.hypot(x - 0.06, z) < 0.25 && h > 0.12) continue;
        g.stalk([[x * 0.8, 0.05, z * 0.8], [x, h, z]], 0.005, 0.004, GR1, GR1, 4);
        const m = q < 1 ? 7 : 15, c = g.v(x, h - w * 0.10, z, 0, 1, 0, c0, 0.9), rg = []; for (let i = 0; i <= m; i++) { const a = i / m * TAU, lob = 0.89 + 0.11 * Math.cos(a * 5) - (Math.abs(a - Math.PI) < 0.3 ? 0.45 : 0), rr = w * lob, dx = Math.sin(a + yw) * rr, dz = Math.cos(a + yw) * rr; rg.push(g.v(x + dx, h + 0.012 * Math.sin(a * 5) - Math.cos(a) * rr * tl, z + dz, Math.sin(a + yw) * 0.35, 0.9, Math.cos(a + yw) * 0.35, c1)); }
        for (let i = 0; i < m; i++) g.i.push(c, rg[i], rg[i + 1]);
      }
      if (s >= 2) { const R0 = [0, 0, 0.05, 0.115, 0.185][s], or = [0, 0, 0, 0.45, 1][s], c = mixc([0.09, 0.17, 0.04], [0.72, 0.185, 0.012], or), y = R0 * 0.72 + 0.04; g.ball(0.06, y, 0, R0, { sy: 0.78, n: q < 1 ? 20 : 40, m: q < 1 ? 8 : 14, c: mixc(c, [0.45, 0.10, 0.01], or * 0.3), c1: c, ribs: 10, dep: 0.13, dent: 0.32 }); g.stalk([[0.06, y + R0 * 0.50, 0], [0.065, y + R0 * 0.85, 0.01], [0.09, y + R0 * 1.02, 0.03]], R0 * 0.13, R0 * 0.08, [0.13, 0.15, 0.05], [0.20, 0.19, 0.08], 6); }
    },
  };
  /* quello che si raccoglie: gli stessi colori, per la mano, le icone e gli oggetti a terra */
  const LOOSE = {
    grano(g) { const r = rnd(5); for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 0.022, x = Math.cos(a) * d, z = Math.sin(a) * d, tx = Math.cos(a) * d * 2.8, tz = Math.sin(a) * d * 2.8, h = 0.24 + r() * 0.05; g.stalk([[-tx * 0.8, -0.10, -tz * 0.8], [x * 0.4, 0.06, z * 0.4], [tx, h, tz]], 0.0024, 0.0018, ST, YL, 4); for (let k = 0; k < 11; k++) { const t = k / 11; g.leaf(tx * (1 + t * 0.35), h + t * 0.085, tz * (1 + t * 0.35), a + (k % 2 ? 1.57 : -1.57), 0.021, 0.0055, 1.0, 0.2, [0.50, 0.33, 0.09], [0.68, 0.49, 0.16], 2, 0.7); g.leaf(tx * (1 + t * 0.35), h + t * 0.085, tz * (1 + t * 0.35), a + (k % 2 ? 1.2 : -1.2), 0.06, 0.0008, 1.25, 0.2, YL, YL, 2, 0); } } g.ball(0, 0.055, 0, 0.026, { sy: 0.35, n: 14, m: 5, c: [0.42, 0.28, 0.09] }); },
    mais(g) { g.ball(0, 0.10, 0, 0.030, { sy: 3.7, n: 52, m: 60, c: [0.84, 0.48, 0.05], c1: [0.95, 0.62, 0.10], ribs: 26, dep: 0.12, f: (t) => Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.94)) ** 0.42 * (0.96 + 0.04 * Math.sin(t * 150)) }); for (let k = 0; k < 9; k++) g.leaf(0, -0.015, 0, k * 0.7, 0.17 + (k % 3) * 0.02, 0.026, 1.25, k % 2 ? 1.9 : 0.8, GR1, mixc(GR1, YL, 0.45), 6, 0.6); g.stalk([[0, -0.05, 0], [0, 0.0, 0]], 0.010, 0.013, GR1, GR1, 8); },
    carota(g) { g.ball(0, 0.02, 0, 0.026, { sy: 4.0, n: 16, m: 22, c: [0.62, 0.13, 0.012], c1: [0.86, 0.23, 0.02], f: (t) => (t < 0.10 ? Math.sin(t / 0.10 * Math.PI / 2) * 0.95 : 0.95 * (1 - (t - 0.10) / 0.92) ** 0.8 + Math.sin(t * 55) * 0.018) }); const r = rnd(8); for (let k = 0; k < 9; k++) { const yw = k * 2.4, L = 0.15 + r() * 0.05; g.leaf(0, 0.118, 0, yw, L, 0.0032, 1.35 - r() * 0.3, 0.5, [0.12, 0.2, 0.04], GR1, 5, 0.1); for (let m = 2; m < 7; m++) for (const s of [1.2, -1.2]) g.leaf(Math.sin(yw) * L * m * 0.045, 0.118 + L * m * 0.13, Math.cos(yw) * L * m * 0.045, yw + s, 0.030, 0.0060, 0.6, 0.6, GR0, GR1, 2, 0.3); } },
    patata(g) { g.ball(0, 0.05, 0, 0.048, { sy: 0.80, n: 20, m: 14, c: [0.36, 0.22, 0.085], c1: [0.52, 0.35, 0.16], f: (t) => Math.sin(t * Math.PI) * (1 + 0.08 * Math.sin(t * 9)), tx: 0.35 }); g.ball(0.055, 0.035, 0.03, 0.036, { sy: 0.85, n: 16, m: 10, c: [0.34, 0.2, 0.08], c1: [0.48, 0.31, 0.14], tx: -0.3 }); const r = rnd(4); for (let k = 0; k < 7; k++) { const a = r() * TAU, u = r() * 1.4 - 0.4; g.ball(Math.cos(a) * 0.046 * Math.cos(u), 0.05 + Math.sin(u) * 0.036, Math.sin(a) * 0.046 * Math.cos(u), 0.0045, { sy: 0.7, n: 6, m: 4, c: [0.20, 0.12, 0.05] }); } },
    pomodoro(g) { g.ball(0, 0.05, 0, 0.052, { sy: 0.84, n: 24, m: 16, c: [0.50, 0.014, 0.008], c1: [0.72, 0.035, 0.012], ribs: 5, dep: 0.035, dent: 0.20 }); for (let m = 0; m < 6; m++) g.leaf(0, 0.086, 0, m * 1.047, 0.045, 0.0085, 0.30, 1.2, GR0, GR1, 4, 0.2); g.stalk([[0, 0.084, 0], [0.004, 0.104, 0.002]], 0.004, 0.0035, GR0, GR1, 6); },
    zucca(g) { g.ball(0, 0.06, 0, 0.085, { sy: 0.78, n: 50, m: 18, c: [0.50, 0.11, 0.01], c1: [0.78, 0.21, 0.015], ribs: 10, dep: 0.13, dent: 0.32 }); g.stalk([[0, 0.10, 0], [0.004, 0.135, 0.004], [0.022, 0.155, 0.012]], 0.012, 0.008, [0.13, 0.15, 0.05], [0.22, 0.20, 0.08], 7); },
    patata_cotta(g) { g.ball(0, 0.05, 0, 0.050, { sy: 0.80, n: 20, m: 14, c: [0.22, 0.10, 0.03], c1: [0.36, 0.19, 0.06], tx: 0.35 }); g.ball(0.012, 0.078, 0, 0.030, { sy: 0.55, n: 14, m: 8, c: [0.85, 0.62, 0.22], c1: [0.92, 0.72, 0.32], tx: 0.5 }); },
    mais_cotto(g) { g.ball(0, 0.10, 0, 0.032, { sy: 3.6, n: 52, m: 60, c: [0.55, 0.24, 0.03], c1: [0.78, 0.40, 0.05], ribs: 26, dep: 0.12, f: (t) => Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.94)) ** 0.42 * (0.96 + 0.04 * Math.sin(t * 150)) }); g.stalk([[0, -0.10, 0], [0, 0.0, 0]], 0.006, 0.006, [0.3, 0.2, 0.1], [0.35, 0.24, 0.12], 7); },
    zuppa(g) { const w0 = [0.20, 0.11, 0.05], w1 = [0.34, 0.20, 0.10]; g.ball(0, 0.085, 0, 0.095, { sy: 0.75, n: 28, m: 14, c: w0, c1: w1, f: (t) => (t < 0.5 ? 1 : Math.sin(t * Math.PI)), }); const c = g.v(0, 0.150, 0, 0, 1, 0, [0.50, 0.13, 0.025]), rg = []; for (let i = 0; i <= 28; i++) rg.push(g.v(Math.cos(i / 28 * TAU) * 0.088, 0.150, Math.sin(i / 28 * TAU) * 0.088, 0, 1, 0, [0.42, 0.10, 0.02])); for (let i = 0; i < 28; i++) g.i.push(c, rg[i + 1], rg[i]); const r = rnd(3); for (let k = 0; k < 14; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.07; g.ball(Math.cos(a) * d, 0.152, Math.sin(a) * d, 0.011, { sy: 0.6, n: 7, m: 4, c: k % 3 ? (k % 2 ? [0.78, 0.22, 0.02] : [0.70, 0.55, 0.22]) : [0.10, 0.24, 0.05] }); } },
  };
  const seedHeap = (g, c0, c1, w, h, n) => { const r = rnd(9); for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.055, y = 0.03 + (1 - d / 0.055) * 0.025 * r() * 2, c = mixc(c0, c1, r()); g.ball(Math.cos(a) * d, y, Math.sin(a) * d, w, { sy: h, n: 7, m: 5, c, tx: (r() - 0.5) * 1.6, tz: (r() - 0.5) * 1.6 }); } };
  LOOSE.semi_grano = (g) => seedHeap(g, [0.42, 0.26, 0.09], [0.60, 0.42, 0.17], 0.0062, 1.7, 70); LOOSE.semi_mais = (g) => seedHeap(g, [0.80, 0.42, 0.04], [0.92, 0.62, 0.12], 0.0095, 0.9, 42);
  LOOSE.semi_pomodoro = (g) => seedHeap(g, [0.52, 0.38, 0.20], [0.68, 0.54, 0.32], 0.0062, 0.6, 70); LOOSE.semi_zucca = (g) => seedHeap(g, [0.72, 0.62, 0.42], [0.85, 0.78, 0.60], 0.0115, 0.45, 34);
  let mLeaf = null, mLoose = null; const loose = {};
  function mats() {
    if (mLeaf) return; mLeaf = G.patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62 }), { key: 'campi', backShade: true });
    // la pianta si fa ombra da sola senza puntini: la profondità nella mappa delle ombre è spinta un poco indietro
    C.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 });
    mLoose = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.48 });
  }
  C.has = (id) => !!LOOSE[id];
  C.mesh = function (id) { mats(); if (!loose[id]) { const g = new Geo(); LOOSE[id](g); loose[id] = g.build(); } return new THREE.Mesh(loose[id], mLoose); };
  const cache = {};
  C.cropGeo = function (k, s, v, lo) { const key = k + s + v + (lo ? 'l' : ''); if (!cache[key]) { const g = new Geo(); DRAW[k](g, s, rnd(977 * s + 31 * v + k.length * 7919 + k.charCodeAt(0)), lo ? 0.42 : 1); cache[key] = g.build(); } return cache[key]; };

  /* ================= DISEGNO NEL MONDO ================= */
  const VILL = new Map(); // campi dei villaggi: sempre maturi, da guardare
  C.village = function (id, x, z, seed) {
    if (VILL.has(id)) return; const l = [], r = rnd(seed), x0 = Math.floor(x) - 4, z0 = Math.floor(z) - 3, kind = r() < 0.5 ? ['grano'] : ['mais', 'zucca', 'pomodoro', 'carota', 'patata', 'grano'];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) { const X = x0 + i + 0.5, Z = z0 + j + 0.5, h = G.World.groundAt(X, Z); if (h < 1) continue; const k = kind[(kind.length > 1 ? j : 0) % kind.length]; l.push({ t: 'campo', vill: 1, x: X, z: Z, y: h, cook: { k, g: k === 'grano' ? 1 : r() < 0.7 ? 1 : 0.8, t: 0, w: 0 } }); }
    VILL.set(id, l); C.dirty = true; if (G.Prato) G.Prato.refresh();
  };
  C.villPlots = VILL;
  const all = function* () { for (const p of G.Build.pieces) if (p.t === 'campo') yield p; for (const l of VILL.values()) yield* l; };
  C.all = all;
  const stage = (g) => (g >= 1 ? 4 : Math.min(3, g * 4 | 0));
  let soil = null, soilMat = null; const inst = new Map(); const NX = 6, NZ = 16;
  function soilMaterial() {
    const A = G.ACG && G.ACG.on, base = A ? 'assets/acg/' + (G.ACG.res === 2048 ? '2k' : '1k') + '/t_dirt' : 'assets/dirt', L = new THREE.TextureLoader(), tx = (u, s) => { const t = L.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = G.maxAniso || 4; if (s) t.encoding = THREE.sRGBEncoding; return t; };
    // più è scura (bagnata) più la terra è liscia e lucida
    const m = G.patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: tx(base + '.jpg', 1), normalMap: tx(base + '_n.jpg'), normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.96 }), { key: 'zolle' }), o = m.onBeforeCompile;
    m.onBeforeCompile = (sh, R0) => { o(sh, R0); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(0.62, 1.0, smoothstep(0.40, 1.30, vColor.r));'); }; return m;
  }
  const ridge = (z) => 0.052 - 0.046 * Math.cos(z * Math.PI * 4); // due porche per zolla, a z = ±0,25
  function hts(p) { if (p._h) return p._h; const h = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) h.push(G.World.groundAt(p.x - 0.5 + i / 4, p.z - 0.5 + j / 4)); return (p._h = h); }
  function hAt(h, u, v) { const x = Math.min(3.999, u * 4), y = Math.min(3.999, v * 4), i = x | 0, j = y | 0, a = x - i, b = y - j; return (h[j * 5 + i] * (1 - a) + h[j * 5 + i + 1] * a) * (1 - b) + (h[j * 5 + 5 + i] * (1 - a) + h[j * 5 + 6 + i] * a) * b; }
  function rebuild(cam) {
    mats(); C.dirty = false; const RD = G.lowQ() ? 55 : 95, near = [], map = new Map(), lot = new Map();
    for (const p of all()) { const d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d < RD) { near.push([p, d]); map.set(Math.floor(p.x) + ',' + Math.floor(p.z), p); } }
    // terra: una sola mesh con tutte le zolle vicine; i bordi liberi scendono nel terreno
    const pos = [], col = [], uv = [], idx = [], wetOf = new Map(); for (const [p] of near) wetOf.set(p, C.wet(p) ? 1 : 0);
    for (const [p] of near) {
      const gx = Math.floor(p.x), gz = Math.floor(p.z), N = (a, b) => map.get(gx + a + ',' + (gz + b)), h = hts(p), L = N(-1, 0), Rr = N(1, 0), U = N(0, -1), D = N(0, 1), w0 = wetOf.get(p), b = pos.length / 3, nx = NX + 2, nz = NZ + 2, wv = (q) => (q ? (w0 + wetOf.get(q)) / 2 : w0);
      for (let j = -1; j <= NZ + 1; j++) for (let i = -1; i <= NX + 1; i++) {
        const u = G.clamp(i / NX, 0, 1), v = G.clamp(j / NZ, 0, 1), out = (i < 0 && !L) || (i > NX && !Rr) || (j < 0 && !U) || (j > NZ && !D), X = gx + u, Z = gz + v, n = G.hash2(Math.round(X * 48), Math.round(Z * 48), 5), n2 = G.hash2(Math.round(X * 12), Math.round(Z * 12), 6);
        const taper = (L ? 1 : G.smooth(0, 0.16, u)) * (Rr ? 1 : G.smooth(0, 0.16, 1 - u));
        const y = hAt(h, u, v) + 0.012 + ridge(v - 0.5) * (0.35 + 0.65 * taper) + (n - 0.5) * 0.020 + (n2 - 0.5) * 0.018 - (out ? 0.16 : 0), wv2 = u < 0.01 ? wv(L) : u > 0.99 ? wv(Rr) : v < 0.01 ? wv(U) : v > 0.99 ? wv(D) : w0;
        pos.push(X + (out ? (i < 0 ? -0.05 : i > NX ? 0.05 : 0) : 0), y, Z + (out ? (j < 0 ? -0.05 : j > NZ ? 0.05 : 0) : 0)); uv.push(X / 1.7, Z / 1.7); const low = 0.72 + 0.28 * G.smooth(0, 0.09, ridge(v - 0.5)), k = (0.86 + n * 0.22) * low; col.push((1.50 - wv2 * 1.12) * k, (1.46 - wv2 * 1.13) * k, (1.36 - wv2 * 1.07) * k);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    }
    if (soil) { soil.geometry.dispose(); G.scene.remove(soil); soil = null; }
    if (near.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); soil = new THREE.Mesh(g, soilMat || (soilMat = soilMaterial())); soil.receiveShadow = true; soil.castShadow = false; G.scene.add(soil); }
    // piante: copie per coltura, stadio e variante; lontano una versione leggera
    for (const [p, d] of near) { const c = p.cook; if (!c.k || !DRAW[c.k]) continue; const g = C.grow(p), s = stage(g), v = (G.hash2(Math.floor(p.x), Math.floor(p.z), 7) * 3) | 0, lo = d > (G.lowQ() ? 9 : 26) ? 1 : 0, key = c.k + s + v + lo; if (!lot.has(key)) lot.set(key, [c.k, s, v, lo, []]); lot.get(key)[4].push([p, s === 4 ? 1 : 0.86 + 0.22 * (g * 4 - s)]); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(), po = new V3();
    for (const [k, im] of inst) if (!lot.has(k)) im.visible = false;
    for (const [k, [kind, s, v, lo, L]] of lot) {
      let im = inst.get(k); if (!im || im.instanceMatrix.count < L.length) { if (im) { G.scene.remove(im); im.dispose(); } im = new THREE.InstancedMesh(C.cropGeo(kind, s, v, lo), mLeaf, Math.ceil(L.length * 1.5) + 8); im.frustumCulled = false; im.castShadow = !lo; im.customDepthMaterial = C.depth; im.receiveShadow = true; im.matrixAutoUpdate = false; G.scene.add(im); inst.set(k, im); }
      L.forEach(([p, z], i) => { const r = G.hash2(Math.floor(p.x), Math.floor(p.z), 8), h = hts(p); q.setFromAxisAngle(UP, r < 0.5 ? 0 : Math.PI); sc.set(1, z * (0.93 + r * 0.14), 1); po.set(p.x, h[12] + 0.075, p.z); m.compose(po, q, sc); im.setMatrixAt(i, m); });
      im.count = L.length; im.instanceMatrix.needsUpdate = true; im.visible = true;
    }
  }
  C.clear = function () { VILL.clear(); C.dirty = true; if (soil) { G.scene.remove(soil); soil.geometry.dispose(); soil = null; } for (const im of inst.values()) im.visible = false; };

  let tk = 0, lx = 1e9, lz = 1e9;
  C.update = function (dt, P) {
    const cam = G.camera.position;
    if ((tk -= dt) <= 0) {
      tk = 1; const host = !(G.Net && G.Net.on && !G.Net.isHost), rm = [];
      for (const p of all()) {
        const g = C.grow(p), sig = p.cook.k + stage(g) + (C.wet(p) ? 'b' : 'a'); if (sig !== p._sig) { p._sig = sig; C.dirty = true; }
        if (p.vill) continue; const top = !p.cook.k ? 0.14 : 0.16 + g * ({ mais: 1.7, pomodoro: 1.0, grano: 0.85 }[p.cook.k] || 0.35); p.pick.y1 = p.y + top;
        if (!host) continue;
        // pioggia: bagna le zolle scoperte; terra vuota e asciutta: dopo un po' torna prato
        if (!C.irrigated(p) && G.Climate && p.cook.w < G.time + 0.2 && G.Climate.localAt(p.x, p.z, _l).rain > 0.3) { settle(p); p.cook.w = +(G.time + 0.45).toFixed(4); send(p); }
        if (!p.cook.k && !C.wet(p) && G.time > Math.max(p.cook.w, p.cook.t) + 0.9) rm.push(p);
        else if (Math.hypot(p.x - cam.x, p.z - cam.z) < 30 && G.Dig && G.Dig.ground(p.x, p.z, p.y + 0.6) < p.y - 0.45) rm.push(p);
      }
      for (const p of rm) remove(p);
    }
    if (C.dirty || Math.hypot(cam.x - lx, cam.z - lz) > 7) { if (C.dirty || soil || [...inst.values()].some((i) => i.visible) || near1(cam)) { lx = cam.x; lz = cam.z; rebuild(cam); } else { lx = cam.x; lz = cam.z; } }
  };
  const _l = {}; function near1(c) { for (const p of all()) if (Math.hypot(p.x - c.x, p.z - c.z) < 100) return true; return false; }
})();
