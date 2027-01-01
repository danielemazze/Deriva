'use strict';
/* ==========================================================
   Gesti degli attrezzi in prima persona: ascia, piccone, zappa, coltello.
   Da fermo l'attrezzo sta a destra; il colpo si carica, affonda e torna.
   Quello che succede (danno, schegge, suono) parte nel momento in cui
   l'attrezzo tocca, non quando premi il tasto.
   Le pose vengono dalle prove con le mani (tools/mani/rig.js).
   ========================================================== */
(function () {
  const G = globalThis.G, GE = (G.Gesti = { t: -1, calcio: 0 }), V = THREE.Vector3, Q = THREE.Quaternion;
  const MN = G.Mani, sm = (t) => t * t * (3 - 2 * t);
  // chiavi: [tempo, ...valori, curva] (s dolce, a accelera, d frena)
  function K(keys, t, from) {
    const val = (k) => k.slice(1, -1); if (t <= 0) return from || val(keys[0]);
    for (let i = 0; i < keys.length - 1; i++) { const b = keys[i + 1]; if (t > b[0]) continue; const a = i || !from ? val(keys[i]) : from, w = (t - keys[i][0]) / (b[0] - keys[i][0]), e = b[b.length - 1], u = e === 'a' ? Math.pow(w, 2.1) : e === 'd' ? 1 - (1 - w) ** 3 : sm(w); return a.map((x, j) => x + (b[j + 1] - x) * u); }
    return val(keys[keys.length - 1]);
  }
  const E = (rx, ry, rz) => { const q = new Q().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')); return [...new V(0, 1, 0).applyQuaternion(q).toArray(), ...new V(0, 0, -1).applyQuaternion(q).toArray()]; };
  const R0 = E(-0.10, 0.62, -0.10), R1 = E(-0.10, 0.55, -0.10), e = (t, x, y, z, rx, ry, rz, c) => [t, x, y, z, ...E(rx, ry, rz), c];
  // posizione della presa, direzione del manico, direzione del filo. colpo = momento dell'impatto, cd = attesa tra un colpo e l'altro
  const A = {
    ascia: { colpo: 0.23, cd: 0.54, calcio: [0, 1], k: [
      [0, 0.36, -0.35, -0.50, ...R0, 's'], [0.13, 0.25, -0.215, -0.42, 0.50, 0.58, -0.46, -0.42, 0.02, -0.90, 's'], [0.15, 0.255, -0.212, -0.415, 0.53, 0.575, -0.43, -0.39, 0.02, -0.92, 's'],
      [0.23, 0.235, -0.255, -0.515, -0.31, 0.46, -0.84, -0.95, -0.20, 0.23, 'a'], [0.26, 0.230, -0.257, -0.513, -0.33, 0.45, -0.83, -0.95, -0.20, 0.25, 'd'], [0.33, 0.235, -0.255, -0.508, -0.31, 0.47, -0.83, -0.95, -0.19, 0.23, 's'],
      [0.47, 0.27, -0.315, -0.47, -0.05, 0.62, -0.78, -0.90, -0.10, -0.30, 's'], [0.88, 0.36, -0.35, -0.50, ...R0, 's']] },
    piccone: { colpo: 0.25, cd: 0.56, calcio: [1, 0], k: [
      [0, 0.36, -0.35, -0.50, ...R1, 's'], e(0.14, 0.17, -0.05, -0.33, 0.72, -0.05, -0.18, 's'), e(0.16, 0.17, -0.04, -0.32, 0.78, -0.05, -0.20, 's'),
      e(0.25, 0.10, -0.345, -0.51, -1.00, 0.10, 0.14, 'a'), e(0.29, 0.10, -0.335, -0.50, -0.93, 0.10, 0.14, 'd'), e(0.38, 0.12, -0.335, -0.49, -0.88, 0.12, 0.14, 's'), [0.90, 0.36, -0.35, -0.50, ...R1, 's']] },
    zappa: { colpo: 0.26, cd: 0.60, calcio: [1, 0], k: [
      [0, 0.36, -0.36, -0.50, ...R1, 's'], e(0.16, 0.16, -0.08, -0.34, 0.50, 0, -0.10, 's'), e(0.26, 0.10, -0.30, -0.48, -1.14, 0.08, 0.10, 'a'), e(0.30, 0.10, -0.31, -0.48, -1.18, 0.08, 0.10, 'd'), e(0.48, 0.13, -0.31, -0.36, -1.02, 0.10, 0.12, 's'), [0.95, 0.36, -0.36, -0.50, ...R1, 's']] },
    coltello: { colpo: 0.15, cd: 0.42, calcio: [0, 0.4], k: [
      e(0, 0.33, -0.21, -0.46, -0.32, 0.35, -0.08, 's'), e(0.085, 0.34, -0.14, -0.38, -0.55, -0.65, -0.55, 's'), e(0.15, 0.03, -0.17, -0.52, -1.15, 0.55, 0.75, 'a'), e(0.20, -0.08, -0.20, -0.46, -1.05, 1.05, 0.95, 'd'), e(0.55, 0.33, -0.21, -0.46, -0.32, 0.35, -0.08, 's')] },
  };
  // dove sta la mano destra sul manico (scorre verso la testa quando si carica); diventa il decimo valore di ogni chiave
  const MANO = { ascia: [[0, 0.20], [0.14, 0.29], [0.23, 0.17], [0.47, 0.18], [0.88, 0.20]], piccone: [[0, 0.20], [0.15, 0.32], [0.25, 0.15], [0.90, 0.20]], zappa: [[0, 0.22], [0.16, 0.34], [0.26, 0.18], [0.95, 0.22]], coltello: [[0, 0], [1, 0]] };
  for (const n in A) for (const k of A[n].k) { const m = MANO[n]; let i = 0; while (i < m.length - 2 && k[0] > m[i + 1][0]) i++; k.splice(10, 0, m[i][1] + (m[i + 1][1] - m[i][1]) * G.clamp((k[0] - m[i][0]) / (m[i + 1][0] - m[i][0]), 0, 1)); A[n].una = n === 'coltello'; }
  GE.di = (id) => (id && /^(ascia|piccone|zappa|coltello)(_|$)/.test(id) && A[id.split('_')[0]]) || null;
  // l'attrezzo girato come lo tiene la mano
  GE.mesh = function (id) {
    const w = new THREE.Group(), g = G.Tools.build(id), k = id.split('_')[0]; if (!g) return null;
    if (k === 'ascia') g.rotation.y = -0.68; if (k === 'piccone') g.rotation.y = -0.38; if (k === 'zappa') g.rotation.y = -0.42;
    if (k === 'coltello' && g.children[0]) { g.children[0].rotation.set(0, Math.PI / 2, 0); g.children[0].position.set(0, 0, 0); }
    w.add(g); return w;
  };
  // parte un colpo: fn si chiama all'impatto. vel > 1 = più rapido
  GE.parte = function (P, a, fn, vel) { GE.a = a; GE.da = GE.ora ? GE.ora.slice() : null; GE.t = 0; GE.vel = vel || 1; GE.fn = fn; GE.id = P.held() && P.held().id; };
  GE.attesa = () => (GE.fn ? Math.max(0, (GE.a.colpo - GE.t) / GE.vel) : 0);
  GE.ferma = () => { GE.t = -1; GE.fn = null; GE.ora = null; GE.calcio = 0; };
  const X = new V(), Y = new V(), Z = new V(), M = new THREE.Matrix4(); let cur = null;
  GE.update = function (P, dt) {
    const it = P.held(), id = it ? it.id : null, a = GE.di(id);
    if (GE.fn && (GE.id !== id || G.UI.open || P.health <= 0)) GE.ferma(); // ha cambiato attrezzo a metà: il colpo non parte
    GE.calcio *= Math.exp(-14 * dt); if (!a) { if (cur) { cur = null; GE.ferma(); P.vmItem.position.set(0, 0, 0); P.vmItem.quaternion.identity(); } G.Mani.via(); return false; }
    const nuovo = cur !== a; if (nuovo) GE.sin = 0;
    if (cur !== a) { cur = a; GE.ora = null; GE.t = -1; GE.fn = null; }
    if (GE.t >= 0) { GE.t += dt * GE.vel; if (GE.fn && GE.t >= a.colpo) { const f = GE.fn; GE.fn = null; f(); } if (GE.t > a.k[a.k.length - 1][0]) GE.t = -1; }
    const k = (GE.ora = GE.t < 0 ? a.k[0].slice(1, -1) : K(a.k, GE.t, GE.da));
    Y.set(k[3], k[4], k[5]).normalize(); Z.set(-k[6], -k[7], -k[8]); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
    // campo visivo largo: la presa si sposta verso il bordo, così resta a destra
    const f = Math.pow(Math.tan(P.cam.fov * Math.PI / 360) / 0.57735, 0.75), ca = P._ferroVibra > 0 ? Math.sin(P._ferroVibra * 95) * 0.5 * P._ferroVibra : 0; if (P._ferroVibra > 0) P._ferroVibra -= dt;
    P.vmItem.position.set(k[0] * f + Math.sin(P.bob) * 0.012, k[1] * Math.sqrt(f) + Math.abs(Math.cos(P.bob)) * 0.015 + Math.sin(G.clock * 1.7) * 0.003, k[2]); P.vmItem.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); if (ca) P.vmItem.rotateZ(ca);
    P.vm.position.set(0, 0, 0); P.vmHolder.position.set(0, 0, 0); P.vmHolder.rotation.set(0, 0, 0);
    // la sinistra arriva sul manico quando si carica e lo lascia dopo il colpo
    const su = GE.t >= 0 && GE.t < a.colpo + 0.26 && !P.equip[0] ? 1 : 0; // con torcia, lanterna o scudo a sinistra si colpisce con la destra sola
    GE.sin = G.clamp((GE.sin || 0) + (su ? 1 : -1) * dt * (su ? 9 : 4.5), 0, 1); if (MN.g) MN.g.position.set(0, 0, 0);
    MN.tieni(P.vmItem.position, P.vmItem.quaternion, k[9], sm(GE.sin), a.una, f, GE.t < 0 && (nuovo || !MN.rest)); return true;
  };
  // l'attrezzo ha toccato qualcosa di duro: piccolo contraccolpo della visuale e vibrazione (la mira non si sposta)
  GE.tocca = function (P, f) { if (!GE.a) return; GE.calcio = f || 1; P._ferroVibra = 0.2; };
  GE.scuoti = function (cam) { if (GE.calcio < 0.02 || !GE.a) return; cam.rotateX(-GE.a.calcio[0] * GE.calcio * 0.02); cam.rotateY(GE.a.calcio[1] * GE.calcio * 0.014); };
})();
