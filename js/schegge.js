'use strict';
/* ==========================================================
   Schegge: quello che salta via quando si rompe qualcosa.
   Legno: trucioli chiari e lunghi, pezzi di corteccia del colore
   dell'albero, segatura. Pietra: frammenti spigolosi del colore
   della roccia (o del minerale), polvere, scintille col ferro.
   Cadono, rimbalzano, restano un attimo a terra e spariscono.
   ========================================================== */
(function () {
  const G = globalThis.G, V3 = THREE.Vector3, MAX = 220;
  const SC = (G.Schegge = { list: [], coda: [] });
  const R = (a, b) => a + Math.random() * (b - a);
  let P3 = null; // i tre disegni: 0 truciolo, 1 piastra (corteccia, foglia), 2 frammento di pietra
  function init() {
    const rnd = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const flat = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
    const jit = (g, f) => { const p = g.attributes.position, m = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!m[k]) m[k] = f(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, ...m[k]); } return flat(g); };
    let q = rnd(77); const tr = jit(new THREE.BoxGeometry(1, 0.075, 0.2, 5, 1, 2), (x, y, z) => { const e = 1 - Math.pow(Math.abs(x) * 2, 2.6) * 0.86; return [x + (q() - 0.5) * 0.14, y * (0.6 + q() * 0.8) * (0.4 + e * 0.6) + x * x * 0.16, z * e * (0.7 + q() * 0.6) + (q() - 0.5) * 0.03]; });
    q = rnd(31); const pi = jit(new THREE.BoxGeometry(1, 0.13, 0.72, 3, 1, 3), (x, y, z) => { const r = Math.hypot(x, z * 1.3), k = r > 0.5 ? 0.78 : 1; return [x * k + (q() - 0.5) * 0.16, y * (0.6 + q() * 0.9) - z * z * 0.28, z * k + (q() - 0.5) * 0.14]; });
    q = rnd(9); const fr = jit(new THREE.IcosahedronGeometry(0.5, 0), (x, y, z) => { const k = 0.62 + q() * 0.62; return [x * k * 1.15, y * k * 0.62, z * k * 0.92]; });
    P3 = [[tr, 0.85, THREE.FrontSide], [pi, 0.95, THREE.FrontSide], [fr, 0.88, THREE.FrontSide]].map(([g, ro, side]) => {
      const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: ro, side }), MAX); m.frustumCulled = false; m.count = 0; m.receiveShadow = true;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(m); return m;
    });
  }
  const PIETRA = [[0.17, 0.17, 0.18], [0.40, 0.26, 0.14], [0.05, 0.05, 0.055], [0.17, 0.155, 0.13]], MIN = { carbone: [0.03, 0.03, 0.035], ferro_grezzo: [0.42, 0.17, 0.08], oro_grezzo: [0.90, 0.58, 0.12], ossidiana: [0.03, 0.025, 0.05] };
  const CORT = { oak: [0.20, 0.13, 0.08], birch: [0.60, 0.58, 0.54], pine: [0.26, 0.13, 0.07], palm: [0.24, 0.18, 0.12], secco: [0.24, 0.20, 0.16], gigante: [0.22, 0.13, 0.08] }, LEGNO = [0.62, 0.38, 0.17];
  SC.pietraA = (x, z) => { const b = G.biomeAt(x, z), B = G.BIOME; return PIETRA[b === B.DESERTO ? 1 : b === B.VULCANO ? 2 : b === B.MONTAGNA || b === B.NEVE ? 0 : 3]; };
  SC.cortecciaDi = (res) => CORT[res.sub] || CORT.oak;
  function getta(k, p, out, sp, col, s, life) {
    if (SC.list.length >= MAX * 2) SC.list.shift();
    const j = R(0.72, 1.22), a = R(0, 6.28), sx = Math.cos(a), sz = Math.sin(a), v = R(0.45, 1) * sp;
    SC.list.push({ k, p: new V3(p.x + R(-0.03, 0.03), p.y + R(-0.04, 0.04), p.z + R(-0.03, 0.03)), v: new V3(out.x * v + sx * sp * R(0.1, 0.8), out.y * v + R(0, 0.75) * sp, out.z * v + sz * sp * R(0.1, 0.8)),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R(0, 6), R(0, 6), R(0, 6))), ax: new V3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), w: R(6, 24), c: [col[0] * j, col[1] * j, col[2] * j], s, life: life || R(1.5, 3.2), t: 0, giu: 0 });
  }
  const sbuffo = (p, out, n, col, a, big) => { if (!G.Part || G.settings.fx === false) return; for (let i = 0; i < n; i++) G.Part.add({ k: 0, x: p.x + R(-0.05, 0.05), y: p.y + R(-0.05, 0.05), z: p.z + R(-0.05, 0.05), vx: out.x * R(0.2, 1.1) + R(-0.35, 0.35), vy: R(0.05, 0.6), vz: out.z * R(0.2, 1.1) + R(-0.35, 0.35), life: R(0.5, 1.15), s0: 0.05, s1: R(0.22, 0.5) * (big || 1), c: col, a, drag: 2.4, g: 0.25 }); };
  /* tipo: 'legno' | 'pietra' | 'foglie'; p: punto colpito; out: direzione in cui salta via
     o: { col, corteccia, n (quantità), rotto (ultimo colpo), ferro (scintille), dopo (secondi) } */
  SC.colpo = function (tipo, p, out, o) { o = o || {}; const e = { tipo, p: p.clone(), out: out.clone(), o, at: o.dopo || 0 }; if (e.at > 0) SC.coda.push(e); else esegui(e); };
  function esegui({ tipo, p, out, o }) {
    if (!P3) init(); const low = G.lowQ() || G.settings.fx === false ? 0.55 : 1, n = Math.round((o.n || 1) * (o.rotto ? 26 : 13) * low), F = o.rotto ? 1.3 : 1;
    if (tipo === 'legno') {
      for (let i = 0; i < n; i++) getta(0, p, out, R(1.6, 3.4) * F, LEGNO, R(0.014, 0.042) * (Math.random() < 0.2 ? 1.9 : 1) * F);
      if (o.corteccia) for (let i = 0; i < n * 0.55; i++) getta(1, p, out, R(1.2, 2.6) * F, o.corteccia, R(0.014, 0.034) * F);
      sbuffo(p, out, Math.round((o.rotto ? 9 : 4) * low), [0.42, 0.29, 0.16], 0.17, F);
    } else if (tipo === 'pietra') {
      const col = o.col || PIETRA[3];
      for (let i = 0; i < n * 2.8; i++) getta(2, p, out, R(1.5, 3.8) * F, o.minerale && Math.random() < 0.4 ? o.minerale : col, R(0.007, 0.022) * (Math.random() < 0.16 ? 2.4 : 1) * (o.rotto ? 1.6 : 1));
      sbuffo(p, out, Math.round((o.rotto ? 14 : 6) * low), [col[0] * 0.8 + 0.12, col[1] * 0.8 + 0.09, col[2] * 0.8 + 0.055], 0.15, o.rotto ? 1.9 : 1.1);
      if (o.ferro && G.Part && G.settings.fx !== false) for (let i = 0; i < 9 * low; i++) G.Part.add({ k: 2, x: p.x, y: p.y, z: p.z, vx: out.x * R(0.5, 3) + R(-1.8, 1.8), vy: out.y * 2 + R(-0.4, 2.4), vz: out.z * R(0.5, 3) + R(-1.8, 1.8), life: R(0.12, 0.38), s0: R(0.006, 0.013), s1: 0.002, c: [9, 4.2, 1.1], a: 1, g: 8 });
    } else for (let i = 0; i < n; i++) getta(1, p, out, R(1, 2.6), o.col || [0.16, 0.30, 0.08], R(0.03, 0.07), R(1.2, 2.4));
  }
  SC.minerale = (id) => MIN[id];
  const _m = new THREE.Matrix4(), _s = new V3(), _q = new THREE.Quaternion();
  SC.update = function (dt) {
    for (let i = SC.coda.length - 1; i >= 0; i--) if ((SC.coda[i].at -= dt) <= 0) esegui(SC.coda.splice(i, 1)[0]);
    if (!P3) return; const n = [0, 0, 0], L = SC.list, cam = G.camera.position;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i]; o.t += dt; if (o.t >= o.life) { L.splice(i, 1); continue; }
      if (!o.fermo) {
        o.v.y -= 9.8 * dt; o.v.multiplyScalar(Math.exp(-(o.k === 2 ? 0.25 : 1.1) * dt)); o.p.addScaledVector(o.v, dt); o.q.premultiply(_q.setFromAxisAngle(o.ax, o.w * dt));
        const g = G.World.groundAt ? G.World.groundAt(o.p.x, o.p.z) : G.heightAt(o.p.x, o.p.z);
        if (o.p.y < g + o.s * 0.15 && o.p.y > g - 1.2) { o.p.y = g + o.s * 0.15; o.giu++; o.v.set(o.v.x * 0.45, -o.v.y * (o.k === 2 ? 0.34 : 0.2), o.v.z * 0.45); o.w *= 0.45; if (o.giu > 3 || o.v.lengthSq() < 0.05) o.fermo = true; }
      }
      const m = P3[o.k], j = n[o.k]; if (j >= MAX) continue; n[o.k]++;
      const s = o.s * Math.min(1, (o.life - o.t) * 3.5) * G.smooth(0.10, 0.45, o.p.distanceTo(cam)) * (o.k === 2 ? 1 : 1.5);
      _m.compose(o.p, o.q, _s.set(s, s, s)); m.setMatrixAt(j, _m); m.instanceColor.setXYZ(j, o.c[0], o.c[1], o.c[2]);
    }
    P3.forEach((m, k) => { m.count = n[k]; if (n[k]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
  };
  SC.clear = () => { SC.list.length = 0; SC.coda.length = 0; };
})();
