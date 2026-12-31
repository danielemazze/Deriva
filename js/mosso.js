'use strict';
/* ==========================================================
   Sfocatura di movimento (motion blur) di tutta l'immagine.
   - Il mondo si sfoca seguendo la telecamera: dalla profondità si
     ricava dov'era ogni punto nel fotogramma prima.
   - Quello che tieni in mano (e le mani) si muove per conto suo:
     ogni parte ha una scatola orientata e il proprio movimento, e
     lascia la scia anche fuori dalla sua sagoma.
   - La barca o il cavallo su cui stai restano nitidi.
   Se non si muove niente il passaggio non si fa: costo zero.
   Si spegne da Impostazioni, Grafica. Non c'è nei preset leggeri.
   ========================================================== */
(function () {
  const G = globalThis.G, M4 = THREE.Matrix4, V3 = THREE.Vector3, NP = 4;
  const MO = (G.Mosso = { on: false, extra: [], px: 0 });
  const arr = (f) => Array.from({ length: NP }, f);
  const u = {
    t: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uInvProj: { value: new M4() }, uProj: { value: new M4() }, uCam: { value: new M4() }, uVel: { value: new THREE.Vector2(0.5, 0.5) }, uF: { value: 0 },
    uN: { value: 0 }, uInv: { value: arr(() => new M4()) }, uMot: { value: arr(() => new M4()) }, uLo: { value: arr(() => new V3()) }, uHi: { value: arr(() => new V3()) }, uZ: { value: new Array(NP).fill(0.6) }, uAct: { value: new Array(NP).fill(0) },
    uPlat: { value: 0 }, uPInv: { value: new M4() }, uPMot: { value: new M4() }, uPLo: { value: new V3() }, uPHi: { value: new V3() },
  };
  let mat = null;
  MO.material = function () {
    return mat || (mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
      uniform sampler2D t; uniform highp sampler2D tDepth; uniform vec2 uRes, uVel; uniform mat4 uInvProj, uProj, uCam, uInv[${NP}], uMot[${NP}], uPInv, uPMot; uniform vec3 uLo[${NP}], uHi[${NP}], uPLo, uPHi; uniform float uZ[${NP}], uAct[${NP}], uF, uPlat; uniform int uN; varying vec2 vUv;
      vec3 vp(vec2 uv){ vec4 p = uInvProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      vec2 scr(vec4 p){ vec4 c = uProj * p; return c.xy / c.w * 0.5 + 0.5; }
      bool inside(vec3 q, vec3 lo, vec3 hi){ return all(greaterThan(q, lo)) && all(lessThan(q, hi)); }
      int part(vec3 p){ if (p.z < -2.2) return -1; for (int j = 0; j < ${NP}; j++) { if (j >= uN) break; if (inside((uInv[j] * vec4(p, 1.0)).xyz, uLo[j], uHi[j])) return j; } return -1; }
      vec3 dec(vec3 c){ return c * c; }
      vec2 lim(vec2 v, float m){ v.x *= uRes.x / uRes.y; float l = length(v); if (l > m) v *= m / l; v.x *= uRes.y / uRes.x; return v; }
      void main(){
        vec3 here = dec(texture2D(t, vUv).rgb), p = vp(vUv); int me = part(p);
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uF, vec2(0.06711056, 0.00583715)))) - 0.5;
        // movimento della parte a cui appartiene questo punto
        vec2 mine = vec2(0.0); for (int j = 0; j < ${NP}; j++) if (j == me && uAct[j] > 0.5) { vec4 o = uMot[j] * vec4(p, 1.0); if (o.z < -0.05) mine = lim((vUv - scr(o)) * uVel.y, 0.16); }
        // 1) il mondo (dietro all'attrezzo si guarda quello che c'è accanto)
        vec3 bp = me >= 0 ? p * (40.0 / max(-p.z, 0.05)) : p; bool plat = uPlat > 0.5 && inside((uPInv * vec4(bp, 1.0)).xyz, uPLo, uPHi);
        vec4 q = (plat ? uPMot : uCam) * vec4(bp, 1.0); vec2 v = q.z < -0.05 ? lim((vUv - scr(q)) * uVel.x, 0.045) : vec2(0.0);
        if (me >= 0 && length(mine) > length(v)) v = mine * 1.3;
        vec3 bg = here;
        if (length(v * uRes) > 0.7) { vec3 a = vec3(0.0); float w = 0.0; for (int i = 0; i < 9; i++) { vec2 s = vUv + v * ((float(i) + jit) / 8.0 - 0.5); if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) continue; if (uN > 0 && part(vp(s)) >= 0) continue; a += dec(texture2D(t, s).rgb); w += 1.0; } if (w > 0.5) bg = a / w; }
        // 2) quello che hai in mano: ogni punto raccoglie la scia della parte che gli passa davanti
        vec3 fg = vec3(0.0); float fa = 0.0;
        for (int j = 0; j < ${NP}; j++) { if (j >= uN) break;
          bool own = me == j; vec2 w = own ? mine : vec2(0.0);
          if (!own && uAct[j] > 0.5) { vec4 o = uMot[j] * vec4(p * (uZ[j] / max(-p.z, 1e-3)), 1.0); if (o.z < -0.05) w = lim((vUv - scr(o)) * uVel.y, 0.16); }
          if (length(w * uRes) < 0.7) { if (own) { fg = here; fa = 1.0; } continue; }
          vec4 a = vec4(0.0); for (int i = 0; i < 12; i++) { vec2 s = vUv + w * ((float(i) + jit) / 11.0 - 0.5); if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) continue; if (part(vp(s)) == j) a += vec4(dec(texture2D(t, s).rgb), 1.0); }
          a /= 12.0; fg = a.rgb + fg * (1.0 - a.a); fa = a.a + fa * (1.0 - a.a);
        }
        gl_FragColor = vec4(sqrt(fg + bg * (1.0 - fa)), 1.0);
      }`,
    }));
  };
  /* ---------------- MOVIMENTI ---------------- */
  const _b = new THREE.Box3(), _bb = new THREE.Box3(), _m = new M4(), _m2 = new M4(), _v = new V3(), _w = new V3();
  // scatola nelle coordinate dell'oggetto (si calcola una volta sola; quella della barca si rifà ogni tanto, perché cresce mentre la costruisci)
  function boxOf(o, pad, ttl) {
    if (o.userData.moBox && !(ttl && G.clock > o.userData.moT)) return o.userData.moBox; if (ttl) o.userData.moT = G.clock + ttl;
    o.updateMatrixWorld(true); _m.copy(o.matrixWorld).invert(); const B = new THREE.Box3();
    o.traverse((c) => { if (!c.geometry || c.isSprite) return; if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); _bb.copy(c.geometry.boundingBox).applyMatrix4(_m2.multiplyMatrices(_m, c.matrixWorld)); B.union(_bb); });
    if (B.isEmpty()) return null; B.expandByScalar(pad); return (o.userData.moBox = { lo: B.min.clone(), hi: B.max.clone() });
  }
  const prev = new Map(), PV = new M4(), PW = new M4(); let has = false, lastPos = new V3(), lastFov = 0, plat = null, platM = new M4(), fr = 0;
  const HORSE = { lo: new V3(-0.8, -0.1, -1.7), hi: new V3(0.8, 2.6, 1.7) }, BODY = { lo: new V3(-0.8, -0.1, -0.8), hi: new V3(0.8, 2.2, 0.8) };
  const TEST = [[0, 0], [-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]];
  const vis = (o) => { for (let c = o; c; c = c.parent) if (!c.visible) return false; return true; };
  // prima di disegnare la post-elaborazione: c'è qualcosa che si muove?
  MO.prepare = function (cam, dt, w, h) {
    const S = G.settings, pre = S.preset === 'custom' ? S.basePreset : S.preset, P = G.Player; let go = false; MO.px = 0;
    const ok = S.mosso !== false && !G.lowQ() && pre !== 'patata' && dt > 0;
    const same = has && lastFov === cam.fov && lastPos.distanceTo(cam.position) < Math.max(2, dt * 90);
    const parts = [];
    if (P && P.vm && ok) {
      for (const g of [P.vmItem, P.vmLItem]) if (g && g.children[0] && vis(g)) parts.push([g.children[0], boxOf(g.children[0], 0.012)]);
      for (const f of MO.extra) for (const x of f()) if (vis(x[0])) parts.push(x);
    }
    if (ok && same) {
      const k = Math.min(0.85, 0.015 / dt) * (S.mossoK === undefined ? 1 : S.mossoK); u.uVel.value.set(k * 0.7, k);
      u.uCam.value.multiplyMatrices(PV, cam.matrixWorld); u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uProj.value.copy(cam.projectionMatrix); u.uRes.value.set(w, h); u.uF.value = fr = (fr + 1) % 8;
      // spostamento massimo in pixel: agli angoli e al centro, vicino e lontano
      const pix = (m, x, y, z, sc) => { _v.set(x, y, 0.5).applyMatrix4(cam.projectionMatrixInverse); _v.multiplyScalar(-z / _v.z); _w.copy(_v).applyMatrix4(m); if (_w.z > -0.05) return 99; _w.applyMatrix4(cam.projectionMatrix); return Math.hypot((_w.x - x) * w, (_w.y - y) * h) * 0.5 * sc; };
      for (const [x, y] of TEST) for (const z of [2.5, 200]) MO.px = Math.max(MO.px, pix(u.uCam.value, x, y, z, k * 0.7));
      if (MO.px > 1.2) go = true;
      let n = 0;
      for (const [o, B] of parts) { if (n >= NP || !B) continue; const old = prev.get(o); if (!old) continue;
        _m.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); u.uInv.value[n].copy(_m).invert(); u.uMot.value[n].multiplyMatrices(old, u.uInv.value[n]); u.uLo.value[n].copy(B.lo); u.uHi.value[n].copy(B.hi);
        let mx = 0, z = 0; for (const a of [B.lo, B.hi]) { _w.set((B.lo.x + B.hi.x) / 2, a.y, (B.lo.z + B.hi.z) / 2); _v.copy(_w).applyMatrix4(_m); z += Math.max(0.12, -_v.z) / 2; if (_v.z > -0.12) continue; _w.copy(_v).applyMatrix4(u.uMot.value[n]); if (_w.z > -0.05) continue; _w.applyMatrix4(cam.projectionMatrix); _v.applyMatrix4(cam.projectionMatrix); mx = Math.max(mx, Math.hypot((_w.x - _v.x) * w, (_w.y - _v.y) * h) * 0.5 * k); }
        u.uZ.value[n] = z; u.uAct.value[n] = mx > 1 ? 1 : 0; if (mx > 1.2) go = true; MO.px = Math.max(MO.px, mx); n++; }
      u.uN.value = n;
      // la barca o il cavallo su cui stai, e il tuo personaggio in terza persona: girano con la telecamera, quindi restano nitidi
      const pl = !P ? null : P.boat ? P.boat.inner : P.mount && P.mount.rig ? P.mount.rig.root : P._tp && P.selfAv ? P.selfAv.g : null;
      const B = !pl ? null : P.boat ? boxOf(pl, 0.15, 3) : P.mount ? HORSE : BODY;
      if (B && plat === pl) { u.uPlat.value = 1; u.uPInv.value.copy(pl.matrixWorld).invert().multiply(cam.matrixWorld); u.uPMot.value.multiplyMatrices(platM, u.uPInv.value); u.uPLo.value.copy(B.lo); u.uPHi.value.copy(B.hi); } else u.uPlat.value = 0;
      if (pl) platM.multiplyMatrices(cam.matrixWorldInverse, pl.matrixWorld); plat = pl;
    }
    // si ricorda dov'era tutto
    if (dt > 0) { PV.copy(cam.matrixWorldInverse); has = true; lastFov = cam.fov; lastPos.copy(cam.position); const seen = new Set(); for (const [o] of parts) { seen.add(o); let m = prev.get(o); if (!m) prev.set(o, (m = new M4())); m.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); } for (const o of prev.keys()) if (!seen.has(o)) prev.delete(o); }
    return (MO.on = go);
  };
  MO.reset = function () { has = false; prev.clear(); plat = null; };
})();
