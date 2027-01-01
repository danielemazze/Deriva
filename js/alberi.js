'use strict';
/* ==========================================================
   Biomi vivi: quali alberi crescono, dove si raggruppano, quanto
   sono grandi e di che colore, secondo clima, quota e vicinanza
   ai vulcani. Ogni copia (instancing) porta con sé la sua tinta e
   la sua neve. Tutto dal seme del mondo: uguale per tutti.
   ========================================================== */
(function () {
  const G = globalThis.G, M = G.MODELS, V3 = THREE.Vector3;
  const AL = (G.Alberi = {});
  AL.N = { abete: 5, acacia: 3, gigante: 3, secco: 3 };

  /* ---------------- modelli nuovi ---------------- */
  // conifera folta: palchi di rami veri che pendono, più corti verso la punta
  function conifer(seed) {
    const rnd = G.mulberry32(seed), H = (9 + rnd() * 5) * (seed % 2 ? 1.2 : 1), slim = seed % 3 === 1 ? 0.72 : 1, tp = [new V3(0, -0.4, 0), new V3(0, H * 0.5, 0), new V3((rnd() - 0.5) * 0.3, H, 0)];
    const cards = [], R = Math.round(H * 1.5), low = 0.10 + rnd() * 0.10, cy = H * 0.45;
    for (let r = 0; r < R; r++) {
      const t = r / (R - 1), y = H * (low + (1 - low) * t * 0.985), rad = (Math.pow(1 - t, 0.85) * 3.0 + 0.42) * slim * (0.88 + rnd() * 0.24), n = Math.max(3, Math.round(6 - t * 3));
      for (let i = 0; i < n; i++) {
        const a = (i + (r % 2) * 0.5) / n * 6.283 + rnd() * 0.5, L = rad * (0.82 + rnd() * 0.36), g = new THREE.PlaneGeometry(L, L * 0.98, 2, 1), p = g.attributes.position, nn = g.attributes.normal, lift = 0.10 + t * 0.55 - rnd() * 0.12, dr = 0.40 - t * 0.22 + rnd() * 0.10, c = new Float32Array(p.count * 3), b = 0.86 + rnd() * 0.28;
        for (let k = 0; k < p.count; k++) { const u = p.getX(k) / L + 0.5, w = p.getY(k); p.setXYZ(k, u * L, lift * u * L - dr * u * u * L * 1.35 - Math.abs(w) * 0.30, w); const q = (0.42 + 0.68 * u) * b * (0.80 + 0.24 * t); c[k * 3] = q * 0.98; c[k * 3 + 1] = q; c[k * 3 + 2] = q * 0.95; }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.rotateY(a); g.translate(0, y, 0);
        for (let k = 0; k < p.count; k++) { const dx = p.getX(k), dy = (p.getY(k) - cy) * 0.35 + 1.1, dz = p.getZ(k), l = Math.hypot(dx, dy, dz) || 1; nn.setXYZ(k, dx / l, dy / l, dz / l); }
        cards.push(g);
      }
    }
    const lv = M.merge(cards), bc = [0.85, 0.8, 0.78];
    return { trunk: M.trunk(tp, 0.32, 0.05, 8, 5, bc), leaves: lv, trunkLod: M.trunk(tp, 0.32, 0.05, 4, 5, bc, 3), leavesLod: M.decimateCards(lv, 12, 2, 1.45), height: H + 0.6, radius: 0.38, leafTex: 'pine' };
  }
  // tronco con rami che si dividono; restituisce anche le punte
  function skeleton(rnd, H, r0, forks, spread, up, bc) {
    const G1 = [], G2 = [], tips = [], tube = (pts, a, b, s, l) => { G1.push(M.trunk(pts, a, b, s, 2.2, bc, l ? 3 : 5)); if (!l) G2.push(M.trunk(pts, a, b, 4, 2.2, bc, 2)); };
    const lean = new V3((rnd() - 0.5) * H * 0.16, H, (rnd() - 0.5) * H * 0.16); tube([new V3(0, -0.4, 0), new V3(lean.x * 0.2 + (rnd() - 0.5) * 0.3, H * 0.5, lean.z * 0.3), lean], r0, r0 * 0.62, 8);
    const grow = (p, d, L, r, k) => { const e = p.clone().addScaledVector(d, L), m = p.clone().lerp(e, 0.5).add(new V3((rnd() - 0.5) * L * 0.16, L * 0.05, (rnd() - 0.5) * L * 0.16)); tube([p, m, e], r, r * 0.55, k > 1 ? 6 : 4, k < 2); if (k <= 0) { tips.push(e); return; } const n = 2 + (rnd() < 0.45 ? 1 : 0); for (let i = 0; i < n; i++) { const a = rnd() * 6.283, q = d.clone().add(new V3(Math.cos(a) * spread, up * (0.4 + rnd() * 0.6), Math.sin(a) * spread)).normalize(); grow(e, q, L * (0.62 + rnd() * 0.2), r * 0.55, k - 1); } };
    const n = forks; for (let i = 0; i < n; i++) { const a = (i + rnd() * 0.5) / n * 6.283, d = new V3(Math.cos(a) * spread, up + rnd() * 0.3, Math.sin(a) * spread).normalize(); grow(lean, d, H * (0.36 + rnd() * 0.14), r0 * 0.5, 2 - (i % 2)); }
    return { t: M.merge(G1), l: M.merge(G2), tips, lean };
  }
  // acacia: ombrello piatto della savana e dei bordi del deserto
  function acacia(seed) {
    const rnd = G.mulberry32(seed), H = 2.6 + rnd() * 1.4, s = skeleton(rnd, H, 0.24, 3, 1.0, 0.62, [0.95, 0.82, 0.68]), lv = []; let top = 0; for (const t of s.tips) top = Math.max(top, t.y);
    const c = new V3(s.lean.x, top - 3.5, s.lean.z), pad = (x, y, z, w) => { const g = new THREE.PlaneGeometry(w, w); g.rotateX(-Math.PI / 2 + (rnd() - 0.5) * 0.5); g.rotateY(rnd() * 6.283); g.translate(x, y, z); const p = g.attributes.position, n = g.attributes.normal; for (let k = 0; k < p.count; k++) { const d = new V3(p.getX(k) - c.x, (p.getY(k) - c.y) * 1.3, p.getZ(k) - c.z).normalize(); n.setXYZ(k, d.x, d.y, d.z); } const j = 0.8 + rnd() * 0.35; M.colorize(g, 1.08 * j, j, 0.7 * j); lv.push(g); };
    for (const t of s.tips) { for (let i = 0; i < 4; i++) pad(t.x + (rnd() - 0.5) * 1.5, top + (rnd() - 0.5) * 0.45, t.z + (rnd() - 0.5) * 1.5, 1.7 + rnd() * 0.9); lv.push(...M.leafCluster(t.x, top - 0.1, t.z, 1.5, rnd, c, 1, [1.0, 0.95, 0.66])); }
    const L = M.merge(lv); return { trunk: s.t, leaves: L, trunkLod: s.l, leavesLod: M.decimateCards(L, 6, 2, 1.35), height: top + 0.4, radius: 0.32, leafTex: 'leavesBirch' };
  }
  // gigante della foresta pluviale: radici a contrafforte, chioma alta, liane
  function giant(seed) {
    const rnd = G.mulberry32(seed), H = 13 + rnd() * 4, bc = [0.80, 0.84, 0.72], pts = [new V3(0, -0.5, 0), new V3((rnd() - 0.5) * 0.6, H * 0.4, (rnd() - 0.5) * 0.6), new V3((rnd() - 0.5) * 1.2, H * 0.78, (rnd() - 0.5) * 1.2), new V3((rnd() - 0.5) * 1.6, H, (rnd() - 0.5) * 1.6)], A = [M.trunk(pts, 0.72, 0.30, 11, 5, bc)], B = [M.trunk(pts, 0.72, 0.30, 6, 5, bc, 4)], lv = [], c = new V3(pts[3].x, H * 0.93, pts[3].z);
    const nr = 5 + ((rnd() * 3) | 0); for (let i = 0; i < nr; i++) { const a = (i + rnd() * 0.4) / nr * 6.283, x = Math.cos(a), z = Math.sin(a), L = 1.5 + rnd() * 1.0, r = [new V3(x * 0.30, 2.1 + rnd() * 0.9, z * 0.30), new V3(x * 0.80, 0.75, z * 0.80), new V3(x * L, -0.25, z * L)]; A.push(M.trunk(r, 0.20, 0.13, 6, 1.4, bc, 5)); B.push(M.trunk(r, 0.20, 0.13, 3, 1.4, bc, 2)); }
    const nb = 7; for (let i = 0; i < nb; i++) { const t = 0.68 + 0.32 * i / nb, a = i * 2.4 + rnd(), L = 3.2 + rnd() * 1.8, s = new V3().lerpVectors(pts[2], pts[3], (t - 0.68) / 0.32), e = s.clone().add(new V3(Math.cos(a) * L, L * (0.22 + rnd() * 0.3), Math.sin(a) * L)), m = s.clone().lerp(e, 0.5).add(new V3(0, 0.4, 0)); A.push(M.trunk([s, m, e], 0.20, 0.07, 6, 2, bc, 4)); B.push(M.trunk([s, m, e], 0.20, 0.07, 3, 2, bc, 2));
      for (let k = 0; k < 7; k++) lv.push(...M.leafCluster(e.x + (rnd() - 0.5) * 3.0, e.y + (rnd() - 0.25) * 1.3, e.z + (rnd() - 0.5) * 3.0, 2.9 + rnd() * 1.1, rnd, c, 2, [0.9, 1, 0.88]));
      if (i % 2 === 0) { const y1 = e.y - 0.2, y0 = y1 - (4 + rnd() * 6), q = e.clone().lerp(s, 0.35 + rnd() * 0.3), li = [new V3(q.x, y1 - 0.4, q.z), new V3(q.x + (rnd() - 0.5) * 0.7, (y0 + y1) / 2, q.z + (rnd() - 0.5) * 0.7), new V3(q.x + (rnd() - 0.5) * 0.5, y0, q.z + (rnd() - 0.5) * 0.5)]; A.push(M.trunk(li, 0.035, 0.025, 4, 4, [0.5, 0.56, 0.34], 6)); for (let k = 0; k < 4; k++) { const w = k / 4, z = new V3().lerpVectors(li[0], li[2], w); lv.push(...M.leafCluster(z.x, z.y, z.z, 0.8 + rnd() * 0.5, rnd, c, 1, [0.95, 1.1, 0.8])); } } }
    for (let k = 0; k < 16; k++) { const a = rnd() * 6.283, r = rnd() * 2.6; lv.push(...M.leafCluster(pts[3].x + Math.cos(a) * r, H + rnd() * 1.6, pts[3].z + Math.sin(a) * r, 3.2 + rnd(), rnd, c, 2, [0.95, 1, 0.9])); }
    const L = M.merge(lv); return { trunk: M.merge(A), leaves: L, trunkLod: M.merge(B), leavesLod: M.decimateCards(L, 6, 3, 1.55), height: H + 2.5, radius: 0.85, leafTex: 'leavesOak' };
  }
  // albero morto: solo rami (vulcani, deserto, limite della neve)
  function dead(seed) { const rnd = G.mulberry32(seed), H = 2.2 + rnd() * 1.8, s = skeleton(rnd, H, 0.26, 3, 0.75, 0.8, [1, 1, 1]); let top = 0; for (const t of s.tips) top = Math.max(top, t.y); return { trunk: s.t, leaves: null, trunkLod: s.l, leavesLod: null, height: top, radius: 0.30, leafTex: 'secco' }; }

  AL.init = function (tree) {
    for (let v = 0; v < AL.N.abete; v++) tree('pine' + v, G.lowQ() || !(G.ACG && G.ACG.cards.abete) ? M.pine(300 + v) : conifer(300 + v));
    for (let v = 0; v < 3; v++) { tree('acacia' + v, acacia(3100 + v)); tree('gigante' + v, giant(3200 + v)); tree('secco' + v, dead(3300 + v)); }
  };
  // le foglie leggono tinta e neve di ogni copia
  AL.leafMat = function (m) {
    const o = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { o(sh, r);
      sh.vertexShader = 'varying float vSnw;\n' + sh.vertexShader.replace('#include <color_vertex>', `
        vSnw = 0.0;
        #ifdef USE_COLOR
          vColor = color;
        #else
          #ifdef USE_INSTANCING_COLOR
            vColor = vec3(1.0);
          #endif
        #endif
        #ifdef USE_INSTANCING_COLOR
          { vec3 ic = instanceColor; float sq = floor(ic.r / 8.0 + 1e-4); vSnw = sq / 8.0; ic.r -= sq * 8.0; vColor *= ic; }
        #endif`);
      sh.fragmentShader = 'varying float vSnw;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vSnw > 0.01) { vec2 q = floor(vWPos.xz * 2.6 + vWPos.y * 1.7); float n = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); float sn = vSnw * smoothstep(0.10, 0.62, vWN.y + (n - 0.5) * 0.5 + vSnw * 0.18); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94) * (0.86 + 0.2 * n), clamp(sn, 0.0, 0.93)); }`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { // la luce del sole attraversa le foglie: controluce si accendono
          float tr = pow(max(dot(normalize(vWPos - cameraPosition), inverseTransformDirection(directLight.direction, viewMatrix)), 0.0), 2.5);
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.05, 1.15, 0.45) * (0.16 + 0.95 * tr) * (1.0 - vSnw * 0.6) * RECIPROCAL_PI; reflectedLight.indirectDiffuse *= 1.22; }
        #endif`);
    }; return m; };

  /* ---------------- ciuffi: quattro modelli copiati migliaia di volte ---------------- */
  // 0 ciuffo verde, 1 graminacea con pennacchi, 2 carice larga (rive e giungla), 3 ciuffo rigido (quota, deserto, freddo)
  function tuft(v, sg) {
    const rnd = G.mulberry32(8800 + v), po = [], no = [], co = [], ix = [], n = [26, 30, 20, 34][v], HH = [0.62, 0.95, 0.85, 0.42][v], WW = [0.011, 0.008, 0.021, 0.006][v], ln = [0.42, 0.34, 0.55, 0.36][v], SG = sg || 4;
    const blade = (x, z, a, h, l, w, k0, k1, plume) => { const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, b = po.length / 3; for (let s = 0; s <= SG; s++) { const t = s / SG, r = l * h * t * t, y = h * t * (1 - 0.30 * l * t), q = w * (plume ? (t < 0.62 ? 0.35 : 2.6 * Math.sin((t - 0.6) / 0.4 * 3.0) + 0.3) : 1 - Math.pow(t, 1.7) * 0.96), k = k0 + (k1 - k0) * Math.pow(t, 0.8); for (const e of [-1, 1]) { po.push(x + dx * r + sx * q * e, y - 0.03, z + dz * r + sz * q * e); const L = Math.hypot(dx * 0.35 + sx * e * 0.4, 0.9, dz * 0.35 + sz * e * 0.4); no.push((dx * 0.35 + sx * e * 0.4) / L, 0.9 / L, (dz * 0.35 + sz * e * 0.4) / L); if (plume && t > 0.6) co.push(3.2 * k, 2.6 * k, 2.4 * k); else co.push(k, k, k); } } for (let s = 0; s < SG; s++) { const o = b + s * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } };
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 * 2.4 + rnd(), d = 0.02 + rnd() * 0.09, k = 0.8 + rnd() * 0.45; blade(Math.cos(a) * d, Math.sin(a) * d, a, HH * (0.55 + rnd() * 0.55), ln * (0.5 + rnd() * 1.1), WW * (0.8 + rnd() * 0.5), 0.10 * k, 1.12 * k); }
    if (v === 1) for (let i = 0; i < 7; i++) { const a = rnd() * 6.283; blade(Math.cos(a) * 0.04, Math.sin(a) * 0.04, a, HH * (1.15 + rnd() * 0.45), 0.16 + rnd() * 0.16, 0.0085, 0.5, 0.75 + rnd() * 0.3, true); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(po, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); g.setIndex(ix); return g;
  }
  AL.initSmall = function (addKind) {
    const std = (r) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: r });
    const mt = AL.leafMat(G.patch(std(0.62), { wind: { amp: 0.16, freq: 1.5, mode: 'tip', flutter: 0.012 }, key: 'ciuffo' })), mn = AL.leafMat(G.patch(std(0.38), { wind: { amp: 0.012, freq: 0.7, mode: 'anchor' }, key: 'ninfea' }));
    for (let v = 0; v < 4; v++) { const g = tuft(v); addKind('ciuffo' + v, [{ geo: g, lod: tuft(v, 2), lod2: G.LOD.thin(tuft(v, 1), 3, 2.1), mat: mt }], { near: 2, colors: true, split: true, nd: [11, 30] }); } for (let v = 0; v < 4; v++) addKind('ninfea' + v, [{ geo: G.Laghi.lily(60 + v), mat: mn }], { near: 2, colors: true });
  };
  // ciuffi e ninfee di un blocco
  AL.small = function (ch, add, clr, riv) {
    if (G.lowQ() || ch.maxH < 1.8) return; const C = G.CHUNK, FS = G.hiQ() ? 2.3 : 3.1, n = Math.floor(C / FS), x0 = ch.cx * C, z0 = ch.cz * C, B = G.BIOME, H = G.hash2, q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), sc = new V3(), m = new THREE.Matrix4(); const put = (x, y, z, ry, s) => m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), sc.set(s, s, s)).toArray(new Float32Array(16));
    const lakes = G.bigLakes(x0 + C / 2, z0 + C / 2, C * 0.75 + 30).length > 0;
    for (let gz = 0; gz < n; gz++) for (let gx = 0; gx < n; gx++) {
      const X = ch.cx * 1000 + gx + 610, Z = ch.cz * 1000 + gz + 610, r = H(X, Z, 101), x = x0 + (gx + H(X, Z, 102)) * FS, z = z0 + (gz + H(X, Z, 103)) * FS, v = H(X, Z, 104), id = `${ch.cx},${ch.cz},j,${gx},${gz}`;
      const lk = lakes ? G.bigLakeAt(x, z) : null;
      if (lk && lk.t < 1) { const cold = G.coldAt(x, z) > 0.4; if (!cold && lk.e > -7.5 && lk.e < -0.9 && r < 0.55 * S(-0.05, 0.35, G.nB(x * 0.07 + 3, z * 0.07))) add('ninfea' + ((v * 4) | 0), id, { m: put(x, lk.L.level + 0.012, z, v * 40, 1.0 + H(X, Z, 105) * 0.9), c: [1, 1, 1] }); else if (lk.e > -1.1 && v < 0.55 && r < 0.75 * S(-0.1, 0.3, G.nC(x * 0.09, z * 0.09 + 5))) add('reeds', id, { m: put(x, G.heightAt(x, z) - 0.05, z, v * 30, 0.75 + v * 0.7) }, { type: 'plant', sub: 'reed', x, y: G.heightAt(x, z), z, r: 0.4, hp: 1, height: 1.4 }); continue; }
      if (clr(x, z) || riv(x, z, 0.15)) continue; const h = G.heightAt(x, z); if (h < 2.0 || h > 34) continue; const ny = G.normalAt(x, z)[1]; if (ny < 0.74) continue;
      const b = AL.biome(x, z, v, H(X, Z, 106)), g = G.nB(x * 0.05 + 21, z * 0.05), shore = lk && lk.e < 5 ? 1 : 0; let k = -1, P = 0; G.biomeW(x, z, _w); const dry = _w[2];
      if (shore) { P = 0.55; k = v < 0.7 ? 2 : 1; } else if (b === B.PIANURA) { P = 0.10 + 0.34 * S(0, 0.4, g); k = v < 0.25 + dry * 0.5 ? 1 : 0; } else if (b === B.FORESTA) { P = 0.16 * AL.clear(x, z, b) + 0.10; k = v < 0.85 ? 0 : 1; } else if (b === B.GIUNGLA || b === B.PLUVIALE) { P = 0.26; k = v < 0.7 ? 2 : 0; } else if (b === B.DESERTO) { P = 0.05 + 0.20 * S(0.05, 0.4, g); k = v < 0.35 ? 1 : 3; } else if (b === B.MONTAGNA) { P = 0.22 * (1 - S(24, 34, h)); k = v < 0.8 ? 3 : 1; } else if (b === B.NEVE) { P = 0.12; k = 3; } else { P = 0.10 * (1 - S(14, 24, h)); k = 3; }
      if (r > P) continue; const l = 0.75 + H(X, Z, 107) * 0.5, hu = H(X, Z, 108), base = b === B.DESERTO ? [0.36, 0.27, 0.12] : b === B.NEVE ? [0.30, 0.28, 0.21] : b === B.VULCANO ? [0.075, 0.050, 0.034] : b === B.MONTAGNA ? [0.165, 0.150, 0.060] : b === B.GIUNGLA || b === B.PLUVIALE ? [0.050, 0.150, 0.040] : b === B.FORESTA ? [0.070, 0.150, 0.040] : G.lerpC([0.085, 0.170, 0.040], [0.250, 0.200, 0.070], S(0.35, 1, dry) * (0.5 + hu * 0.5)); if (k === 1 && b !== B.VULCANO) { base[0] += 0.05; base[1] += 0.03; }
      const c = [base[0] * l * (0.85 + hu * 0.3), base[1] * l, base[2] * l * (1.15 - hu * 0.3)]; if (b === B.NEVE) c[0] += 8 * 4; add('ciuffo' + k, id, { m: put(x, h - 0.02, z, v * 50, (0.75 + H(X, Z, 109) * 0.7) * (k === 2 && !shore ? 0.85 : 1)), c });
    }
  };

  /* ---------------- regole dei biomi ---------------- */
  const S = G.smooth, _w = [0, 0, 0, 0], _w2 = [0, 0];
  // i biomi si mescolano: ai confini ogni pianta "pesca" il bioma in un punto un po' spostato
  AL.biome = (x, z, a, b) => G.biomeAt(x + (a - 0.5) * 34, z + (b - 0.5) * 34);
  // radure: quanto bosco c'è davvero in un punto (0 = radura)
  AL.clear = function (x, z, b) { const B = G.BIOME; if (b === B.FORESTA) return S(-0.52, -0.22, G.nB(x * 0.017 + 11, z * 0.017)); if (b === B.GIUNGLA) return S(-0.72, -0.42, G.nB(x * 0.021 + 4, z * 0.021)); if (b === B.PLUVIALE) return S(-0.85, -0.6, G.nB(x * 0.02 + 7, z * 0.02)); if (b === B.MONTAGNA || b === B.NEVE) return S(-0.45, -0.05, G.nB(x * 0.022 + 23, z * 0.022)); return 1; };
  // boschetti nei prati
  const grove = (x, z) => S(0.24, 0.46, G.nC(x * 0.021 + 5, z * 0.021 - 3));
  AL.canopy = (x, z, b, k) => (b === G.BIOME.PIANURA ? Math.max(k * 0.5, grove(x, z) * 0.75) : k * AL.clear(x, z, b));
  const autumn = (x, z) => S(0.22, 0.42, G.nC(x * 0.0085 + 77, z * 0.0085 + 31));
  // densità di prima della 1.25: serve solo a capire quali alberi sono nuovi nei mondi già iniziati
  function oldP(b, h, r0, forest, hot) { const B = G.BIOME; if (h < 3.2) return b !== B.NEVE && b !== B.VULCANO && r0 < (b === B.DESERTO ? 0.12 : hot ? 0.55 : 0.1); return r0 < Math.min(0.97, ([0.07, 0.7 * (0.5 + forest), 0.95, 0.66 * (0.65 + forest * 0.7), 0.05, h < 30 ? 0.48 * (0.55 + forest) : 0, h < 26 ? 0.24 * (0.45 + forest) : 0, 0][b] || 0) * (b === B.PIANURA ? 1.05 : 1.3) * (forest > 0.55 ? 1.25 : 1)); }
  // un posto della griglia: albero (specie, taglia, tinta) o niente
  AL.at = function (cx, cz, gx, gz, TS) {
    const C = G.CHUNK, X = cx * 100 + gx, Z = cz * 100 + gz, H = G.hash2, r0 = H(X, Z, 1), x = cx * C + (gx + 0.15 + H(X, Z, 2) * 0.7) * TS, z = cz * C + (gz + 0.15 + H(X, Z, 3) * 0.7) * TS;
    if (Math.hypot(x - 4, z - 6) < 9) return null; const h = G.heightAt(x, z); if (h < 0.9) return null; const ny = G.normalAt(x, z)[1]; if (ny < 0.72) return null;
    const B = G.BIOME, a = H(X, Z, 71), c = H(X, Z, 72), b0 = G.biomeAt(x, z), b = AL.biome(x, z, a, c), v4 = H(X, Z, 4), v5 = H(X, Z, 5), v9 = H(X, Z, 9), hot = G.isHot(x, z), forest = G.nD(x * 0.012 + 50, z * 0.012) * 0.5 + 0.5, pk = (k, n) => k + ((v4 * n) | 0), VR = G.World.VAR;
    let kind = null, big = 1, P = 0; const cl = AL.clear(x, z, b);
    if (h < 3.2) { P = b === B.NEVE || b === B.VULCANO ? 0 : b === B.DESERTO ? 0.12 : hot ? 0.55 : 0.1; if (r0 < P) kind = pk('palm', VR.palm); }
    else {
      G.biomeW(x, z, _w); G.biomeW2(x, z, _w2);
      if (b === B.PIANURA) { const g = grove(x, z), dry = _w[2]; P = 0.035 + g * 0.62; const sp = G.nB(x * 0.013 + 9, z * 0.013); if (r0 < P) { kind = _w[0] > 0.03 && v5 < 0.75 ? pk('acacia', 3) : dry > 0.75 && g < 0.2 && v5 < 0.30 ? pk('acacia', 3) : sp > 0.18 ? (v5 < 0.82 ? pk('birch', VR.birch) : pk('oak', VR.oak)) : v5 < 0.86 ? pk('oak', VR.oak) : pk('pine', 5); if (kind.startsWith('oak') && g < 0.15) big = 1.3; } }
      else if (b === B.FORESTA) { P = Math.min(0.74, 0.70 * (0.45 + forest)) * cl; if (r0 < P) { const au = autumn(x, z), sp = G.nB(x * 0.011 - 6, z * 0.011 + 2) + (v5 - 0.5) * 0.5; kind = au > 0.5 ? (v5 < 0.6 ? pk('oak', VR.oak) : v5 < 0.92 ? pk('birch', VR.birch) : pk('pine', 5)) : sp > 0.05 ? pk('pine', 5) : sp > -0.18 ? pk('birch', VR.birch) : pk('oak', VR.oak); if (kind.startsWith('pine')) big = 1.12 + v9 * 0.42; } }
      else if (b === B.PLUVIALE) { P = 0.62 * cl; if (r0 < P) { kind = v5 < 0.16 ? pk('gigante', 3) : v5 < 0.30 ? pk('palm', VR.palm) : pk('oak', VR.oak); if (kind.startsWith('oak')) big = 1.2 + v9 * 0.55; else if (kind[0] === 'g') big = 0.85 + v9 * 0.35; } }
      else if (b === B.GIUNGLA) { P = Math.min(0.66, 0.62 * (0.62 + forest * 0.6)) * cl; if (r0 < P) { kind = v5 < 0.50 ? pk('palm', VR.palm) : v5 < 0.56 ? pk('gigante', 3) : pk('oak', VR.oak); if (kind.startsWith('oak')) big = 1.05 + v9 * 0.5; else if (kind[0] === 'g') big = 0.75 + v9 * 0.25; } }
      else if (b === B.DESERTO) { P = 0.055 + 0.09 * S(0.2, 0.5, G.nC(x * 0.02, z * 0.02 + 40)); if (r0 < P) kind = h < 5 && v5 < 0.4 ? pk('palm', VR.palm) : v5 < 0.50 ? pk('acacia', 3) : v5 < 0.80 && G.World.scanned ? 'faretra0' : pk('secco', 3); }
      else if (b === B.VULCANO) { P = h < 26 ? 0.085 : 0; if (r0 < P) { kind = pk('secco', 3); big = 0.8 + v9 * 0.5; } }
      else { const sn = b === B.NEVE, lim = sn ? 27 : 31; P = h < lim ? Math.min(0.85, (sn ? 0.46 : 0.66) * (0.5 + forest * 0.8)) * cl : 0; if (r0 < P) { kind = v5 < 0.90 || h > 17 ? pk('pine', 5) : v5 < 0.96 ? pk('birch', VR.birch) : pk('secco', 3); const al = S(14, lim, h); big = (1.12 - al * 0.74) * (0.9 + v9 * 0.25); if (al > 0.8 && v5 < 0.12) kind = pk('secco', 3); } }
      // vicino ai vulcani il bosco è bruciato
      if (kind && _w2[1] > 0.04 && v9 < S(0.02, 0.22, _w2[1])) { kind = pk('secco', 3); big = 1.1; }
    }
    if (!kind) return null;
    const ag = H(X, Z, 8), s = (ag < 0.20 ? 0.42 + ag * 1.6 : ag > 0.94 ? 1.25 + (ag - 0.94) * 5 : 0.8 + H(X, Z, 6) * 0.42) * big;
    return { kind, x, z, h, ny, s, ry: H(X, Z, 7) * 6.2832, b, c: AL.tint(kind.replace(/\d/, ''), x, z, h, b, H(X, Z, 73), H(X, Z, 74)), isNew: !(ny >= 0.8 && oldP(b0, h, r0, forest, hot)) };
  };
  // tinta di foglie e cespugli: bioma + macchie larghe + differenza da pianta a pianta
  const mul = (c, k) => { c[0] *= k[0]; c[1] *= k[1]; c[2] *= k[2]; };
  AL.tint = function (sp, x, z, h, b, r, q) {
    const B = G.BIOME, c = [1, 1, 1], n = G.nB(x * 0.018 + 90, z * 0.018), pine = sp === 'pine'; G.biomeW(x, z, _w); G.biomeW2(x, z, _w2);
    if (sp === 'secco') { const ash = S(0.02, 0.2, _w2[1]), l = b === B.DESERTO ? 1.35 : 0.8; const k = G.lerp(l, 0.10, ash) * (0.8 + r * 0.4); return [k * 1.02, k * 0.97, k * 0.92]; }
    if (b === B.PIANURA) mul(c, pine ? [1.0, 1.05, 0.85] : G.lerpC([1.02, 1.08, 0.74], [1.40, 1.12, 0.52], S(0.3, 1, _w[2]) * (0.45 + n * 0.5)));
    else if (b === B.FORESTA) mul(c, pine ? [0.86, 0.98, 0.84] : [0.88, 0.98, 0.74]);
    else if (b === B.PLUVIALE) mul(c, [0.70, 0.94, 0.66]);
    else if (b === B.GIUNGLA) mul(c, sp === 'palm' ? [0.90, 1.10, 0.76] : [0.86, 1.14, 0.58]);
    else if (b === B.DESERTO) mul(c, [1.30, 1.06, 0.58]);
    else if (b === B.MONTAGNA) mul(c, G.lerpC([0.82, 0.98, 0.92], [0.92, 0.92, 0.74], S(20, 31, h)));
    else if (b === B.NEVE) mul(c, [0.74, 0.88, 1.0]);
    if (sp === 'acacia') mul(c, [1.05, 0.98, 0.78]);
    // boschetti d'autunno
    if ((sp === 'oak' || sp === 'birch' || sp === 'bush') && b === B.FORESTA) { const a = autumn(x, z) * (r < 0.80 ? 1 : 0.15); if (a > 0) { const t = sp === 'birch' ? [2.5, 1.32, 0.30] : q < 0.36 ? [2.7, 0.78, 0.22] : q < 0.66 ? [2.5, 0.42, 0.20] : [2.4, 1.18, 0.26]; for (let i = 0; i < 3; i++) c[i] = G.lerp(c[i], t[i], a * (0.75 + 0.25 * q)); } }
    // cenere dei vulcani
    if (_w2[1] > 0.01) { const a = S(0.0, 0.3, _w2[1]) * 0.6; mul(c, [1 - a * 0.35, 1 - a * 0.5, 1 - a * 0.45]); }
    const l = (0.84 + r * 0.32) * (1 + n * 0.14), hu = (q - 0.5) * 0.16; c[0] = Math.min(3, c[0] * l * (1 + hu)); c[1] *= l; c[2] *= l * (1 - hu);
    const sn = sp === 'palm' ? 0 : Math.max(S(0.25, 0.7, _w2[0]), S(33, 46, h) * 0.8) * (0.72 + r * 0.28); c[0] += 8 * Math.round(G.clamp(sn, 0, 1) * 8);
    return c;
  };
  G.lerpC = (a, b, t) => { t = G.clamp(t, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  // mondi già iniziati: gli alberi nuovi non nascono dentro le tue costruzioni (si decide una volta sola)
  AL.load = function (builds) {
    const R = G.state.removed; if (R.has('alb:1')) return; R.add('alb:1'); const C = G.CHUNK, seen = new Set();
    for (const b of builds || []) { if (!isFinite(b.x) || !isFinite(b.z)) continue; for (const TS of [3.7, 4.9]) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const px = b.x + dx * TS, pz = b.z + dz * TS, cx = Math.floor(px / C), cz = Math.floor(pz / C), gx = Math.floor((px - cx * C) / TS), gz = Math.floor((pz - cz * C) / TS), id = `${cx},${cz},t,${gx},${gz}`; if (seen.has(id + TS)) continue; seen.add(id + TS); const t = AL.at(cx, cz, gx, gz, TS); if (t && t.isNew && Math.hypot(t.x - b.x, t.z - b.z) < 3.2) R.add(id); } }
  };
})();
