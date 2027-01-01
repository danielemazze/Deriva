'use strict';
/* ==========================================================
   LOD: meno triangoli con la distanza.
   Qui stanno gli strumenti comuni (modelli semplificati, distanze,
   confronto prima/dopo). Chi li usa: world.js (oggetti e terreno),
   rocce.js, prato.js, render.js (mare), entities.js (animali).
   Impostazioni, Grafica: «Dettaglio a distanza (LOD)».
   ========================================================== */
(function () {
  const G = globalThis.G;
  const L = (G.LOD = {});
  L.on = () => !G.settings || G.settings.lod !== false;
  // le distanze seguono la qualità: in Ultra il dettaglio pieno arriva più lontano
  L.k = 1;
  L.quality = function () { const S = G.settings || {}, p = S.preset === 'custom' ? S.basePreset : S.preset; L.k = p === 'ultra' ? 1.25 : p === 'alta' ? 1.05 : p === 'media' ? 0.85 : 0.6; };

  /* ---------------- modelli semplificati ---------------- */
  const KEY = (p, i) => Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3);
  function pieces(g) { // parti staccate del modello (foglie, fili, bacche)
    const p = g.attributes.position, n = p.count, ix = g.index ? g.index.array : null, T = ix ? ix.length / 3 : n / 3, par = new Int32Array(n), W = new Map();
    for (let i = 0; i < n; i++) { const k = KEY(p, i), f = W.get(k); if (f === undefined) { W.set(k, i); par[i] = i; } else par[i] = f; }
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let t = 0; t < T; t++) { const a = find(ix ? ix[t * 3] : t * 3); for (let q = 1; q < 3; q++) { const b = find(ix ? ix[t * 3 + q] : t * 3 + q); if (a !== b) par[b] = a; } }
    const out = new Map(); for (let t = 0; t < T; t++) { const r = find(ix ? ix[t * 3] : t * 3); if (!out.has(r)) out.set(r, []); out.get(r).push(t); } return [...out.values()];
  }
  function build(g, tris, grow) { // nuova geometria con solo questi triangoli; grow allarga ogni parte attorno alla sua base
    const ix = g.index ? g.index.array : null, o = new THREE.BufferGeometry(), A = Object.keys(g.attributes), idx = [], map = new Map(), src = [];
    for (const part of tris) { const pm = new Map(); for (const t of part) for (let q = 0; q < 3; q++) { const v = ix ? ix[t * 3 + q] : t * 3 + q; let m = pm.get(v); if (m === undefined) { m = src.length; src.push(v); pm.set(v, m); } idx.push(m); } map.set(part, pm); }
    for (const a of A) { const s = g.attributes[a], n = s.itemSize, arr = new s.array.constructor(src.length * n); src.forEach((v, i) => { for (let q = 0; q < n; q++) arr[i * n + q] = s.array[v * n + q]; }); o.setAttribute(a, new THREE.BufferAttribute(arr, n, s.normalized)); }
    if (grow && grow !== 1) { const p = o.attributes.position; for (const pm of map.values()) { let x = 0, z = 0, y = Infinity, c = 0; for (const m of pm.values()) { x += p.getX(m); z += p.getZ(m); y = Math.min(y, p.getY(m)); c++; } x /= c; z /= c; for (const m of pm.values()) p.setXYZ(m, x + (p.getX(m) - x) * grow, y + (p.getY(m) - y) * (1 + (grow - 1) * 0.35), z + (p.getZ(m) - z) * grow); } }
    o.setIndex(idx); o.computeBoundingSphere(); return o;
  }
  // sfoltisce: tiene una parte ogni "every" e la allarga, così il volume resta lo stesso
  L.thin = function (g, every, grow) { const P = pieces(g); return P.length < 3 ? g : build(g, P.filter((_, i) => i % every === 0), grow); };
  // fonde i vertici vicini (passo "c" in metri): per sassi, funghi, coralli, ceppi
  L.weld = function (g, c) {
    const p = g.attributes.position, N = g.attributes.normal, n = p.count, ix = g.index ? g.index.array : null, T = ix ? ix.length : n, id = new Map(), rep = new Int32Array(n), sum = [];
    for (let i = 0; i < n; i++) { const k = Math.round(p.getX(i) / c) + ',' + Math.round(p.getY(i) / c) + ',' + Math.round(p.getZ(i) / c); let r = id.get(k); if (r === undefined) { r = sum.length; id.set(k, r); sum.push([0, 0, 0, 0, 0, 0, 0, i]); } const s = sum[r]; s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); if (N) { s[3] += N.getX(i); s[4] += N.getY(i); s[5] += N.getZ(i); } s[6]++; rep[i] = r; }
    const idx = [], seen = new Set(); for (let t = 0; t < T; t += 3) { const a = rep[ix ? ix[t] : t], b = rep[ix ? ix[t + 1] : t + 1], d = rep[ix ? ix[t + 2] : t + 2]; if (a === b || b === d || a === d) continue; const k = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, b, d); }
    const o = new THREE.BufferGeometry(); for (const a in g.attributes) { const s = g.attributes[a], m = s.itemSize, arr = new s.array.constructor(sum.length * m); sum.forEach((v, i) => { for (let q = 0; q < m; q++) arr[i * m + q] = s.array[v[7] * m + q]; }); o.setAttribute(a, new THREE.BufferAttribute(arr, m, s.normalized)); }
    sum.forEach((s, i) => { o.attributes.position.setXYZ(i, s[0] / s[6], s[1] / s[6], s[2] / s[6]); if (N) { const l = Math.hypot(s[3], s[4], s[5]) || 1; o.attributes.normal.setXYZ(i, s[3] / l, s[4] / l, s[5] / l); } });
    o.setIndex(idx); o.computeBoundingSphere(); return o;
  };
  L.tris = (g) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);

  /* ---------------- animali: via i pezzi più piccoli di un paio di pixel ---------------- */
  L.parts = function (a, d) {
    if (!a._lp) { a._lp = []; a._ld = 0; const s = new THREE.Vector3(); a.root.updateMatrixWorld(true); a.root.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || !o.visible) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.getWorldScale(s); a._lp.push([o.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z), o]); }); a._lp.sort((x, y) => x[0] - y[0]); }
    const q = L.on() && d > 22 ? Math.round(d / 6) * 6 : 0; if (q === a._ld) return; a._ld = q; const lim = q * 0.0034; for (const [r, o] of a._lp) o.visible = r >= lim;
  };

  /* ---------------- mare a riquadri ---------------- */
  // una maglia sola divisa in B×B riquadri che condividono i vertici: si disegnano solo quelli in vista
  L.sea = function (mesh, N) {
    const g = mesh.geometry, P = g.attributes.position, B = 12, ix = [], R = []; const at = (b) => Math.round(b * N / B);
    for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) { const s = ix.length, i0 = at(bi), i1 = at(bi + 1), j0 = at(bj), j1 = at(bj + 1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1; ix.push(a, c, b, b, c, c + 1); } const q = j0 * (N + 1) + i0, r = j1 * (N + 1) + i1; R.push([s, ix.length - s, P.getX(q), P.getZ(q), P.getX(r), P.getZ(r)]); }
    const I = new THREE.BufferAttribute(new Uint32Array(ix), 1); g.setIndex(I); const box = new THREE.Box3(), fr = new THREE.Frustum(), pm = new THREE.Matrix4();
    const kids = R.map(([s, n]) => { const k = new THREE.BufferGeometry(); k.setAttribute('position', P); k.setIndex(I); k.setDrawRange(s, n); k.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); const m = new THREE.Mesh(k, mesh.material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = mesh.renderOrder; mesh.add(m); return m; });
    L.seaCull = function (cam, off) {
      const on = L.on(); g.setDrawRange(0, on ? 0 : Infinity); L.seaN = on ? 0 : B * B; if (!on) { for (const m of kids) m.visible = false; return; }
      pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
      R.forEach((r, i) => { box.min.set(r[2] + off.x - 4, G.SEA - 14, r[3] + off.y - 4); box.max.set(r[4] + off.x + 4, G.SEA + 14, r[5] + off.y + 4); if ((kids[i].visible = fr.intersectsBox(box))) L.seaN++; });
    };
  };

  /* ---------------- accendi, spegni, confronta ---------------- */
  L.refresh = function () {
    L.quality(); const W = G.World; if (!W || !W.kinds) return; if (W.quality) W.quality(); W._lodX = W._spX = W._teX = null;
    for (const ch of W.chunks.values()) for (const key in ch.data) W.markDirty(key, ch.cx, ch.cz);
  };
  // fotogrammi fatti di fila, aspettando la scheda video: gli FPS non sono limitati dallo schermo
  const px = new Uint8Array(4);
  const wait = () => { const gl = G.renderer.getContext(); G.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  function batch(n) { const t0 = performance.now(); for (let i = 0; i < n; i++) G.frame(performance.now(), 1 / 60); wait(); return performance.now() - t0; }
  L.count = function () { const I = G.renderer.info, a = I.autoReset; I.autoReset = false; I.reset(); G.frame(performance.now(), 1 / 60); G.frame(performance.now(), 1 / 60); const r = [I.render.triangles / 2, I.render.calls / 2]; I.autoReset = a; return r; };
  // misura alternata (senza, con, senza, con…): così temperatura e altri programmi pesano uguale sui due casi
  L.compare = async function (say, rounds, per) {
    rounds = rounds || 4; per = per || 40; const S = G.settings, was = S.lod, next = () => new Promise((r) => setTimeout(r, 0)), T = [[], []], C = [null, null], P = G.Player, pos = P.pos.clone(), yaw = P.yaw, pit = P.pitch, dyn = S.dynres; S.dynres = false; L.busy = true;
    const keep = () => { P.pos.copy(pos); if (P.vel) P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pit; };
    try {
      for (let r = 0; r < rounds; r++) for (let on = 0; on < 2; on++) {
        S.lod = !!on; L.refresh(); keep(); batch(6); await next(); if (!C[on]) C[on] = L.count();
        for (let b = 0; b < per / 10; b++) { keep(); T[on].push(batch(10) / 10); await next(); }
      }
    } finally { if (was === undefined) delete S.lod; else S.lod = was; S.dynres = dyn; L.refresh(); keep(); L.busy = false; }
    const med = (a) => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; }, ms = T.map(med);
    return { ms, fps: ms.map((m) => 1000 / m), tri: C.map((c) => c[0]), calls: C.map((c) => c[1]) };
  };
  // prova dal gioco: qualche secondo fermo, poi il risultato
  L.test = async function () {
    if (L.busy || !G.started) return; G.UI.hideMenu(); const was = G.pauseLoop; G.pauseLoop = true; let el = document.getElementById('lodres'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'lodres'; el.style.cssText = 'position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:80;max-width:min(92vw,460px);padding:18px 22px;border-radius:14px;background:rgba(10,20,24,.92);color:#f2ead8;font:500 16px/1.5 Signika,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)'; el.textContent = 'Prova in corso, circa 10 secondi: non muoverti…'; document.body.appendChild(el);
    await new Promise((r) => setTimeout(r, 120)); let r = null; try { r = await L.compare(); } catch (e) { console.error(e); } G.pauseLoop = was;
    if (!r) { el.remove(); G.UI.toast('La prova non è riuscita: riprova da un altro punto', 'warn'); return; }
    const S = G.settings, pc = (a, b) => `${b >= a ? '+' : '−'}${Math.abs(Math.round((b / a - 1) * 100))}%`, M = (v) => (v / 1e6).toFixed(2).replace('.', ','), lab = (G.PRESETS[S.preset] || { label: 'personalizzata' }).label;
    const righe = [`Senza LOD: ${Math.round(r.fps[0])} FPS · ${M(r.tri[0])} milioni di triangoli · ${Math.round(r.calls[0])} disegni`, `Con LOD: ${Math.round(r.fps[1])} FPS · ${M(r.tri[1])} milioni di triangoli · ${Math.round(r.calls[1])} disegni`, `Differenza: ${pc(r.fps[0], r.fps[1])} FPS, ${pc(r.tri[0], r.tri[1])} triangoli`, `Qualità ${lab}, ${G.rtSize[0]}×${G.rtSize[1]}, ${G.gpuName || 'scheda sconosciuta'}`];
    el.innerHTML = '<b style="font-size:19px">Confronto LOD</b>'; for (const t of righe) { const p = document.createElement('div'); p.style.marginTop = '6px'; p.textContent = t; el.appendChild(p); }
    const note = document.createElement('small'); note.style.cssText = 'display:block;margin:10px 0 12px;opacity:.75'; note.textContent = 'FPS possibili della scheda, senza il limite dello schermo: nel gioco il contatore può fermarsi a 60.'; el.appendChild(note);
    const b = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.style.cssText = 'margin-right:10px;padding:8px 16px;border:0;border-radius:9px;background:#3da3a1;color:#08181a;font:600 15px Signika,sans-serif;cursor:pointer'; x.onclick = f; el.appendChild(x); return x; };
    const c = b('Copia', () => { navigator.clipboard.writeText('Confronto LOD\n' + righe.join('\n')).then(() => (c.textContent = 'Copiato')).catch(() => {}); }); b('Chiudi', () => { el.remove(); if (G.requestLock && !G.isTouch) G.requestLock(); }); if (document.exitPointerLock) document.exitPointerLock();
    return r;
  };
})();
