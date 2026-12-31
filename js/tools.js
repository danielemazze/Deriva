'use strict';
/* ==========================================================
   Attrezzi dettagliati (vista in prima persona e in mano
   agli altri giocatori). Ascia, piccone, zappa, pala, coltelli,
   spade e lancia sono forme continue con materiali fotografati
   ========================================================== */
(function () {
  const G = globalThis.G;
  const T = (G.Tools = {});
  const V3 = THREE.Vector3;
  let MATS = null;

  function mats() {
    if (MATS) return MATS;
    const TX = G.TEX;
    const rep = (t, x, y) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); return c; };
    MATS = {
      wood: new THREE.MeshStandardMaterial({ map: rep(TX.woodGrainT.map, 1, 3), normalMap: rep(TX.woodGrainT.normal, 1, 3), roughness: 0.62, color: 0xd8c2a4 }),
      woodDark: new THREE.MeshStandardMaterial({ map: rep(TX.woodGrainT.map, 1, 2), normalMap: rep(TX.woodGrainT.normal, 1, 2), roughness: 0.7, color: 0x8a6a4a }),
      flint: new THREE.MeshStandardMaterial({ map: rep(TX.flintT.map, 0.6, 0.6), normalMap: rep(TX.flintT.normal, 0.6, 0.6), normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.38, metalness: 0.02, color: 0xd6cfc4 }),
      stone: new THREE.MeshStandardMaterial({ map: rep(TX.rockT.map, 0.8, 0.8), normalMap: rep(TX.rockT.normal, 0.8, 0.8), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.8, color: 0xf0ebe2 }),
      rope: new THREE.MeshStandardMaterial({ map: rep(TX.ropeT.map, 6, 1), normalMap: rep(TX.ropeT.normal, 6, 1), normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.95 }),
      leather: new THREE.MeshStandardMaterial(G.ACG && G.ACG.on && G.ACG.tex.leather ? G.ACG.mat('leather', { color: 0xb08868, roughness: 1 }, [2, 2]) : { color: 0x5a3720, roughness: 0.55, normalMap: rep(TX.woolT.normal, 3, 3), normalScale: new THREE.Vector2(0.3, 0.3) }),
      cloth: new THREE.MeshStandardMaterial(G.ACG && G.ACG.on && G.ACG.tex.fabric ? G.ACG.mat('fabric', { color: 0x8a6a4c, roughness: 1 }, [3, 3]) : { color: 0x3a2a1c, roughness: 1, normalMap: rep(TX.clothT.normal, 3, 3), normalScale: new THREE.Vector2(1.5, 1.5) }),
      cork: new THREE.MeshStandardMaterial(G.ACG && G.ACG.on && G.ACG.tex.cork ? G.ACG.mat('cork', { roughness: 1 }, [1, 2]) : { color: 0xb08a5a, roughness: 0.9, normalMap: rep(TX.sandT.normal, 2, 4) }),
      paper: new THREE.MeshStandardMaterial(G.ACG && G.ACG.on && G.ACG.tex.paper ? G.ACG.mat('paper', { color: 0xfff4e0, roughness: 1 }) : { color: 0xe9dcbc, roughness: 0.9 }),
      cover: new THREE.MeshStandardMaterial(G.ACG && G.ACG.on && G.ACG.tex.leather ? G.ACG.mat('leather', { color: 0xa04a30, roughness: 1 }) : { color: 0x5e2617, roughness: 0.5, normalMap: rep(TX.woolT.normal, 2, 2), normalScale: new THREE.Vector2(0.25, 0.25) }),
      brass: new THREE.MeshStandardMaterial({ color: 0xc9a25e, roughness: 0.35, metalness: 0.85 }),
      line: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.4 }),
    };
    return MATS;
  }

  /* manico rastremato e leggermente curvo */
  function handle(len, r0, r1, bend) {
    const pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new V3(Math.sin(t * Math.PI) * (bend || 0), t * len - 0.06, 0)); }
    const geo = G.MODELS.trunk(pts, r0, r1, 14, 1, null, 24);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mats().wood);
  }
  /* legatura: corda avvolta a elica */
  function lashing(rIn, h, turns, y, opts) {
    const pts = [];
    const n = turns * 16;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * turns * Math.PI * 2;
      const r = rIn + (opts && opts.bulge ? Math.sin(t * Math.PI) * opts.bulge : 0);
      pts.push(new V3(Math.cos(a) * r * (opts && opts.sx || 1), y + t * h, Math.sin(a) * r * (opts && opts.sz || 1)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, n * 2, (opts && opts.thick) || 0.0055, 6, false), (opts && opts.mat) || mats().rope);
  }
  /* ================= FORME VERE (1.28) =================
     loft: una forma continua attraverso sezioni (centro, due semiassi, spigolo).
     Con questo si fanno manici ovali, teste forgiate, lame con la smussatura, picconi e zappe. */
  function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const nz = (x, y, z) => { const f = (a, b, c) => { const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); }; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, s = (t) => t * t * (3 - 2 * t), L = G.lerp, a = s(u), b = s(v), c = s(w); return L(L(L(f(X, Y, Z), f(X + 1, Y, Z), a), L(f(X, Y + 1, Z), f(X + 1, Y + 1, Z), a), b), L(L(f(X, Y, Z + 1), f(X + 1, Y, Z + 1), a), L(f(X, Y + 1, Z + 1), f(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1; };
  function loft(sec, o) {
    o = o || {}; const n = o.n || 20, pos = [], uv = [], col = [], idx = [], us = o.uv || [4, 4]; let len = 0; const prev = new V3(), c = new V3(), q = new V3();
    const S = []; // sezioni infittite con una curva morbida
    const m = o.steps || 1, g = (k, f) => sec[Math.max(0, Math.min(sec.length - 1, k))][f];
    const cr = (a, b, c2, d, t) => 0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t * t * t);
    for (let k = 0; k < sec.length - 1; k++) for (let j = 0; j < m; j++) { const t = j / m, r = {}; for (const f of ['p', 'u', 'v', 'c']) { if (!sec[k][f]) continue; r[f] = [0, 1, 2].map((e) => (o.linear ? G.lerp(g(k, f)[e], g(k + 1, f)[e], t) : cr(g(k - 1, f)[e], g(k, f)[e], g(k + 1, f)[e], g(k + 2, f)[e], t))); } r.e = G.lerp(sec[k].e || 2, sec[k + 1].e || 2, t); S.push(r); }
    S.push(sec[sec.length - 1]);
    S.forEach((r, k) => {
      c.set(r.p[0], r.p[1], r.p[2]); if (k) len += c.distanceTo(prev); prev.copy(c);
      const ex = 2 / (r.e || 2), per = (Math.hypot(...r.u) + Math.hypot(...r.v)) * 2;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), x = Math.sign(ca) * Math.abs(ca) ** ex, y = Math.sign(sa) * Math.abs(sa) ** ex;
        q.set(r.p[0] + r.u[0] * x + r.v[0] * y, r.p[1] + r.u[1] * x + r.v[1] * y, r.p[2] + r.u[2] * x + r.v[2] * y);
        if (o.rough) { const w = nz(q.x * o.rf, q.y * o.rf, q.z * o.rf) * o.rough + nz(q.x * o.rf * 2.7, q.y * o.rf * 2.7, q.z * o.rf * 2.7) * o.rough * 0.45; const dx = q.x - c.x, dy = q.y - c.y, dz = q.z - c.z, l = Math.hypot(dx, dy, dz) || 1; q.x += dx / l * w; q.y += dy / l * w; q.z += dz / l * w; }
        pos.push(q.x, q.y, q.z); { const U = (i / n) * per * us[0], W = len * us[1]; o.grain ? uv.push(W, U) : uv.push(U, W); }
        const cc = r.c || [1, 1, 1]; col.push(cc[0], cc[1], cc[2]);
      }
    });
    const w = n + 1, rows = S.length;
    for (let k = 0; k < rows - 1; k++) for (let i = 0; i < n; i++) { const a = k * w + i, b = a + 1, d = a + w, e = d + 1; idx.push(a, b, d, b, e, d); }
    // tappi alle estremità
    for (const [k, fl] of [[0, 1], [rows - 1, 0]]) { const b = pos.length / 3, r = S[k], cc = r.c || [1, 1, 1]; pos.push(...r.p); uv.push(0.5, 0.5); col.push(...cc); for (let i = 0; i <= n; i++) { const a = k * w + i; pos.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]); uv.push(0.5 + (pos[a * 3] - r.p[0]) * us[0], 0.5 + (pos[a * 3 + 2] - r.p[2]) * us[0]); col.push(...cc); } for (let i = 0; i < n; i++) fl ? idx.push(b, b + i + 2, b + i + 1) : idx.push(b, b + i + 1, b + i + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    // la cucitura delle normali non si deve vedere; l'orientamento si corregge se la forma risulta rovesciata
    const N = geo.attributes.normal; for (let k = 0; k < rows; k++) { const a = k * w, b = a + n; q.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); }
    { const k = (rows >> 1) * w, r = S[rows >> 1]; if ((pos[k * 3] - r.p[0]) * N.getX(k) + (pos[k * 3 + 1] - r.p[1]) * N.getY(k) + (pos[k * 3 + 2] - r.p[2]) * N.getZ(k) < 0) { const I = geo.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } }
    return geo;
  }
  T.loft = loft;
  // manico: ovale, un po' curvo, più grosso dove si impugna; il legno è scurito dalle mani
  function haft(len, r, o) {
    o = o || {}; const sec = [], n = 14, b = o.bend || 0, y0 = o.y0 === undefined ? -0.1 : o.y0, R = rng(o.seed || 3);
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = y0 + t * (len - y0), grip = Math.exp(-(((t - 0.16) / 0.13) ** 2)), knob = Math.exp(-(((t - 0.03) / 0.04) ** 2)) - (i === 0 ? 0.9 : 0), top = G.smooth(0.72, 0.95, t);
      let k = r * (0.90 + grip * 0.10 + knob * (o.knob || 0.28) + top * (o.top || 0.08)); if (o.wild) k *= 1 + (R() - 0.5) * 0.10;
      const dirt = 1 - grip * 0.30 - top * 0.12 - (i === 0 ? 0.1 : 0), v = o.wild ? 0.9 + R() * 0.2 : 1;
      sec.push({ p: [Math.sin(t * Math.PI * (o.waves || 1)) * b * 0.4, y, Math.sin(t * Math.PI * (o.waves || 1)) * b], u: [k * 0.84, 0, 0], v: [0, 0, k * 1.14], e: 2.2, c: [dirt * v, dirt * v * 0.98, dirt * v * 0.95] });
    }
    return new THREE.Mesh(loft(sec, { n: 18, steps: 3, grain: true, uv: [5, 2.2], rough: o.wild ? 0.0016 : 0, rf: 55 }), o.mat || mats().haft);
  }
  // pietra scheggiata: contorno chiuso, spessore a lente e cavità lasciate dai colpi, col filo tagliente e dentellato
  function knap(outline, thick, o) {
    o = o || {}; const seg = o.seg || 84, rings = o.rings || 15, R = rng(o.seed || 1), cv = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new V3(x, y, 0)), true, 'catmullrom', 0.35), P = cv.getSpacedPoints(seg); P.pop();
    let cx = 0, cy = 0; for (const p of P) { cx += p.x / seg; cy += p.y / seg; } if (o.c) [cx, cy] = o.c;
    const size = Math.max(...P.map((p) => Math.hypot(p.x - cx, p.y - cy)));
    for (let i = 0; i < seg; i++) { const d = (R() - 0.5) * size * 0.035; const p = P[i], l = Math.hypot(p.x - cx, p.y - cy); p.x += (p.x - cx) / l * d; p.y += (p.y - cy) / l * d; }
    const pos = [], uv = [], col = [], idx = [];
    for (const side of [1, -1]) {
      const sc = []; for (let i = 0; i < (o.scars || 34); i++) { const p = P[(R() * seg) | 0], k = 0.42 + R() * 0.55; sc.push([cx + (p.x - cx) * k, cy + (p.y - cy) * k, size * (0.16 + R() * 0.22), 0.25 + R() * 0.45]); }
      const b0 = pos.length / 3;
      for (let r = 0; r <= rings; r++) for (let i = 0; i <= seg; i++) {
        const p = P[i % seg], k = r / rings, x = cx + (p.x - cx) * k, y = cy + (p.y - cy) * k, d = 1 - k;
        let z = thick * Math.sin(Math.min(1, d * 1.35) * Math.PI / 2) ** 0.8, cut = 0; for (const [sx, sy, sr, sd] of sc) { const q = Math.hypot(x - sx, y - sy) / sr; if (q < 1) cut = Math.max(cut, sd * (1 - q * q)); }
        z *= 1 - cut * 0.62; pos.push(x, y, side * Math.max(0.0004, z)); uv.push(x * 1.6 + (side > 0 ? 0 : 0.4), y * 1.6);
        const e = 0.80 + 0.28 * k ** 3 - cut * 0.12; col.push(e, e, e);
      }
      const w = seg + 1; for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) { const a = b0 + r * w + i, b = a + 1, c = a + w, d = c + 1; side > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    // un po' sfaccettata: normali miste tra lisce e piatte
    g.computeVertexNormals(); const sm = g.attributes.normal.clone(); sm.needsUpdate = false; g = g.toNonIndexed(); const N0 = []; for (const i of idx) N0.push(sm.getX(i), sm.getY(i), sm.getZ(i)); g.computeVertexNormals(); const N = g.attributes.normal; const q = new V3(); for (let i = 0; i < N.count; i++) { q.set(N.getX(i) * 0.6 + N0[i * 3] * 0.4, N.getY(i) * 0.6 + N0[i * 3 + 1] * 0.4, N.getZ(i) * 0.6 + N0[i * 3 + 2] * 0.4).normalize(); N.setXYZ(i, q.x, q.y, q.z); }
    return g;
  }
  T.knap = knap;
  // legatura vera: spire strette, due incroci davanti e dietro e il capo infilato
  function bind(rx, rz, y0, y1, o) {
    o = o || {}; const th = o.thick || 0.0042, turns = Math.max(3, Math.round((y1 - y0) / (th * 1.75))), pts = [], n = turns * 14, R = rng(o.seed || 5);
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2, j = 1 + (nz(t * 9, turns, 1) * 0.03); pts.push(new V3(Math.cos(a) * (rx + th * 0.6) * j, y0 + t * (y1 - y0), Math.sin(a) * (rz + th * 0.6) * j)); }
    const L = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, th, 7, false)];
    if (o.cross) for (const s of [1, -1]) for (const k of [0, 1]) { const q = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI * 2 + k * 0.5; q.push(new V3(Math.cos(a) * (rx + th * 2.2), (y0 + y1) / 2 + s * Math.cos(a + Math.PI / 2) * o.cross + k * th * 2, Math.sin(a) * (rz + th * 2.2))); } L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, true), 46, th, 7, true)); }
    const g = new THREE.Group(); for (const x of L) { const c = x.attributes.position.count, a = new Float32Array(c * 3).fill(1); x.setAttribute('color', new THREE.BufferAttribute(a, 3)); const u = x.attributes.uv; for (let i = 0; i < c; i++) u.setXY(i, u.getX(i) * turns * 3, u.getY(i)); g.add(new THREE.Mesh(x, o.mat || mats().rope)); }
    return g;
  }
  // luce riflessa per i metalli e l'ossidiana: un cielo, un orizzonte e una terra finti, sfocati (il gioco non ha una mappa d'ambiente)
  let env = null;
  function envMap() {
    if (env || !G.renderer) return env; const sc = new THREE.Scene(), c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
    for (const [t, k] of [[0, '#7fa6cf'], [0.38, '#cfe0ec'], [0.49, '#f4efe2'], [0.52, '#6b6a55'], [0.7, '#4a4634'], [1, '#2c281e']]) g.addColorStop(t, k); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    x.fillStyle = 'rgba(255,250,235,.95)'; x.beginPath(); x.ellipse(70, 34, 16, 10, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(40,52,30,.8)'; for (let i = 0; i < 16; i++) x.fillRect(i * 17, 56 - (i * 7 % 11), 10, 12);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = THREE.sRGBEncoding; const p = new THREE.PMREMGenerator(G.renderer); env = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return env;
  }
  // il riflesso segue la luce del giorno (di notte quasi si spegne)
  T.light = function () { if (!MATS || !G.sky) return; const k = 0.06 + (G.sky.day === undefined ? 1 : G.sky.day) * 0.95 * (1 - (G.Climate && G.Climate.cur ? G.smooth(0.5, 1, G.Climate.cur.cloud) * 0.4 : 0)); for (const m of T.shiny) m.envMapIntensity = m.userData.env * k; };
  T.shiny = [];
  function shiny(p, k) { const er = p.edgeRough || 0.2; p = Object.assign({ vertexColors: true, envMap: envMap() }, p); delete p.edgeRough; const m = new THREE.MeshStandardMaterial(p); m.userData.env = k; T.shiny.push(m);
    // dove il metallo è lucidato dall'uso (colore chiaro nei vertici) è anche più liscio
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, ' + er.toFixed(2) + ', smoothstep(0.80, 1.05, vColor.g));'); }; return m; }
  function newMats() {
    const M = mats(); if (M.haft) return M; const A = G.ACG && G.ACG.on ? G.ACG.tex : {}, W = A.woodGrain, cl = (t, x, y) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); return c; };
    const wood = (color, rough) => new THREE.MeshStandardMaterial({ vertexColors: true, map: W ? cl(W.map, 1, 1) : M.wood.map, normalMap: W ? cl(W.normal, 1, 1) : M.wood.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: W ? cl(W.rough, 1, 1) : null, roughness: rough, color });
    M.haft = wood(0xd2ab7c, W ? 0.95 : 0.6); M.haftDark = wood(0x9a7048, W ? 0.9 : 0.6); M.haftRaw = wood(0xc9b08e, 1);
    M.headWood = wood(0xb98a58, 0.95);
    const K = A.rock; M.flint2 = shiny({ map: K ? cl(K.map, 2.2, 2.2) : M.stone.map, normalMap: K ? cl(K.normal, 2.2, 2.2) : null, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.50, color: K ? new THREE.Color(1.9, 1.72, 1.5) : 0xe0d8cc, metalness: 0, edgeRough: 0.38 }, 0.5);
    M.stone2 = new THREE.MeshStandardMaterial({ vertexColors: true, map: K ? cl(K.map, 1, 1) : M.stone.map, normalMap: K ? cl(K.normal, 1, 1) : M.stone.normalMap, normalScale: new THREE.Vector2(1, 1), roughness: 0.85, color: K ? new THREE.Color(1.55, 1.45, 1.3) : 0xf0ebe2 });
    M.obsidian = shiny({ color: 0x040406, roughness: 0.10, metalness: 0.0, edgeRough: 0.06 }, 1.5);
    const I = A.iron; M.iron2 = shiny({ color: 0xb9bcc0, map: I ? cl(I.map, 1, 1) : null, normalMap: I ? cl(I.normal, 1, 1) : null, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.46, metalness: 0.92, edgeRough: 0.17 }, 1.15);
    M.steel2 = shiny({ color: 0xdde2e6, roughness: 0.24, metalness: 0.96, edgeRough: 0.12 }, 1.1);
    M.brass2 = shiny({ color: 0xd2a75a, roughness: 0.32, metalness: 0.95 }, 1.05);
    M.wrap = M.leather.clone(); M.wrap.color.set(A.leather ? 0x5c5040 : 0x3a2618); M.wrap.vertexColors = true;
    return M;
  }
  const DK = [0.50, 0.50, 0.52], MD = [0.66, 0.66, 0.67], BR = [1.12, 1.12, 1.12], ED = [1.35, 1.35, 1.35];
  const mesh = (g, m) => new THREE.Mesh(g, m);

  /* --- ascia --- */
  function buildAxe(tier) {
    const M = newMats(), g = new THREE.Group(), H = new THREE.Group();
    if (tier === 'ferro') {
      g.add(haft(0.545, 0.0185, { bend: 0.016, waves: 1.6, knob: 0.42, top: 0.06, seed: 4 }));
      // testa forgiata: tallone, occhio, guancia che si assottiglia, barba e filo lucidato
      const s = (x, yc, h, w, c, e) => ({ p: [x, yc, 0], u: [0, h, 0], v: [0, 0, w], e: e || 5, c });
      H.add(mesh(loft([s(-0.045, 0.002, 0.027, 0.0165, MD, 5), s(-0.041, 0.002, 0.0300, 0.0190, DK, 6), s(-0.022, 0.001, 0.0300, 0.0215, DK, 5), s(0.0, 0, 0.0290, 0.0260, DK, 4), s(0.022, 0, 0.0285, 0.0200, DK, 5), s(0.045, -0.003, 0.0330, 0.0125, DK, 5), s(0.075, -0.010, 0.0450, 0.0082, DK, 4), s(0.100, -0.015, 0.0580, 0.0056, MD, 4), s(0.108, -0.016, 0.0620, 0.0048, BR, 3.4), s(0.124, -0.017, 0.0665, 0.0011, ED, 3), s(0.126, -0.017, 0.0640, 0.0003, ED, 3)], { n: 36, steps: 3, uv: [7, 7], rough: 0.00045, rf: 160 }), M.iron2));
      // cuneo di legno e di ferro nella cima del manico
      const w = mesh(loft([{ p: [0, 0.024, 0], u: [0.013, 0, 0], v: [0, 0, 0.018], c: [0.8, 0.76, 0.7] }, { p: [0, 0.041, 0], u: [0.0125, 0, 0], v: [0, 0, 0.0175], c: [0.9, 0.86, 0.8] }], { n: 16, uv: [8, 3] }), M.haft); H.add(w);
      const w2 = mesh(new THREE.BoxGeometry(0.004, 0.006, 0.026), M.iron2); const cc = new Float32Array(w2.geometry.attributes.position.count * 3).fill(0.6); w2.geometry.setAttribute('color', new THREE.BufferAttribute(cc, 3)); w2.position.y = 0.0405; H.add(w2);
      H.position.set(0, 0.502, 0);
    } else if (tier === 'legno') {
      g.add(haft(0.52, 0.0185, { bend: 0.006, wild: true, mat: M.haftRaw, seed: 9 }));
      const s = (x, yc, h, w, c, e) => ({ p: [x, yc, 0], u: [0, h, 0], v: [0, 0, w], e: e || 4, c });
      H.add(mesh(loft([s(-0.045, 0, 0.026, 0.019, [0.8, 0.8, 0.8]), s(-0.035, 0, 0.031, 0.024, [0.9, 0.9, 0.9]), s(0.02, 0, 0.032, 0.025, [0.9, 0.9, 0.9]), s(0.06, -0.004, 0.043, 0.017, [1, 1, 1]), s(0.10, -0.008, 0.055, 0.008, [1.05, 1.05, 1.05]), s(0.122, -0.008, 0.058, 0.0025, [1.12, 1.12, 1.1])], { n: 24, steps: 3, uv: [5, 5], rough: 0.0012, rf: 60 }), M.headWood));
      const b = bind(0.022, 0.026, -0.050, -0.034, { thick: 0.0036 }); H.add(b); H.position.set(0, 0.455, 0);
    } else {
      // selce scheggiata infilata nel manico spaccato e stretta con la corda
      g.add(haft(0.50, 0.0195, { bend: 0.012, wild: true, top: 0.30, mat: M.haftRaw, seed: 6 }));
      H.add(mesh(knap([[-0.052, -0.022], [-0.056, 0.006], [-0.046, 0.030], [0.0, 0.036], [0.045, 0.046], [0.088, 0.066], [0.112, 0.044], [0.122, 0.004], [0.114, -0.040], [0.092, -0.068], [0.044, -0.046], [-0.004, -0.034]], 0.0205, { seed: 11, c: [0.028, 0], scars: 40 }), M.flint2));
      const b = bind(0.0245, 0.0255, -0.052, 0.050, { cross: 0.036, seed: 2 }); H.add(b); H.position.set(0, 0.425, 0);
    }
    H.rotation.y = 2.25; g.add(H); return g;
  }
  /* --- piccone --- */
  function buildPick(tier) {
    const M = newMats(), g = new THREE.Group(), H = new THREE.Group(), iron = tier === 'ferro', wd = tier === 'legno';
    g.add(haft(iron ? 0.555 : 0.50, 0.019, iron ? { bend: 0.004, knob: 0.12, top: 0.22, seed: 5 } : { bend: 0.007, wild: true, top: 0.24, mat: M.haftRaw, seed: 8 }));
    const L = iron ? 0.235 : 0.19, drop = iron ? 0.060 : 0.055, sec = [], n = 12;
    for (let i = -n; i <= n; i++) {
      const t = i / n, a = Math.abs(t), z = t * L, y = -drop * a * a, end = G.smooth(0.72, 1, a), chis = iron && t < 0; // una punta e una paletta, come i picconi veri
      let h = (iron ? 0.0195 : 0.027) * (1 - 0.55 * a) * (1 - end * (chis ? 0.75 : 0.72)), w = (iron ? 0.0215 : 0.023) * (1 - 0.42 * a) * (1 - end * (chis ? -0.35 : 0.72));
      if (iron && a < 0.13) { h *= 1.18; w *= 1.32; }
      const dy = -2 * drop * a * Math.sign(t) / L, l = Math.hypot(1, dy), c = iron ? (a > 0.86 ? ED : a > 0.72 ? BR : a > 0.6 ? MD : DK) : [0.86 + a * 0.16, 0.86 + a * 0.16, 0.86 + a * 0.16];
      sec.push({ p: [0, y, z], u: [w, 0, 0], v: [0, h / l, -h * dy / l], e: iron ? 4.2 : 2.5, c });
    }
    H.add(mesh(loft(sec, { n: iron ? 28 : 22, steps: 2, uv: iron ? [7, 7] : [4, 4], rough: iron ? 0.0005 : wd ? 0.0010 : 0.0024, rf: iron ? 150 : 48 }), iron ? M.iron2 : wd ? M.headWood : M.stone2));
    if (iron) { H.add(mesh(loft([{ p: [0, -0.034, 0], u: [0.0225, 0, 0], v: [0, 0, 0.026], e: 3, c: DK }, { p: [0, 0.0, 0], u: [0.0265, 0, 0], v: [0, 0, 0.030], e: 3, c: DK }, { p: [0, 0.026, 0], u: [0.0225, 0, 0], v: [0, 0, 0.026], e: 3, c: MD }], { n: 24, steps: 4, uv: [7, 7] }), M.iron2)); H.position.y = 0.512; }
    else { H.add(bind(0.0265, 0.0275, -0.046, -0.022, { seed: 3 })); H.add(bind(0.0265, 0.0275, 0.020, 0.036, { seed: 4 })); const x = bind(0.0275, 0.0300, -0.006, 0.006, { cross: 0.030, thick: 0.0044 }); H.add(x); H.position.y = 0.445; }
    H.rotation.y = 0.38; g.add(H); return g;
  }
  /* --- zappa --- */
  function buildHoe(tier) {
    const M = newMats(), g = new THREE.Group(), H = new THREE.Group(), iron = tier === 'ferro', wd = tier === 'legno';
    g.add(haft(iron ? 0.60 : 0.55, 0.0175, iron ? { bend: 0.004, knob: 0.10, top: 0.1, seed: 12 } : { bend: 0.010, wild: true, top: 0.2, mat: M.haftRaw, seed: 13 }));
    // la lama va in avanti e in giù: è larga, sottile e un po' curva verso chi zappa
    if (iron || wd) {
      const c0 = iron ? DK : [0.86, 0.86, 0.86], c1 = iron ? MD : [0.98, 0.98, 0.98], c2 = iron ? ED : [1.12, 1.12, 1.1], S = [], T0 = iron ? 1 : 2.4;
      const P = [[0, 0.004, 0.012, 0.0165, 0.0130], [0, 0.010, -0.018, 0.0150, 0.0110], [0, 0.008, -0.046, 0.0190, 0.0062], [0, -0.008, -0.074, 0.0480, 0.0040], [0, -0.040, -0.100, 0.0620, 0.0033], [0, -0.080, -0.118, 0.0690, 0.0029], [0, -0.118, -0.127, 0.0735, 0.0024], [0, -0.128, -0.1285, 0.0740, 0.0007]];
      P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz); S.push({ p: [p[0], p[1], p[2]], u: [p[3], 0, 0], v: [0, -dz / l * p[4] * T0, dy / l * p[4] * T0], e: i < 2 ? 3 : 7, c: i < 4 ? c0 : i < 6 ? c1 : c2 }); });
      H.add(mesh(loft(S, { n: 32, steps: 4, uv: [6, 6], rough: iron ? 0.0004 : 0.0009, rf: 120 }), iron ? M.iron2 : M.headWood));
      if (iron) H.add(mesh(loft([{ p: [0, -0.030, 0.004], u: [0.0205, 0, 0], v: [0, 0, 0.0245], e: 2.4, c: DK }, { p: [0, -0.026, 0.004], u: [0.0225, 0, 0], v: [0, 0, 0.0265], e: 2.4, c: MD }, { p: [0, 0.022, 0.004], u: [0.0225, 0, 0], v: [0, 0, 0.0265], e: 2.4, c: DK }, { p: [0, 0.026, 0.004], u: [0.0205, 0, 0], v: [0, 0, 0.0245], e: 2.4, c: MD }], { n: 24, steps: 2, uv: [7, 7] }), M.iron2));
      else H.add(bind(0.022, 0.024, -0.030, 0.026, { cross: 0.022, thick: 0.0038 }));
      H.position.y = iron ? 0.560 : 0.50;
    } else {
      const b = mesh(knap([[-0.026, 0.030], [0.026, 0.030], [0.034, -0.02], [0.056, -0.070], [0.060, -0.118], [0.030, -0.146], [-0.026, -0.148], [-0.060, -0.120], [-0.054, -0.070], [-0.034, -0.02]], 0.0145, { seed: 21, c: [0, -0.066], scars: 38 }), M.flint2);
      b.rotation.x = 0.62; b.position.set(0, 0.004, -0.026); H.add(b); H.add(bind(0.0235, 0.0275, -0.040, 0.026, { cross: 0.030, seed: 7 })); H.position.y = 0.495;
    }
    H.rotation.y = 0.42; g.add(H); return g;
  }
  /* --- pala --- */
  function buildShovel(tier) {
    const M = newMats(), g = new THREE.Group(), iron = tier === 'ferro'; g.add(haft(0.47, 0.0175, { bend: 0.005, knob: 0.16, seed: 15, wild: !iron, mat: iron ? M.haft : M.haftRaw }));
    // lama a cucchiaio: una lastra curva (due facce) con la punta tonda e il collo a bossolo
    const nx = 18, ny = 22, pos = [], uv = [], col = [], idx = [], th = iron ? 0.0016 : 0.006, W = 0.074, Lg = 0.205;
    const f = (a, t) => { const w = W * (t < 0.12 ? 0.62 + 0.38 * Math.sin(t / 0.12 * Math.PI / 2) : t < 0.55 ? 1 : Math.sqrt(Math.max(0.0001, 1 - ((t - 0.55) / 0.45) ** 2.3))); return [a * w, 0.455 + t * Lg, 0.020 * a * a * (1 - t * 0.3) - 0.006 - 0.022 * Math.sin(t * 1.5) + (Math.abs(a) < 0.16 ? -0.004 * (1 - t) * (1 - Math.abs(a) / 0.16) : 0)]; };
    for (const s of [1, -1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx * 2 - 1, t = 1 - (1 - j / ny) ** 1.7, p = f(a, t), ed = Math.max(G.smooth(0.72, 1, t), 0); pos.push(p[0], p[1], p[2] + s * th * (1 - 0.8 * Math.max(ed, G.smooth(0.9, 1, Math.abs(a))))); uv.push(p[0] * 7, p[1] * 7); const c = iron ? 0.52 + ed * 0.75 : 0.86 + ed * 0.2; col.push(c, c, c); }
    const w = nx + 1, q = w * (ny + 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w, q + a, q + a + w, q + a + 1, q + a + 1, q + a + w, q + a + w + 1); }
    for (let j = 0; j < ny; j++) for (const i of [0, nx]) { const a = j * w + i, b = a + w; i ? idx.push(a, q + a, b, b, q + a, q + b) : idx.push(a, b, q + a, b, q + b, q + a); }
    for (let i = 0; i < nx; i++) { const b = ny * w + i; idx.push(b, b + 1, q + b, b + 1, q + b + 1, q + b, i, q + i, i + 1, i + 1, q + i, q + i + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(mesh(geo, iron ? M.iron2 : M.headWood));
    if (iron) { g.add(mesh(loft([{ p: [0, 0.365, 0], u: [0.0185, 0, 0], v: [0, 0, 0.0215], c: MD }, { p: [0, 0.372, 0], u: [0.0195, 0, 0], v: [0, 0, 0.0225], c: DK }, { p: [0, 0.44, 0], u: [0.0185, 0, 0], v: [0, 0, 0.019], c: DK }, { p: [0, 0.485, -0.008], u: [0.017, 0, 0], v: [0, 0, 0.007], c: DK }, { p: [0, 0.53, -0.018], u: [0.004, 0, 0], v: [0, 0, 0.0015], c: DK }], { n: 20, steps: 4, uv: [7, 7] }), M.iron2)); }
    else g.add(bind(0.020, 0.022, 0.415, 0.462, { cross: 0.018, thick: 0.0036 }));
    g.rotation.y = 0.3; return g;
  }
  /* --- coltelli --- */
  function buildKnife(mat) {
    const M = newMats(), g = new THREE.Group();
    g.add(mesh(loft([{ p: [0, -0.066, 0.002], u: [0.0125, 0, 0], v: [0, 0, 0.0155], c: [0.7, 0.7, 0.7] }, { p: [0, -0.060, 0.002], u: [0.0145, 0, 0], v: [0, 0, 0.0185], c: [0.85, 0.85, 0.85] }, { p: [0, -0.035, 0], u: [0.0125, 0, 0], v: [0, 0, 0.0155], c: [0.8, 0.8, 0.8] }, { p: [0, 0.01, -0.001], u: [0.0130, 0, 0], v: [0, 0, 0.0165], c: [0.8, 0.8, 0.8] }, { p: [0, 0.052, 0], u: [0.0125, 0, 0], v: [0, 0, 0.0160], c: [0.9, 0.9, 0.9] }, { p: [0, 0.064, 0], u: [0.0105, 0, 0], v: [0, 0, 0.0135], c: [0.8, 0.8, 0.8] }], { n: 18, steps: 4, grain: true, uv: [5, 2.5] }), M.haftDark));
    g.add(bind(0.0128, 0.0162, -0.042, 0.034, { thick: 0.0030, mat: M.wrap, seed: 9 })); g.add(bind(0.0122, 0.0155, 0.040, 0.066, { thick: 0.0026, cross: 0.012, seed: 10 }));
    const b = mesh(knap([[-0.013, -0.02], [0.013, -0.02], [0.018, 0.02], [0.0225, 0.065], [0.0185, 0.112], [0.006, 0.160], [-0.003, 0.176], [-0.010, 0.150], [-0.0165, 0.100], [-0.0175, 0.050], [-0.015, 0.015]], 0.0066, { seed: mat ? 33 : 31, c: [0, 0.07], scars: 46, rings: 14, seg: 96 }), mat ? M.obsidian : M.flint2);
    b.position.y = 0.064; g.add(b); g.rotation.set(0.1, 0.45, 0.22); g.position.set(-0.03, 0.13, 0); const w = new THREE.Group(); w.add(g); return w;
  }
  /* --- spade --- */
  function buildSword(kind) {
    const M = newMats(), g = new THREE.Group(), wd = kind === 'legno', cur = kind === 'sciabola', L = cur ? 0.70 : wd ? 0.58 : 0.72, S = [], n = 16;
    for (let i = 0; i <= n; i++) { const t = i / n, tip = G.smooth(cur ? 0.80 : 0.86, 1, t), w = (cur ? 0.0185 : wd ? 0.023 : 0.0235) * (1 - 0.28 * t) * (1 - tip * 0.96) * (cur ? 1 + Math.exp(-(((t - 0.72) / 0.12) ** 2)) * 0.18 : 1), th = (wd ? 0.0085 : 0.0036) * (1 - 0.35 * t) * (1 - tip * 0.6), bx = cur ? 0.085 * t * t : 0; S.push({ p: [bx, 0.095 + t * L, 0], u: [w + 0.0003, 0, 0], v: [0, 0, th], e: wd ? 3 : 1.45, c: wd ? [0.95, 0.95, 0.95] : [1.0, 1.0, 1.0] }); }
    g.add(mesh(loft(S, { n: 24, steps: 3, grain: wd, uv: wd ? [5, 2.5] : [5, 5], rough: wd ? 0.0007 : 0, rf: 60 }), wd ? M.headWood : cur ? M.steel2 : M.iron2));
    if (!wd && !cur) for (const s of [1, -1]) { const f = mesh(loft([{ p: [0, 0.10, s * 0.0030], u: [0.0048, 0, 0], v: [0, 0, 0.0009], c: DK }, { p: [0, 0.45, s * 0.0024], u: [0.0040, 0, 0], v: [0, 0, 0.0009], c: DK }, { p: [0, 0.56, s * 0.0018], u: [0.0008, 0, 0], v: [0, 0, 0.0003], c: DK }], { n: 10, steps: 3 }), M.iron2); g.add(f); } // sguscio
    g.add(mesh(loft([{ p: [0, -0.022, 0], u: [0.0135, 0, 0], v: [0, 0, 0.0105], c: [0.8, 0.8, 0.8] }, { p: [0, 0.03, 0], u: [0.0150, 0, 0], v: [0, 0, 0.0120], c: [0.85, 0.85, 0.85] }, { p: [0, 0.088, 0], u: [0.0135, 0, 0], v: [0, 0, 0.0110], c: [0.8, 0.8, 0.8] }], { n: 16, steps: 4, grain: true, uv: [5, 2.5] }), M.haftDark));
    g.add(bind(0.0138, 0.0113, -0.018, 0.082, { thick: 0.0028, mat: M.wrap }));
    const GM = wd ? M.headWood : cur ? M.brass2 : M.iron2, c = wd ? [0.85, 0.85, 0.85] : [0.8, 0.8, 0.8], gl = cur ? 0.045 : 0.082;
    g.add(mesh(loft([-1, -0.92, -0.3, 0.3, 0.92, 1].map((k) => ({ p: [k * gl, 0.092 + Math.abs(k) * (cur ? -0.004 : 0.006), 0], u: [0, Math.abs(k) > 0.95 ? 0.004 : 0.0072 + Math.abs(k) * 0.002, 0], v: [0, 0, Math.abs(k) > 0.95 ? 0.004 : 0.0085], e: 3, c })), { n: 14, steps: 3, uv: [5, 5] }), GM));
    g.add(mesh(loft([[-0.052, 0.004], [-0.048, 0.013], [-0.038, 0.018], [-0.028, 0.0145], [-0.022, 0.012]].map(([y, r]) => ({ p: [0, y, 0], u: [r, 0, 0], v: [0, 0, r * 0.75], c })), { n: 18, steps: 4 }), GM));
    if (cur) { const q = []; for (let i = 0; i <= 12; i++) { const a = i / 12; q.push({ p: [-0.045 - Math.sin(a * Math.PI) * 0.020 + a * 0.038, 0.090 - a * 0.130, 0], u: [0.0022, 0.001, 0], v: [0, 0, 0.0075 - 0.003 * a], c }); } g.add(mesh(loft(q, { n: 12, steps: 2 }), GM)); }
    return g;
  }
  T.fine = function (id) {
    const tier = /_ferro$/.test(id) ? 'ferro' : /_legno$/.test(id) ? 'legno' : 'pietra', k = id.replace(/_(ferro|legno)$/, '');
    if (id === 'coltello') return buildKnife(false); if (id === 'coltello_ossidiana') return buildKnife(true);
    if (id === 'sciabola') return buildSword('sciabola'); if (k === 'spada') return buildSword(tier);
    if (k === 'ascia') return buildAxe(tier); if (k === 'piccone') return buildPick(tier); if (k === 'zappa') return buildHoe(tier); if (k === 'pala') return buildShovel(tier === 'ferro' ? 'ferro' : 'legno');
    if (id === 'lancia') { const M = newMats(), g = new THREE.Group(); const h = haft(0.80, 0.0165, { y0: -0.52, bend: 0.012, wild: true, mat: M.haftRaw, knob: 0.05, seed: 17 }); g.add(h); const b = mesh(knap([[-0.012, -0.03], [0.012, -0.03], [0.020, 0.01], [0.030, 0.05], [0.024, 0.10], [0.010, 0.155], [0, 0.185], [-0.010, 0.155], [-0.024, 0.10], [-0.030, 0.05], [-0.020, 0.01]], 0.0095, { seed: 41, c: [0, 0.07], scars: 44 }), M.flint2); b.position.y = 0.80; b.rotation.y = 0.6; g.add(b); g.add(bind(0.0175, 0.021, 0.745, 0.815, { cross: 0.024, thick: 0.0036 })); return g; }
    return null;
  };

  T.build = function (id) {
    const fine = T.fine(id); if (fine) { fine.traverse((o) => { o.castShadow = false; }); return fine; }
    const M = mats();
    const g = new THREE.Group();
    const add = (m) => { m.castShadow = false; g.add(m); return m; };
    if (id === 'canna') {
      const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new V3(0, t * 1.05 - 0.1, -t * t * 0.08)); }
      add(new THREE.Mesh(G.MODELS.trunk(pts, 0.013, 0.0035, 10, 1, null, 24), M.wood));
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.16, 16), M.cork)).position.y = 0.0;
      const reel = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 20), M.woodDark)); reel.rotation.z = Math.PI / 2; reel.position.set(0.03, 0.12, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 20), M.line)).position.set(0.03, 0.12, 0);
      for (const t of [0.35, 0.6, 0.82]) { const r = add(new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0016, 5, 12), M.brass)); r.position.set(0, t * 1.05 - 0.1 + 0.005, -t * t * 0.08 - 0.012); }
      g.rotation.x = -0.45;
    } else if (id === 'torcia') {
      add(handle(0.42, 0.017, 0.02, 0.005));
      // testa di stoffa catramata avvolta
      const hg = new THREE.SphereGeometry(0.04, 18, 14); const hp = hg.attributes.position;
      for (let i = 0; i < hp.count; i++) { const y = hp.getY(i); const k = 1 + Math.sin(y * 160) * 0.06 + Math.sin(Math.atan2(hp.getZ(i), hp.getX(i)) * 7) * 0.04; hp.setXYZ(i, hp.getX(i) * k, y * 1.6, hp.getZ(i) * k); }
      hg.computeVertexNormals();
      add(new THREE.Mesh(hg, M.cloth)).position.y = 0.37;
      add(lashing(0.021, 0.03, 4, 0.3, { thick: 0.004 }));
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.3).translate(0, 0.15, 0), G.flameMaterial()); f.position.y = 0.38; g.add(f);
    } else if (id === 'libro') {
      const b = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.012), M.cover); cover.position.z = -0.017; b.add(cover);
      const back = cover.clone(); back.position.z = 0.017; b.add(back);
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 12, 1, false, Math.PI / 2, Math.PI), M.cover); spine.position.x = -0.075; b.add(spine);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.19, 0.024), M.paper); pages.position.x = 0.003; b.add(pages);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.202, 0.046), M.leather); strap.position.x = 0.045; b.add(strap);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.05), M.brass); clasp.position.x = 0.072; b.add(clasp);
      b.rotation.set(1.0, 0.35, 0.2); b.position.set(-0.05, 0.08, -0.04);
      g.add(b);
    } else if (id === 'ciotola') {
      const pts = []; pts.push(new THREE.Vector2(0.0001, 0)); for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.02 + Math.sin(t * Math.PI / 2) * 0.07, t * 0.05)); }
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), new THREE.MeshStandardMaterial({ map: M.wood.map, normalMap: M.wood.normalMap, roughness: 0.6, side: THREE.DoubleSide, color: 0xc8a882 }));
      bowl.position.set(-0.03, 0.06, -0.04); g.add(bowl);
    } else if (id === 'arco') {
      // arco curvo con corda; la corda e la freccia si muovono quando lo tendi
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12 - 0.5; pts.push(new V3(0, t * 1.1, -Math.cos(t * Math.PI) * 0.14 + 0.14 - Math.abs(t) * 0.05)); }
      add(new THREE.Mesh(G.MODELS.trunk(pts, 0.016, 0.009, 10, 2, null, 30), M.wood));
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 12), M.leather));
      const str = new THREE.Group(); g.add(str); g.userData.string = str;
      const top = new V3(0, 0.55, 0.07), bot = new V3(0, -0.55, 0.07);
      const mkStr = () => { const geo = new THREE.BufferGeometry().setFromPoints([top, new V3(0, 0, 0.07), bot]); return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe8e0d0 })); };
      const line = mkStr(); str.add(line); g.userData.line = line; g.userData.top = top; g.userData.bot = bot;
      const arrow = T.build('freccia'); arrow.rotation.x = -Math.PI / 2; arrow.position.set(0.0, 0.02, 0.07); arrow.visible = false; g.add(arrow); g.userData.arrow = arrow;
      g.rotation.set(0.1, 0, 0.25);
    } else if (id === 'freccia') {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.62, 6).translate(0, 0.0, 0), M.wood));
      const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), M.flint)); tip.position.y = 0.33;
      for (let i = 0; i < 3; i++) { const f = add(new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.08), M.paper)); f.material = M.paper; f.position.y = -0.27; f.rotation.y = (i / 3) * Math.PI; f.material.side = THREE.DoubleSide; }
    } else if (id === 'pistola' || id === 'pistola_capitano') {
      const metal = new THREE.MeshStandardMaterial({ color: id === 'pistola' ? 0x7c8288 : 0x9a8a5a, roughness: 0.35, metalness: 0.9 });
      const barrel = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 12), metal)); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.1, -0.15);
      const stock = add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.2), M.woodDark)); stock.position.set(0, 0.09, -0.06);
      const grip = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.05), M.woodDark)); grip.position.set(0, 0.03, 0.04); grip.rotation.x = -0.45;
      add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.brass)).position.set(0, -0.02, 0.07);
      const lock = add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.05), metal)); lock.position.set(0.02, 0.11, -0.02);
      if (id === 'pistola_capitano') for (const z of [-0.2, -0.1, 0.0]) { const b = add(new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 5, 12), M.brass)); b.position.set(0, 0.1, z); }
      g.rotation.x = 0.25;
    } else if (id === 'cannocchiale') {
      let z = 0; for (const [r, l, m] of [[0.026, 0.12, M.woodDark], [0.022, 0.1, M.brass], [0.018, 0.1, M.woodDark], [0.015, 0.05, M.brass]]) { const c = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 16), m)); c.rotation.x = Math.PI / 2; c.position.set(0, 0.08, -z - l / 2); z += l * 0.92; }
    } else if (id === 'lanterna') {
      const frame = new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.5, metalness: 0.7 });
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.02, 12), frame)).position.y = 0.0;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.04, 12), frame)).position.y = 0.17;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 }))).position.y = 0.085;
      add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 14, Math.PI), frame)).position.y = 0.2;
    } else if (id === 'bussola_oro') {
      const gold = new THREE.MeshStandardMaterial({ color: 0xe2b43c, roughness: 0.25, metalness: 1 });
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 24), gold)).rotation.x = Math.PI / 2 - 0.6;
      const face = add(new THREE.Mesh(new THREE.CircleGeometry(0.042, 24), M.paper)); face.position.set(0, 0.008, 0.007); face.rotation.x = -0.6;
    } else if (id === 'mappa_tesoro' || id === 'pacco' || /^progetto/.test(id)) {
      const tex = new THREE.TextureLoader().load(G.icon(id)); tex.encoding = THREE.sRGBEncoding;
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 })));
      m.position.set(-0.02, 0.08, -0.04); m.rotation.set(-0.6, 0.3, 0);
    } else return null;
    return g;
  };
})();
