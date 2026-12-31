'use strict';
/* ==========================================================
   Tempesta: ogni tanto (circa ogni mezz'ora di gioco) il vento
   cala di colpo, il cielo si chiude e arriva una burrasca vera.
   Quiete → piena → schiarita; poi il mare lascia roba in spiaggia.
   Quando parte lo decide chi ospita (stato in Climate.state: e = secondi
   dall'inizio, t = secondi che mancano, tm = secondi alla prossima).
   ========================================================== */
(function () {
  const G = globalThis.G, T = (G.Tempesta = { k: 0, gust: 0 });
  const R = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  T.QUIETE = 24; // secondi di calma prima del vento
  T.next = (first) => (first ? R(700, 1400) : R(1500, 2700));
  // forza 0–1 della tempesta e spinta del vento (negativa durante la quiete)
  T.force = (s) => G.smooth(T.QUIETE - 6, 80, s.e || 0) * (s.lock ? 1 : G.smooth(0, 45, s.t));
  T.wind = (s) => { const e = s.e || 0, q = G.smooth(0, 9, e) * (1 - G.smooth(T.QUIETE, 60, e)); return -3 * q + Math.max(7, 9 - G.WIND.level) * T.force(s); };
  T.on = () => G.Climate.state.kind === 'tempesta';

  /* ---------------- FULMINI ---------------- */
  // saetta ramificata: strisce rivolte verso chi guarda, con un alone; brilla e si spegne in due colpi morbidi
  let mat = null, bolts = [], lastF = -9;
  T.sky = new THREE.Vector4(0, 1, 0, 0); // lampo nelle nuvole: direzione e forza
  const soft = () => (G.settings.lampi === false ? 0.3 : 1);
  function boltMat() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uK: { value: 1 } }, vertexShader: 'attribute vec2 aS; varying vec2 vS; void main(){ vS = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uK; varying vec2 vS; void main(){ float s = abs(vS.x); float core = smoothstep(0.13, 0.04, s), halo = pow(max(1.0 - s, 0.0), 2.5) * 0.30; gl_FragColor = vec4((vec3(0.92, 0.95, 1.0) * core * 7.0 + vec3(0.45, 0.58, 1.0) * halo) * vS.y * uK, 0.0); }' });
  }
  function boltGeo(x, z, gy, top) {
    const pos = [], aS = [], idx = [], cam = G.camera.position, V = THREE.Vector3, d = new V(), v = new V(), s = new V();
    const path = (pts, w, b0, b1) => { const n = pts.length; for (let i = 0; i < n; i++) {
      d.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]); v.subVectors(pts[i], cam); s.crossVectors(d, v).normalize().multiplyScalar(w * (1 - 0.6 * i / n) * Math.max(1, v.length() / 90));
      const b = b0 + (b1 - b0) * (i / (n - 1)), o = pos.length / 3; pos.push(pts[i].x - s.x, pts[i].y - s.y, pts[i].z - s.z, pts[i].x + s.x, pts[i].y + s.y, pts[i].z + s.z); aS.push(-1, b, 1, b);
      if (i) idx.push(o - 2, o - 1, o, o - 1, o + 1, o); } };
    // linea spezzata tra due punti, con scarti che si dimezzano a ogni divisione
    const jag = (a, b, amp) => { let p = [a, b]; for (let k = 0; k < 6; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const m = p[i - 1].clone().lerp(p[i], R(0.4, 0.6)); m.x += R(-amp, amp); m.z += R(-amp, amp); m.y += R(-amp, amp) * 0.25; q.push(m, p[i]); } p = q; amp *= 0.60; } return p; };
    const main = jag(new V(x + R(-60, 60), top, z + R(-60, 60)), new V(x, gy, z), 34); path(main, 1.6, 0.75, 1);
    for (let k = 0, n = 4 + (Math.random() * 4 | 0); k < n; k++) { const p = main[2 + (Math.random() * (main.length - 10) | 0)], h = (p.y - gy) * R(0.25, 0.7); path(jag(p.clone(), new V(p.x + R(-1, 1) * h * 0.9, p.y - h, p.z + R(-1, 1) * h * 0.9), h * 0.16), 0.6, 0.6, 0.05); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 2)); g.setIndex(idx); return g;
  }
  function flashAt(x, y, z, k) { const c = G.camera.position; const v = new THREE.Vector3(x - c.x, Math.max(40, y - c.y), z - c.z).normalize(); T.sky.set(v.x, v.y, v.z, k * soft()); }
  // un fulmine a terra; near = colpisce qualcosa di alto lì vicino (mai il giocatore)
  T.bolt = function (P, near, at) {
    if (G.clock - lastF < 1.4 && !at) return; lastF = G.clock;
    let a = Math.random() * TAU, d = near ? R(35, 85) : R(130, 520), x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d, gy;
    if (at) { x = at[0]; z = at[1]; d = Math.hypot(x - P.pos.x, z - P.pos.z); }
    gy = Math.max(G.SEA, G.heightAt(x, z));
    if (near && !at) { let best = 0; G.World.nearby(x, z, 14, (r) => { if (r.type === 'tree' && (r.height || 6) > best && Math.hypot(r.x - P.pos.x, r.z - P.pos.z) > 25) { best = r.height || 6; x = r.x; z = r.z; } }); gy = Math.max(G.SEA, G.heightAt(x, z)) + best * 0.9; }
    if (!mat) mat = boltMat();
    const m = new THREE.Mesh(boltGeo(x, z, gy, 250 + R(0, 60)), mat.clone()); m.frustumCulled = false; m.renderOrder = 15; G.scene.add(m); bolts.push({ m, t: 0 });
    const c = G.Climate; c.flash = Math.max(c.flash, (d < 120 ? 1 : 0.75) * soft()); flashAt(x, 260, z, 1);
    if (d < 95) { if (G.Sea) G.Sea.shake = Math.max(G.Sea.shake || 0, 0.35); if (G.Part && G.settings.fx !== false) { for (let i = 0; i < 40; i++) G.Part.add({ k: 2, x, y: gy + 0.2, z, vx: R(-6, 6), vy: R(1, 9), vz: R(-6, 6), life: R(0.4, 1.5), s0: R(0.03, 0.08), s1: 0.01, c: [9, 6, 3], a: 1, drag: 0.6, g: 9 }); G.Part.smoke(x, gy + 0.3, z, 0, 0.5, 0, 8, [0.35, 0.35, 0.36], 1.4); } }
    if (G.Audio && G.Audio.thunder) G.Audio.thunder(d);
  };
  // lampo dentro le nuvole, senza saetta, col tuono lontano
  T.sheet = function (P) { if (G.clock - lastF < 1.4) return; lastF = G.clock; const a = Math.random() * TAU, d = R(300, 900); flashAt(P.pos.x + Math.cos(a) * d, 260, P.pos.z + Math.sin(a) * d, 0.8); G.Climate.flash = Math.max(G.Climate.flash, 0.28 * soft()); if (G.Audio && G.Audio.thunder && Math.random() < 0.7) G.Audio.thunder(d); };

  /* ---------------- PASSO CONTROVENTO ---------------- */
  T.walk = function (P) {
    if (T.k < 0.05 || P.underground || G.Climate._roofed) return 1;
    const v = P.vel, l = Math.hypot(v.x, v.z); if (l < 0.5) return 1;
    const wd = G.Climate.windDirAt(P.pos.x, P.pos.z), c = (v.x * Math.sin(wd) + v.z * Math.cos(wd)) / l;
    return 1 + T.k * (0.7 + T.gust * 0.5) * (c < 0 ? c * 0.3 : c * 0.1);
  };

  /* ---------------- COSE CHE VOLANO ---------------- */
  const acc = {}, every = (k, r, dt) => { acc[k] = Math.min(12, (acc[k] || 0) + r * dt); const n = acc[k] | 0; acc[k] -= n; return n; };
  const LEAF = [[0.20, 0.30, 0.08], [0.34, 0.36, 0.10], [0.38, 0.24, 0.10], [0.14, 0.22, 0.07]];
  function debris(dt, P) {
    if (G.settings.fx === false || !G.Part || P.underground || P.under) return;
    const c = G.camera.position, wd = G.Climate.windDirAt(c.x, c.z), sx = Math.sin(wd), cz = Math.cos(wd), k = T.k * (0.55 + T.gust * 0.6), hi = G.hiQ() ? 1 : G.lowQ() ? 0.35 : 0.6, near = G.Climate._roofed ? 9 : 3;
    const put = (r0, r1, w) => { const u = R(r0, r1), s = R(-w, w); return [c.x - sx * u + cz * s, c.z - cz * u - sx * s]; };
    const h0 = G.heightAt(c.x, c.z), cold = G.Climate.cur.snow > G.Climate.cur.rain, bi = G.biomeAt(c.x, c.z), sand = !cold && (bi === G.BIOME.DESERTO || (h0 > 0.4 && h0 < 2.2));
    if (h0 > 0.4 && !cold) for (let i = every('fo', (bi === G.BIOME.DESERTO ? 5 : 55) * k * hi, dt); i > 0; i--) { const [x, z] = put(near, 24, 15), g = G.World.groundAt(x, z); if (g < 0.6) continue; const v = R(9, 16);
      G.Part.add({ k: 4, x, y: g + R(0.2, 5), z, vx: sx * v + R(-2, 2), vy: R(-0.6, 2.4), vz: cz * v + R(-2, 2), life: R(1.4, 2.8), s0: R(0.035, 0.085), s1: 0.05, c: LEAF[Math.random() * 4 | 0], a: 1, drag: 0.05, g: 0.9, wob: 9, spin: 26 }); }
    // veli di pioggia, sabbia o neve che corrono col vento
    const col = cold ? [0.92, 0.95, 1] : sand ? [0.80, 0.66, 0.44] : [1.0, 0.95, 0.88];
    for (let i = every('ve', (sand || cold ? 16 : 11) * k * hi, dt); i > 0; i--) { const [x, z] = put(8, 34, 22), g = Math.max(G.SEA, G.World.groundAt(x, z)), v = R(11, 18);
      G.Part.add({ k: 0, x, y: g + R(0.2, sand ? 1.6 : 5), z, vx: sx * v, vy: sand ? 0.3 : -0.6, vz: cz * v, life: R(1.3, 2.4), s0: 1.2, s1: R(3, 5.5), c: col, a: sand ? 0.16 : 0.10, drag: 0, g: 0 }); }
    // il vento strappa la schiuma dalle creste
    if (G.waveHeight) for (let i = every('sp', 80 * k * hi, dt); i > 0; i--) { const [x, z] = put(-6, 34, 26); if (Math.hypot(x - c.x, z - c.z) < 6 || G.heightAt(x, z) > -0.6) continue; const y = G.waveHeight(x, z, G.clock), v = R(7, 13); if (y < G.SEA + 0.35 * G.waveAmp) continue;
      if (Math.random() < 0.55) G.Part.add({ k: 0, x, y: y + 0.15, z, vx: sx * v, vy: R(0.6, 2.2), vz: cz * v, life: R(0.7, 1.5), s0: 0.25, s1: R(1.2, 2.4), c: [1.5, 1.3, 1.1], a: 0.24, drag: 0.3, g: 1.6 });
      else for (let j = 0; j < 3; j++) G.Part.add({ k: 1, x: x + R(-0.4, 0.4), y: y + 0.2, z: z + R(-0.4, 0.4), vx: sx * v + R(-1, 1), vy: R(1.5, 4), vz: cz * v + R(-1, 1), life: R(0.5, 1.1), s0: R(0.014, 0.03), s1: 0.012, c: [0.95, 0.98, 1], a: 0.85, drag: 0.1, g: 9.8, st: 1 }); }
  }

  /* ---------------- DOPO: ROBA PORTATA DAL MARE ---------------- */
  T.beach = function (P) {
    const pool = ['assi', 'assi', 'assi', 'corda', 'corda', 'stoffa', 'cocco', 'conchiglia', 'chiodi', 'ferro_grezzo', 'vela', 'perla'], n0 = { assi: 4, corda: 2, stoffa: 2, cocco: 2, conchiglia: 3, chiodi: 4, ferro_grezzo: 2 };
    let n = 0; const seen = [];
    for (let i = 0; i < 500 && n < 7; i++) { const a = Math.random() * TAU, d = R(14, 150), x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d, h = G.heightAt(x, z);
      if (h < 0.35 || h > 1.5 || seen.some((s) => Math.hypot(s[0] - x, s[1] - z) < 7) || !(G.heightAt(x + 9, z) < 0 || G.heightAt(x - 9, z) < 0 || G.heightAt(x, z + 9) < 0 || G.heightAt(x, z - 9) < 0)) continue;
      const id = pool[Math.random() * pool.length | 0]; if (!G.ITEMS[id]) continue; seen.push([x, z]); n++; G.Drops.spawn({ id, n: 1 + (Math.random() * (n0[id] || 1) | 0) }, x, h + 0.5, z, 0, 0, 0); }
    return n;
  };

  /* ---------------- AGGIORNAMENTO ---------------- */
  let ph = '', forte = false;
  T.update = function (dt, P, playing) {
    const C = G.Climate, s = C.state, on = s.kind === 'tempesta';
    if (on && playing) s.e = (s.e || 0) + dt;
    const f = on ? T.force(s) : 0; T.k += (f - T.k) * Math.min(1, dt * 0.5); if (T.k < 0.003) T.k = 0;
    T.gust = Math.max(0, Math.sin(G.clock * 0.7) * 0.5 + Math.sin(G.clock * 1.9 + 1) * 0.3 + Math.sin(G.clock * 0.23) * 0.4);
    // avvisi, uguali per tutti i giocatori
    const now = !on ? '' : (s.e || 0) < T.QUIETE ? 'quiete' : 'piena';
    if (playing && now !== ph) {
      if (now === 'quiete') G.UI.toast('Il vento cala di colpo e il cielo si fa scuro: arriva una tempesta. Cerca un riparo', 'warn');
      else if (now === 'piena' && ph === 'quiete') G.UI.toast('La tempesta è qui! Stai lontano dal mare aperto', 'warn');
      else if (!now && forte) { forte = false; const n = G.Drops ? T.beach(P) : 0; G.UI.toast('La tempesta è passata' + (n > 2 ? ': il mare ha lasciato qualcosa sulle spiagge qui intorno' : ''), 'good'); }
    }
    ph = now; if (T.k > 0.5) forte = true;
    T.sky.w = Math.max(0, T.sky.w - dt * 3.2);
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; b.m.material.uniforms.uK.value = Math.exp(-b.t * 8) + (b.t > 0.17 ? 0.6 * Math.exp(-(b.t - 0.17) * 9) : 0); if (b.t > 0.7) { G.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); bolts.splice(i, 1); } }
    if (!playing || P.underground) return;
    const st = C.cur.storm;
    if (st > 0.5 && Math.random() < dt * (0.09 + T.k * 0.1) * st) T.bolt(P, T.k > 0.6 && Math.random() < 0.28);
    if (T.k > 0.15 && Math.random() < dt * 0.22 * T.k) T.sheet(P);
    if (T.k > 0.03) debris(dt, P);
  };
  T.reset = function () { T.k = T.on() ? T.force(G.Climate.state) : 0; ph = T.on() ? 'piena' : ''; forte = T.k > 0.5; for (const b of bolts) G.scene.remove(b.m); bolts = []; T.sky.w = 0; };
})();
