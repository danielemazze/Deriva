'use strict';
/* ==========================================================
   Tacche negli alberi: l'ascia toglie davvero un pezzo di tronco.
   Al primo colpo l'albero esce dal bosco e diventa un oggetto suo; il
   tronco si taglia con due piani (sopra inclinato, sotto quasi piatto) e
   dentro si vede il legno chiaro, scheggiato. A ogni colpo la tacca si
   allarga. All'ultimo il tronco si spezza lì: cade la parte sopra, resta
   il ceppo per qualche secondo.
   ========================================================== */
(function () {
  const G = globalThis.G, V3 = THREE.Vector3, TA = (G.Tacche = { list: new Map(), ceppi: [] }), MAX = 12;
  let legno = null;
  function mat() {
    if (legno) return legno; const A = G.ACG && G.ACG.on && G.ACG.tex.woodGrain, T = G.TEX.woodGrainT, cl = (t) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; return c; };
    return (legno = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: cl(A ? A.normal : T.normal), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.9, color: new THREE.Color(0.78, 0.57, 0.33), side: THREE.DoubleSide }));
  }
  /* ---------------- taglio ---------------- */
  // triangoli di una geometria: [vertici con tutti gli attributi in fila]
  function leggi(g) {
    const at = Object.entries(g.attributes), off = {}; let n = 0; for (const [k, a] of at) { off[k] = [n, a.itemSize]; n += a.itemSize; }
    const cnt = g.index ? g.index.count : g.attributes.position.count, out = new Array(cnt / 3);
    const vx = (i) => { const o = new Float32Array(n); for (const [k, a] of at) { const s = off[k][0]; o[s] = a.getX(i); if (a.itemSize > 1) o[s + 1] = a.getY(i); if (a.itemSize > 2) o[s + 2] = a.getZ(i); if (a.itemSize > 3) o[s + 3] = a.getW(i); } return o; };
    const cache = new Map(), get = (i) => { let v = cache.get(i); if (!v) cache.set(i, (v = vx(i))); return v; };
    for (let t = 0; t < cnt; t += 3) out[t / 3] = [0, 1, 2].map((j) => get(g.index ? g.index.getX(t + j) : t + j));
    return { T: out, off, p: off.position[0] };
  }
  function scrivi(T, off) { const g = new THREE.BufferGeometry(); for (const k in off) { const [s, z] = off[k], a = new Float32Array(T.length * 3 * z); let q = 0; for (const t of T) for (const v of t) for (let i = 0; i < z; i++) a[q++] = v[s + i]; g.setAttribute(k, new THREE.BufferAttribute(a, z)); } g.computeBoundingSphere(); return g; }
  const mix = (a, b, t) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; };
  // tiene la parte di poligono con f >= 0 (segno +1) o <= 0 (segno -1); i punti nuovi sul piano finiscono in cut
  function taglia(P, f, s, cut) { const o = [], d = P.map((v) => f(v) * s); for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; if (d[i] >= 0) o.push(P[i]); if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) { const v = mix(P[i], P[j], d[i] / (d[i] - d[j])); o.push(v); if (cut) cut.push(v); } } return o.length > 2 ? o : null; }
  const vent = (P, out) => { for (let i = 1; i < P.length - 1; i++) out.push([P[0], P[i], P[i + 1]]); };
  // centro e raggio del tronco a una certa altezza
  function sezione(D, y, r0, c0) {
    const S = [], p = D.p; for (const t of D.T) { const d = t.map((v) => v[p + 1] - y); if ((d[0] > 0) === (d[1] > 0) && (d[1] > 0) === (d[2] > 0)) continue; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if ((d[i] > 0) !== (d[j] > 0)) { const u = d[i] / (d[i] - d[j]), x = t[i][p] + (t[j][p] - t[i][p]) * u, z = t[i][p + 2] + (t[j][p + 2] - t[i][p + 2]) * u; if (Math.hypot(x - c0[0], z - c0[1]) < r0) S.push([x, z]); } } }
    if (S.length < 6) return null; let cx = 0, cz = 0; for (const q of S) { cx += q[0]; cz += q[1]; } cx /= S.length; cz /= S.length; let r = 0; for (const q of S) r += Math.hypot(q[0] - cx, q[1] - cz); return { x: cx, z: cz, r: r / S.length };
  }
  // superficie del legno: dai punti del bordo al centro, a gradini scheggiati. pos(a,b): punto del piano -> spazio
  function coperchio(pts, ctr, pos, rnd, amp, giu) {
    const P = [], C = [], U = []; if (pts.length < 3) return null;
    const S = pts.map((q) => ({ q, a: Math.atan2(q[1] - ctr[1], q[0] - ctr[0]) })).sort((a, b) => a.a - b.a), L = []; for (const s of S) if (!L.length || s.a - L[L.length - 1].a > 0.05) L.push(s);
    const RG = [0, 0.4, 0.74, 1], V = L.map(({ q }) => RG.map((k, i) => { const j = i === 0 || i === 3 ? 0 : (rnd() - 0.5) * amp; return { x: ctr[0] + (q[0] - ctr[0]) * k, y: ctr[1] + (q[1] - ctr[1]) * k, h: i === 0 ? 0 : j, k }; }));
    const put = (v) => { const w = pos(v.x, v.y, v.h); P.push(w[0], w[1], w[2]); const b = v.k > 0.95 ? 0.40 : v.k > 0.7 ? 0.88 + rnd() * 0.2 : 0.78 + rnd() * 0.32; C.push(b, b * (v.k > 0.95 ? 0.8 : 0.97), b * (v.k > 0.95 ? 0.66 : 0.9)); U.push(v.x * 2.2, v.y * 2.2); };
    for (let i = 0; i < V.length; i++) { const j = (i + 1) % V.length; if (j === 0 && L.length > 2) { let gap = L[0].a + 6.2832 - L[L.length - 1].a; if (gap > 3.3) continue; } else if (L[j].a - L[i].a > 3.3) continue; for (let r = 0; r < 3; r++) { const a = V[i][r], b = V[j][r], c = V[i][r + 1], d = V[j][r + 1]; if (r) { put(a); put(c); put(b); } put(b); put(c); put(d); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    // le normali guardano fuori dal legno (giu = la faccia guarda in basso)
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if ((n.getY(i) < 0) !== !!giu) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g;
  }
  const caso = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // q: { y, n: [x,z], prof, su, giu } nello spazio del modello -> { tronco, tappi: [geometrie] }
  function incidi(D, q) {
    const p = D.p, R = q.r, x0 = R - q.prof, t = [-q.n[1], q.n[0]], X = (v) => (v[p] - q.x) * q.n[0] + (v[p + 2] - q.z) * q.n[1], fU = (v) => q.y + (X(v) - x0) * q.su - v[p + 1], fL = (v) => v[p + 1] - (q.y - (X(v) - x0) * q.giu);
    const out = [], cu = [], cl = [], lim = R * 2.1, hh = (R * 2.2 - x0) * Math.max(q.su, q.giu) + 0.05;
    for (const T of D.T) {
      if (T.every((v) => v[p + 1] > q.y + hh) || T.every((v) => v[p + 1] < q.y - hh) || T.some((v) => Math.hypot(v[p] - q.x, v[p + 2] - q.z) > lim) || T.every((v) => X(v) < x0)) { out.push(T); continue; }
      const a = taglia(T, fU, -1, cu); if (a) vent(a, out); const b = taglia(T, fU, 1); if (!b) continue; const c = taglia(b, fL, -1, cl); if (c) vent(c, out);
    }
    const ab = (L) => L.map((v) => [X(v), (v[p] - q.x) * t[0] + (v[p + 2] - q.z) * t[1]]).filter((v) => v[0] >= x0 - 1e-4), rnd = caso(q.seme || 7), caps = [];
    for (const [L, k, s] of [[cu, q.su, 1], [cl, q.giu, -1]]) { const P = ab(L); if (P.length < 4) return null; let m0 = 0, m1 = 0; for (const v of P) { const w = v[0] - x0 < R * 0.5 ? 1 : 0; if (w) { m0 = Math.min(m0, v[1]); m1 = Math.max(m1, v[1]); } } P.push([x0, m0], [x0, m1]);
      const g = coperchio(P, [x0, (m0 + m1) / 2], (x, z, h) => [q.x + q.n[0] * x + t[0] * z, q.y + s * (x - x0) * k + h, q.z + q.n[1] * x + t[1] * z], rnd, R * 0.13, s > 0); if (g) caps.push(g); }
    return { T: out, caps };
  }
  // spezza all'altezza y: sotto il ceppo, sopra l'albero che cade
  function spezza(D, q) {
    const p = D.p, f = (v) => v[p + 1] - q.y, su = [], giu = [], cut = [], lim = q.r * 2.1;
    for (const T of D.T) { const lon = T.some((v) => Math.hypot(v[p] - q.x, v[p + 2] - q.z) > lim); if (lon || T.every((v) => f(v) >= 0)) { (lon && T.every((v) => f(v) < 0) && T.every((v) => v[p + 1] < q.y * 0.6) ? giu : su).push(T); continue; } if (T.every((v) => f(v) <= 0)) { giu.push(T); continue; } const a = taglia(T, f, 1, cut), b = taglia(T, f, -1); if (a) vent(a, su); if (b) vent(b, giu); }
    const P = cut.map((v) => [v[p], v[p + 2]]); let c = [0, 0]; for (const v of P) { c[0] += v[0] / P.length; c[1] += v[1] / P.length; } const r1 = caso(91), r2 = caso(91), am = q.r * 0.5;
    return { su, giu, cs: coperchio(P, c, (x, z, h) => [x, q.y + h, z], r1, am, true), cg: coperchio(P, c, (x, z, h) => [x, q.y + h, z], r2, am, false) };
  }
  /* ---------------- albero ferito ---------------- */
  const ombra = (m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; }, I4 = new THREE.Matrix4();
  function copia(geo, m, c) { const im = new THREE.InstancedMesh(geo, m, 1); im.setMatrixAt(0, I4); if (c) { im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.array.set(c); } return ombra(im); }
  function crea(res) {
    const info = G.World.treeInfo[res.kind]; if (!info || !info.trunk || !res.entry || !res.chunk) return null;
    const e = res.entry, D = leggi(info.trunk), g = new THREE.Group(); g.position.set(e.m[12], e.m[13], e.m[14]); g.rotation.y = e.ry; g.scale.setScalar(e.s); g.updateMatrixWorld(true);
    const corp = info.scanMat || G.MAT.barkFor(info.leafTex), w = { res, g, D, info, n: 0, tronco: null, caps: [], scossa: 0, corp, colore: !info.scanMat && info.leafTex === 'secco' ? e.c || [1, 1, 1] : null };
    w.tronco = copia(info.trunk, corp, w.colore); g.add(w.tronco); if (info.leaves) g.add((w.foglie = copia(info.leaves, G.MAT.leaves[info.leafTex], e.c || [1, 1, 1])));
    G.scene.add(g); const a = res.chunk.data[res.kind], i = a ? a.indexOf(e) : -1; if (i >= 0) { a.splice(i, 1); G.World.markDirty(res.kind, res.chunk.cx, res.chunk.cz); }
    TA.list.set(res, w); return w;
  }
  const pulisci = (w) => { if (w.tronco.geometry !== w.info.trunk) w.tronco.geometry.dispose(); w.tronco.dispose(); for (const c of w.caps) { c.geometry.dispose(); w.g.remove(c); } w.caps = []; };
  function togli(w, rimetti) { pulisci(w); if (w.foglie) w.foglie.dispose(); G.scene.remove(w.g); TA.list.delete(w.res); const ch = w.res.chunk; if (rimetti && ch && ch.data[w.res.kind] && ch.resources.includes(w.res) && !ch.data[w.res.kind].includes(w.res.entry)) { ch.data[w.res.kind].push(w.res.entry); G.World.markDirty(w.res.kind, ch.cx, ch.cz); } }
  const _p = new V3();
  // a: lato colpito (angolo nel mondo), y: altezza nel mondo, frac: 0 appena toccato, 1 tagliato. Restituisce il punto colpito
  TA.colpo = function (res, a, y, frac) {
    let w = TA.list.get(res); if (!w) { if (TA.list.size >= MAX) togli(TA.list.values().next().value, true); w = crea(res); if (!w) return null; }
    const s = res.entry.s;
    if (!w.q) {
      const ly = (G.clamp(y, res.y + 0.45, res.y + 1.25) - res.entry.m[13]) / s, sz = sezione(w.D, ly, (w.info.radius || 0.3) * 3, [0, 0]); if (!sz || sz.r > 2) { togli(w, true); return null; }
      const la = a - res.entry.ry; w.q = { y: ly, x: sz.x, z: sz.z, r: sz.r, n: [Math.sin(la), Math.cos(la)], su: 0.85, giu: 0.22, seme: 7 + (Math.abs(res.x * 91 + res.z * 37) | 0) % 9000 };
    }
    w.n++; w.scossa = 0.45; w.q.prof = w.q.r * (0.42 + 1.0 * G.clamp(frac, 0, 1)); w.q.seme += 13;
    const o = incidi(w.D, w.q); if (!o) { togli(w, true); return null; }
    pulisci(w); w.g.remove(w.tronco); w.T = o.T; w.tronco = copia(scrivi(o.T, w.D.off), w.corp, w.colore); w.g.add(w.tronco); for (const c of o.caps) { const m = ombra(new THREE.Mesh(c, mat())); m.castShadow = false; w.g.add(m); w.caps.push(m); }
    return TA.punto(res);
  };
  TA.punto = function (res) { const w = TA.list.get(res); if (!w || !w.q) return null; const q = w.q, k = q.r - q.prof * 0.35; _p.set(q.x + q.n[0] * k, q.y + q.prof * 0.2, q.z + q.n[1] * k).applyMatrix4(w.g.matrixWorld); const a = Math.atan2(q.n[0], q.n[1]) + res.entry.ry; return { p: _p.clone(), out: new V3(Math.sin(a), 0.25, Math.cos(a)) }; };
  // l'albero cede: { perno, parti } per la caduta; il ceppo resta qui un poco
  TA.cade = function (res) {
    const w = TA.list.get(res); if (!w || !w.q || !w.T) return null; const q = w.q, s = spezza({ T: w.T, off: w.D.off, p: w.D.p }, q); if (!s.cs || !s.cg) { togli(w, false); return null; }
    const ce = new THREE.Group(); ce.position.copy(w.g.position); ce.rotation.copy(w.g.rotation); ce.scale.copy(w.g.scale); ce.add(copia(scrivi(s.giu, w.D.off), w.corp, w.colore)); ce.add(ombra(new THREE.Mesh(s.cg, mat())));
    const al = new THREE.Group(), pv = new V3(q.x, q.y, q.z).applyMatrix4(w.g.matrixWorld); al.scale.copy(w.g.scale); al.rotation.copy(w.g.rotation); al.position.copy(w.g.position).sub(pv); al.add(copia(scrivi(s.su, w.D.off), w.corp, w.colore)); al.add(ombra(new THREE.Mesh(s.cs, mat())));
    for (const c of w.caps) { const u = c.geometry.attributes.normal.getY(0) < 0; (u ? al : ce).add(new THREE.Mesh(c.geometry.clone(), mat())); }
    if (w.foglie) { w.g.remove(w.foglie); al.add(w.foglie); w.foglie = null; }
    togli(w, false); const perno = new THREE.Group(); perno.position.copy(pv); perno.add(al); G.scene.add(perno); G.scene.add(ce); TA.ceppi.push({ g: ce, t: 0 }); if (TA.ceppi.length > 8) butta(0); return perno;
  };
  TA.libera = (g) => g.traverse((o) => { if (o.isMesh && !Object.values(G.World.treeInfo).some((i) => i.leaves === o.geometry || i.trunk === o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  const butta = (i) => { const c = TA.ceppi.splice(i, 1)[0]; G.scene.remove(c.g); TA.libera(c.g); };
  // i materiali di tacche e crepe si preparano all'inizio, così il primo colpo non fa scatti
  let tt = 0, prova = null, pn = 0;
  function scalda() {
    if (pn > 4) return; if (!prova) { prova = new THREE.Group(); const g = new THREE.PlaneGeometry(1e-4, 1e-4); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); for (const m of [mat(), G.Crack.materiale()]) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = m === legno; prova.add(o); } G.scene.add(prova); }
    prova.position.copy(G.camera.position).addScaledVector(new V3(0, 0, -1).applyQuaternion(G.camera.quaternion), 3); if (++pn > 4) G.scene.remove(prova);
  }
  TA.update = function (dt) {
    scalda();
    for (const w of TA.list.values()) if (w.scossa > 0) { w.scossa -= dt; const k = Math.max(0, w.scossa), a = Math.sin(k * 60) * 0.006 * (k / 0.45); w.g.rotation.set(a * w.q.n[1], w.res.entry.ry, -a * w.q.n[0]); }
    for (let i = TA.ceppi.length - 1; i >= 0; i--) { const c = TA.ceppi[i]; c.t += dt; if (c.t > 24) c.g.position.y -= dt * 0.5; if (c.t > 27.5) butta(i); }
    if ((tt += dt) < 0.5) return; tt = 0; const P = G.Player.pos;
    for (const w of [...TA.list.values()]) { const ch = w.res.chunk, vivo = G.World.chunks.get(ch.key) === ch && ch.resources.includes(w.res); if (!vivo) togli(w, false); else if (Math.hypot(w.res.x - P.x, w.res.z - P.z) > 60) togli(w, true); }
  };
  TA.clear = () => { for (const w of [...TA.list.values()]) togli(w, false); while (TA.ceppi.length) butta(0); };
})();
