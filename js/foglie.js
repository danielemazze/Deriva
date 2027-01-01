'use strict';
/* ==========================================================
   Foglie secche che si staccano dagli alberi col vento.
   Ogni foglia vola come una foglia vera: di piatto l'aria la frena
   molto, di taglio poco, quindi scivola di lato a zig zag; alcune
   girano su se stesse. Le raffiche le portano via. Quando toccano
   terra si posano, restano un momento e spariscono.
   Senza vento non ne cade quasi nessuna.
   ========================================================== */
(function () {
  const G = globalThis.G, V3 = THREE.Vector3, MAX = 360;
  const FO = (G.Foglie = { list: [], dir: 0 });
  const R = (a, b) => a + Math.random() * (b - a);
  let M2 = null, acc = 0, near = [], nt = 0;
  // foglia vera: contorno (ovale o lobato), nervatura in rilievo, bordi arricciati, picciolo
  function forma(lob, seed) {
    const pos = [], col = [], idx = [], n = 11, w = (t) => { const b = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.27; return lob ? b * (1.12 + 0.42 * Math.sin(t * 21 + seed)) : b * (1 + 0.05 * Math.sin(t * 46)); };
    for (let i = 0; i <= n; i++) { const t = i / n, W = Math.max(0.004, w(t)), z = t - 0.5, arc = -0.16 * (z * z * 4) + 0.03 * Math.sin(t * 7 + seed);
      for (let k = -2; k <= 2; k++) { const u = k / 2; pos.push(u * W, arc + Math.abs(u) ** 1.6 * W * (0.42 + 0.35 * Math.sin(t * 9 + seed + k)), z); const c = k === 0 ? 1.28 : (Math.abs(k) === 2 ? 0.62 : 0.92) * (0.9 + 0.18 * Math.sin(t * 31 + k * 2 + seed)); col.push(c, c, c); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    const b = pos.length / 3; pos.push(-0.007, -0.15, -0.5, 0.007, -0.15, -0.5, 0.012, -0.21, -0.72, -0.004, -0.21, -0.72); for (let i = 0; i < 4; i++) col.push(0.6, 0.6, 0.6); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function init() {
    M2 = [forma(false, 1.3), forma(true, 2.1)].map((g) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.82, vertexColors: true }), MAX); m.frustumCulled = false; m.count = 0; m.receiveShadow = true;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(m); return m; });
  }
  // colori di foglia secca (lineari): marrone, ocra, ruggine, giallo spento, verde che ingiallisce
  const COL = [[0.33, 0.17, 0.065], [0.52, 0.28, 0.08], [0.50, 0.15, 0.045], [0.66, 0.45, 0.09], [0.36, 0.36, 0.08]], NO = new Set(['pine', 'palm', 'secco']);
  const livello = () => (G.Climate ? G.Climate.windLevel() : G.WIND.level);
  // raffica: il vento non è mai costante
  FO.raffica = (t) => G.clamp(0.55 + 0.45 * Math.sin(t * 0.43) + 0.35 * Math.sin(t * 1.07 + 1.9) + 0.18 * Math.sin(t * 2.3 + 4), 0.08, 1.6);
  FO.stacca = function (tr, forte) {
    const H = tr.height, a = R(0, 6.28), r = Math.sqrt(Math.random()) * Math.min(3.4, H * 0.30), birch = tr.sub === 'birch', dw = FO.dir, k = forte * 0.35;
    const c = COL[birch ? (Math.random() < 0.7 ? 3 : 1) : (Math.random() * COL.length) | 0], j = R(0.8, 1.2);
    FO.list.push({ f: birch ? 0 : Math.random() < 0.65 ? 1 : 0, p: new V3(tr.x + Math.cos(a) * r + Math.sin(dw) * k, tr.y + H * R(0.45, 0.86), tr.z + Math.sin(a) * r + Math.cos(dw) * k), v: new V3(), q: new THREE.Quaternion(),
      yaw: R(0, 6.28), yv: R(-1.4, 1.4), ph: R(0, 6.28), om: R(3.2, 5.4), am: R(0.45, 0.95), gira: Math.random() < 0.28 ? R(5, 11) * (Math.random() < 0.5 ? -1 : 1) : 0, rl: R(-0.3, 0.3), s: birch ? R(0.08, 0.12) : R(0.12, 0.19), c: [c[0] * j, c[1] * j, c[2] * j], t: 0, giu: -1, resta: R(1.6, 4), sd: R(0, 100) });
  };
  const _m = new THREE.Matrix4(), _s = new V3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _n = new V3(), UP = new V3(0, 1, 0), _vr = new V3();
  FO.update = function (dt, P, t) {
    const on = G.settings.fx !== false; if (!on && !FO.list.length) { if (M2) for (const m of M2) m.count = 0; return; } if (!M2) init();
    const wl = livello(), raf = FO.raffica(t), low = G.lowQ() ? 0.4 : 1, dir = (FO.dir = G.Climate ? G.Climate.windDirAt(P.pos.x, P.pos.z) : 0), ws = wl * 0.72 * raf, wx = Math.sin(dir) * ws, wz = Math.cos(dir) * ws;
    if (on && (nt -= dt) < 0) { nt = 1.2; near = []; const cam = G.camera.position; G.World.nearby(P.pos.x, P.pos.z, 26, (r) => { if (r.type === 'tree' && !NO.has(r.sub)) near.push(r); }); const ux = Math.sin(dir) * 6, uz = Math.cos(dir) * 6, d2 = (r) => (r.x - cam.x + ux) ** 2 + (r.z - cam.z + uz) ** 2; /* prima quelli sopravvento: le foglie ti passano davanti */ near.sort((a, b) => d2(a) - d2(b)); }
    if (on && near.length && !P.underground && dt > 0) {
      acc += dt * Math.min(1, near.length / 5) * (0.12 + Math.pow(wl / 10, 1.3) * 80 * raf * raf) * low; let k = 0;
      while (acc >= 1) { acc--; if (k++ < 12 && FO.list.length < MAX) { const tr = near[(Math.pow(Math.random(), 1.8) * near.length) | 0]; if (!G.state || !G.state.removed || !G.state.removed.has(tr.id)) FO.stacca(tr, ws); } }
    }
    const n = [0, 0], L = FO.list, cam = G.camera.position;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i]; o.t += dt; let fade = Math.min(1, o.t * 5);
      if (o.giu < 0) {
        // assetto: dondola (o gira su se stessa), con un po' di disordine portato dalle raffiche
        const tb = Math.sin(o.t * 1.7 + o.sd) * 0.5 + Math.sin(o.t * 3.9 + o.sd * 2) * 0.25; o.ph += dt * o.om * (1 + tb * 0.35); o.yaw += dt * (o.yv + tb * 1.6);
        const pit = o.gira ? o.ph * o.gira / o.om : Math.sin(o.ph) * o.am, rol = o.rl + Math.cos(o.ph * 0.5 + o.sd) * 0.35 + tb * 0.3;
        o.q.setFromEuler(_e.set(pit, o.yaw, rol, 'YXZ')); _n.copy(UP).applyQuaternion(o.q);
        // aria: vento più turbolenza; la resistenza è forte contro il piatto e debole di taglio
        _vr.set(o.v.x - wx * (0.75 + tb * 0.5) - Math.sin(o.t * 2.1 + o.sd) * ws * 0.18, o.v.y - ws * 0.10 * tb, o.v.z - wz * (0.75 + tb * 0.5) - Math.cos(o.t * 1.8 + o.sd) * ws * 0.18);
        const d = _vr.dot(_n), kp = 13, kt = 3.0; let h = Math.min(dt, 0.05);
        o.v.x -= (kp * d * _n.x + kt * (_vr.x - d * _n.x)) * h; o.v.y -= (9.8 + kp * d * _n.y + kt * (_vr.y - d * _n.y)) * h; o.v.z -= (kp * d * _n.z + kt * (_vr.z - d * _n.z)) * h;
        o.p.addScaledVector(o.v, h);
        if (o.gt === undefined || --o.gt < 0) { o.gt = o.p.y - (o.gy || 0) < 1 ? 1 : 6; o.gy = Math.max(G.World.groundAt(o.p.x, o.p.z), G.SEA - 0.02); o.lk = G.lakeLevelAt ? G.lakeLevelAt(o.p.x, o.p.z) : null; }
        const g = o.gy, lk = o.lk, y = lk !== null && lk !== undefined ? Math.max(g, lk) : g;
        if (o.p.y < y + 0.02) { o.p.y = y + 0.015; o.giu = 0; o.acqua = y > g + 0.02 || g <= G.SEA; const N = o.acqua ? [0, 1, 0] : G.normalAt ? G.normalAt(o.p.x, o.p.z) : [0, 1, 0]; o.q1 = new THREE.Quaternion().setFromUnitVectors(UP, _n.set(N[0], N[1], N[2]).normalize()).multiply(_q.setFromEuler(_e.set(R(-0.12, 0.12), o.yaw, R(-0.12, 0.12)))); }
        else if (o.t > 25) { L.splice(i, 1); continue; }
      } else {
        // a terra: si adagia, col vento forte striscia un poco, poi sparisce
        o.giu += dt; o.q.slerp(o.q1, Math.min(1, dt * 9)); const sl = Math.max(0, ws - 3.2) * 0.10 * Math.max(0, Math.sin(o.t * 2.3 + o.sd)); if (sl > 0.01 && !o.acqua) { o.p.x += Math.sin(dir) * sl * dt * 3; o.p.z += Math.cos(dir) * sl * dt * 3; o.p.y = G.World.groundAt(o.p.x, o.p.z) + 0.015; }
        const u = (o.giu - o.resta) / 1.1; if (u >= 1) { L.splice(i, 1); continue; } if (u > 0) { fade *= 1 - u; }
      }
      const m = M2[o.f], j = n[o.f]++; const s = o.s * fade * 1.25 * (1 + G.clamp((o.p.distanceTo(cam) - 7) / 12, 0, 1.1)); /* da lontano un po' più grandi, altrimenti non si vedono */ _m.compose(o.p, o.q, _s.set(s, s, s)); m.setMatrixAt(j, _m); m.instanceColor.setXYZ(j, o.c[0], o.c[1], o.c[2]);
    }
    M2.forEach((m, k) => { m.count = n[k]; if (n[k]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
  };
  FO.clear = () => { FO.list.length = 0; near = []; };
})();
