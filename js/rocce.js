'use strict';
/* ==========================================================
   Rocce: forme generate col rumore, materiale fisico, gruppi
   posizionati seguendo il terreno, piante, collisioni vere.
   Tutto dipende solo dal seme del mondo: uguale per tutti.
   ========================================================== */
(function () {
  const G = globalThis.G;
  const RC = (G.Rocce = { info: {}, U: null });
  const FAM = ['masso', 'blocco', 'lastra', 'sperone'], NV = 6;
  RC.key = (f, v) => 'rk' + f + v;

  /* ---------------- rumore in tre dimensioni ---------------- */
  const h3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1640531) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519 | 0); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  function n3(x, y, z, s) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
    const L = (p, q, t) => p + (q - p) * t; return L(L(L(h3(i, j, k, s), h3(i + 1, j, k, s), a), L(h3(i, j + 1, k, s), h3(i + 1, j + 1, k, s), a), b), L(L(h3(i, j, k + 1, s), h3(i + 1, j, k + 1, s), a), L(h3(i, j + 1, k + 1, s), h3(i + 1, j + 1, k + 1, s), a), b), c);
  }
  const _w = [0, 0, 0]; // celle irregolari: [distanza dal bordo, numero della cella, inclinazione della sua faccia]
  function cell3(x, y, z, s) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let f1 = 9, f2 = 9, id = 0, X = 0, Y = 0, Z = 0;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b, w = k + c, r = h3(u, v, w, s), dx = u + r - x, dy = v + h3(u, v, w, s + 1) - y, dz = w + h3(u, v, w, s + 2) - z, d = dx * dx + dy * dy + dz * dz; if (d < f1) { f2 = f1; f1 = d; id = h3(u, v, w, s + 3); X = dx; Y = dy; Z = dz; } else if (d < f2) f2 = d; }
    _w[0] = Math.sqrt(f2) - Math.sqrt(f1); _w[1] = id; const a = id * 40, b = id * 171; _w[2] = X * Math.sin(a) + Y * Math.cos(b) + Z * Math.cos(a); return _w;
  }

  /* ---------------- forma: tre scale di deformazione ---------------- */
  function shaper(fam, seed) {
    const rnd = G.mulberry32(seed), R = (a, b) => a + rnd() * (b - a), P = [], pl = (x, y, z, d) => { const l = Math.hypot(x, y, z); P.push([x / l, y / l, z / l, d]); };
    const cy = [0.26, 0.28, 0.10, 0.55][fam], K = [0.05, 0.012, 0.010, 0.016][fam], B = [0.20, 0.09, 0.08, 0.15][fam], CH = [0.05, 0.085, 0.07, 0.13][fam], LA = [0.025, 0.055, 0.13, 0.08][fam], LF = [3.2, 3.6, 10, 3.4][fam], WF = [1.7, 1.9, 1.8, 1.7][fam], FC = [0.05, 0.065, 0.04, 0.10][fam];
    if (fam === 0) for (let i = 0; i < 13; i++) pl(R(-1, 1), R(-0.35, 1), R(-1, 1), R(0.74, 1.02));
    else if (fam === 1) { const a = R(0, 6.28), t = R(-0.18, 0.18), c = Math.cos(a), s = Math.sin(a); pl(c, t, s, R(0.72, 1)); pl(-c, R(-0.1, 0.25), -s, R(0.72, 1)); pl(-s, R(-0.1, 0.2), c, R(0.55, 0.85)); pl(s, -t, -c, R(0.55, 0.85)); pl(R(-0.25, 0.25), 1, R(-0.25, 0.25), R(0.42, 0.75)); for (let i = 0; i < 6; i++) pl(R(-1, 1), R(0.0, 1), R(-1, 1), R(0.70, 0.95)); }
    else if (fam === 2) { pl(R(-0.07, 0.07), 1, R(-0.07, 0.07), R(0.17, 0.36)); for (let i = 0, a = R(0, 6.28); i < 7; i++) { a += R(0.6, 1.2); pl(Math.cos(a), R(-0.25, 0.35), Math.sin(a), R(0.66, 1.02)); } }
    else { for (let i = 0, a = R(0, 6.28); i < 8; i++) { a += R(0.5, 1.1); pl(Math.cos(a), R(0.02, 0.36), Math.sin(a), R(0.50, 0.82)); } for (let i = 0, a = R(0, 6.28); i < 4; i++) { a += R(1.2, 2.0); const q = R(0.5, 1.5); pl(Math.cos(a) * q, 1, Math.sin(a) * q, R(0.95, 1.35)); } }
    pl(0, -1, 0, cy + 0.55);
    const bt = [0.12, 0.12, 0.05, 0.35][fam], bx = R(-bt, bt), bz = R(-bt, bt), sd = seed * 13;
    const o = { x: 0, y: 0, z: 0, k: 0 };
    return function (x, y, z) {
      // grande: solido tagliato da piani (facce e spigoli), poi una spinta morbida che ne rompe la simmetria
      let s = 0, m = 9; for (const p of P) { const d = x * p[0] + y * p[1] + z * p[2]; if (d > 0.02) { const r = p[3] / d; if (r < m) m = r; } }
      for (const p of P) { const d = x * p[0] + y * p[1] + z * p[2]; if (d > 0.02) s += Math.exp(-(p[3] / d - m) / K); } let r = m - K * Math.log(s);
      let X = x * r, Y = y * r, Z = z * r;
      r += (n3(X * 1.1 + 5, Y * 1.1, Z * 1.1, sd) - 0.5) * B + (n3(X * 2.6, Y * 2.6, Z * 2.6, sd + 1) - 0.5) * B * 0.25;
      // media: strati che sporgono, blocchi scheggiati, crepe
      const t = (Y + X * bx + Z * bz) * LF + n3(X * 1.4, Y * 1.4, Z * 1.4, sd + 2) * 1.1, bi = Math.floor(t), bf = t - bi, lc = 1 - G.smooth(0.0, 0.13, Math.min(bf, 1 - bf));
      const w = cell3(X * WF, Y * WF * 0.8, Z * WF, sd + 3), cc = 1 - G.smooth(0.0, 0.10, w[0]), id = w[1];
      r += (h3(bi, 3, 7, sd) - 0.45) * LA - lc * LA * 0.22 + (id - 0.5) * CH + w[2] * FC - cc * CH * 0.42;
      const w2 = cell3(X * 5.2 + 3, Y * 5.2, Z * 5.2, sd + 8); r += ((w2[1] - 0.5) * 0.030 + w2[2] * 0.026) * (fam ? 1 : 0.55);
      // piccola: grana
      r += (n3(X * 7, Y * 7, Z * 7, sd + 5) - 0.5) * 0.022 + (n3(X * 17, Y * 17, Z * 17, sd + 6) - 0.5) * 0.016;
      X = x * r; Y = y * r + cy; Z = z * r;
      // la base si allarga ed entra nel terreno
      const f = 1 + 0.07 * G.smooth(0.35, -0.35, Y); o.x = X * f; o.y = Y; o.z = Z * f; o.k = Math.max(lc * 0.65 * Math.min(1, LA * 14), cc * 0.9); return o;
    };
  }
  function mesh(shape, detail) {
    const src = new THREE.IcosahedronGeometry(1, detail), sp = src.attributes.position, map = new Map(), idx = [], pos = [], cr = [];
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), k = Math.round(x * 5e3) * 1e9 + Math.round(y * 5e3) * 2e4 + Math.round(z * 5e3); let v = map.get(k); if (v === undefined) { map.set(k, (v = pos.length / 3)); const o = shape(x, y, z); pos.push(o.x, o.y, o.z); cr.push(o.k); } idx.push(v); }
    src.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const n = cr.length, N = g.attributes.normal.array, nb = Array.from({ length: n }, () => []); for (let i = 0; i < idx.length; i += 3) for (let a = 0; a < 3; a++) nb[idx[i + a]].push(idx[i + (a + 1) % 3]);
    // curvatura: positiva negli incavi (più scuri), negativa sugli spigoli (più chiari e consumati)
    let c = new Float32Array(n); for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0, L = 0; for (const j of nb[i]) { const a = pos[j * 3] - pos[i * 3], b = pos[j * 3 + 1] - pos[i * 3 + 1], d = pos[j * 3 + 2] - pos[i * 3 + 2]; x += a; y += b; z += d; L += Math.hypot(a, b, d); } c[i] = (x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2]) / (L || 1); }
    let q = c; for (let p = 0; p < 2; p++) { const e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = q[i]; for (const j of nb[i]) s += q[j]; e[i] = s / (nb[i].length + 1); } q = e; }
    const K = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = c[i] * 0.55 + q[i] * 1.5; K[i * 3] = G.clamp(1 - Math.max(0, v) * 2.6, 0.15, 1); K[i * 3 + 1] = G.clamp(-v * 2.4 - 0.08, 0, 1); K[i * 3 + 2] = cr[i]; }
    g.setAttribute('aR', new THREE.BufferAttribute(K, 3)); g.userData.nb = nb; return g;
  }
  // ghiaia: tanti sassi piccoli tagliati, sparsi e mezzi interrati
  function gravel(seed, det) {
    const rnd = G.mulberry32(seed), R = (a, b) => a + rnd() * (b - a), pos = [], nor = [], kk = [], n = 15 + ((rnd() * 9) | 0), e = new THREE.Euler(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const sh = shaper(rnd() < 0.5 ? 0 : 1, seed * 7 + i), g = mesh(sh, det), s = 0.035 + Math.pow(rnd(), 2.2) * 0.13, a = R(0, 6.28), d = Math.pow(rnd(), 0.7) * 0.85; e.set(R(-0.4, 0.4), R(0, 6.28), R(-0.4, 0.4)); m.compose(new THREE.Vector3(Math.cos(a) * d, -0.12 * s, Math.sin(a) * d), q.setFromEuler(e), new THREE.Vector3(s, s, s)); g.applyMatrix4(m); const f = g.toNonIndexed(); pos.push(...f.attributes.position.array); nor.push(...f.attributes.normal.array); kk.push(...f.attributes.aR.array); g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(kk, 3)); return g;
  }
  // profilo per le collisioni (raggio per angolo e altezza, altezza della cima) e punti dove attaccare le piante
  const AN = 24, HB = 10, HG = 26, HR = 1.45;
  function study(g, seed) {
    const p = g.attributes.position.array, N = g.attributes.normal.array, K = g.attributes.aR.array, n = p.length / 3, nb = g.userData.nb, rnd = G.mulberry32(seed + 77); let H = 0, r = 0, rc = 0;
    for (let i = 0; i < n; i++) { H = Math.max(H, p[i * 3 + 1]); if (Math.abs(p[i * 3 + 1] - 0.05) < 0.12) { r += Math.hypot(p[i * 3], p[i * 3 + 2]); rc++; } } r /= rc || 1;
    const out = new Float32Array(AN * HB), hg = new Float32Array(HG * HG).fill(-9);
    for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; if (y > -0.2) { const a = Math.floor((Math.atan2(z, x) / 6.28319 + 1) * AN) % AN, b = Math.min(HB - 1, Math.max(0, Math.floor(y / H * HB))); out[b * AN + a] = Math.max(out[b * AN + a], Math.hypot(x, z)); } const u = Math.floor((x / HR + 1) * HG / 2), v = Math.floor((z / HR + 1) * HG / 2); if (u >= 0 && v >= 0 && u < HG && v < HG) hg[v * HG + u] = Math.max(hg[v * HG + u], y); }
    for (let b = HB - 2; b >= 0; b--) for (let a = 0; a < AN; a++) if (!out[b * AN + a]) out[b * AN + a] = Math.max(out[(b + 1) * AN + a], (out[b * AN + (a + 1) % AN] + out[b * AN + (a + AN - 1) % AN]) / 2);
    for (let t = 0; t < 2; t++) { const c = hg.slice(); for (let v = 1; v < HG - 1; v++) for (let u = 1; u < HG - 1; u++) { const i = v * HG + u; if (c[i] > -8) continue; let s = 0, k = 0; for (const j of [-1, 1, -HG, HG]) if (c[i + j] > -8) { s += c[i + j]; k++; } if (k > 1) hg[i] = s / k; } }
    // muschio in alto, felci negli incavi, erba lungo la base, edera che scende dalla cima
    const top = [], cre = [], base = [], ivy = []; let hi = 0; for (let i = 0; i < n; i++) if (p[i * 3 + 1] > p[hi * 3 + 1]) hi = i;
    for (let i = 0; i < n; i++) { const y = p[i * 3 + 1], ny = N[i * 3 + 1]; if (y > 0.08 && ny > 0.35) top.push(i); if (y > 0.05 && y < H * 0.8 && ny > 0.2 && K[i * 3] < 0.72) cre.push(i); if (Math.abs(y - 0.02) < 0.07) base.push(i); }
    const mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }; mix(top); mix(cre); mix(base);
    for (let t = 0; t < 16; t++) { let c = top.length ? top[(rnd() * top.length) | 0] : hi; const path = []; const dx = rnd() * 0.12 - 0.06, dz = rnd() * 0.12 - 0.06; for (let k = 0; k < 60 && p[c * 3 + 1] > 0.02; k++) { path.push(c); let best = -1, bs = 1e9; for (const j of nb[c]) { if (path.includes(j)) continue; const s = p[j * 3 + 1] + p[j * 3] * dx + p[j * 3 + 2] * dz + rnd() * 0.035; if (s < bs) { bs = s; best = j; } } if (best < 0) break; c = best; } if (path.length > 5) ivy.push(path); }
    delete g.userData.nb; return { H, r, out, hg, p, N, top: top.slice(0, 260), cre: cre.slice(0, 40), base: base.slice(0, 70), ivy };
  }

  /* ---------------- materiale ---------------- */
  const LAYERS = ['granito', 'arenaria', 'basalto', 'bosco'];
  RC.loadTex = async function (base, img, mk) {
    const ims = await Promise.all(LAYERS.flatMap((k) => [img(base + 'r_' + k + '.jpg'), img(base + 'r_' + k + '_n.jpg'), img(base + 'r_' + k + '_a.jpg')])); if (ims.some((i) => !i)) return;
    const cs = ims[0].width, ns = ims[1].width, cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), read = (im, s) => { cv.width = cv.height = s; x.drawImage(im, 0, 0, s, s); return x.getImageData(0, 0, s, s).data; };
    const C = new Uint8Array(cs * cs * 16), N = new Uint8Array(ns * ns * 16);
    for (let i = 0; i < 4; i++) {
      const n = read(ims[i * 3 + 1], ns), a = read(ims[i * 3 + 2], ns), o = i * ns * ns * 4; for (let p = 0; p < n.length; p += 4) { N[o + p] = n[p]; N[o + p + 1] = n[p + 1]; N[o + p + 2] = a[p]; N[o + p + 3] = a[p + 2]; }
      const c = read(ims[i * 3], cs), q = i * cs * cs * 4; C.set(c, q); const h = read(ims[i * 3 + 2], cs); for (let p = 0; p < c.length; p += 4) C[q + p + 3] = h[p + 1]; // altezza nella trasparenza
      await new Promise((r) => setTimeout(r, 0));
    }
    RC.tex = { C: mk(C, cs, 4, true), N: mk(N, ns, 4, false) };
  };
  const GL = `
    varying vec3 vRK; varying vec4 vRI; varying vec3 vRD; varying float vRS; uniform float uLv, uND, uRHi;
    float rH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float rN3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(rH(i), rH(i+vec3(1,0,0)), f.x), mix(rH(i+vec3(0,1,0)), rH(i+vec3(1,1,0)), f.x), f.y), mix(mix(rH(i+vec3(0,0,1)), rH(i+vec3(1,0,1)), f.x), mix(rH(i+vec3(0,1,1)), rH(i+vec3(1,1,1)), f.x), f.y), f.z); }
    vec3 rNor; float rRgh, rAO, rMet; vec3 rEm;`;
  function material(lv) {
    const arr = !!RC.tex, T = G.TEX.rockT, m = G.patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, map: arr ? null : T.map }), { key: 'roccia' + (arr ? 'A' : 'S') }), o = m.onBeforeCompile;
    m.userData.lv = { value: lv };
    m.onBeforeCompile = (sh, r) => {
      o(sh, r); sh.uniforms.uLv = m.userData.lv; sh.uniforms.uND = RC.U.uND; sh.uniforms.uRHi = RC.U.uRHi; if (arr) { sh.uniforms.tRC = { value: RC.tex.C }; sh.uniforms.tRN = { value: RC.tex.N }; }
      const gt = G.ACG && G.ACG.terrain; if (gt) sh.uniforms.tGC = { value: gt.C };
      sh.vertexShader = 'attribute vec3 aR; varying vec3 vRK; varying vec4 vRI; varying vec3 vRD; varying float vRS;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vRK = aR; vRI = vec4(0.0); vRD = vec3(0.3, 0.0, 0.0); vRS = 1.0;
        #ifdef USE_INSTANCING
          vRI = vec4(instanceMatrix[3].xyz, position.y * length(instanceMatrix[1].xyz)); vRS = min(1.25, 0.22 + length(instanceMatrix[1].xyz) * 0.55);
          #ifdef USE_INSTANCING_COLOR
            vRD = instanceColor;
          #endif
        #endif`);
      let f = (arr ? '#define RARR\nuniform highp sampler2DArray tRC; uniform highp sampler2DArray tRN;\n' : '') + (gt ? '#define RGT\nuniform highp sampler2DArray tGC;\n' : '') + GL + sh.fragmentShader;
      f = f.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
        float cd = distance(cameraPosition, vWPos);
        { // passaggio graduale tra un livello di dettaglio e l'altro: i due modelli si alternano a puntini
          float t = smoothstep(uND * vRS - 1.5, uND * vRS + 2.0, distance(cameraPosition.xz, vRI.xz)), d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (uLv < 0.5 ? d < t : (uLv < 1.1 && d >= t)) discard; }
        float rT = floor(vRD.x + 0.001), rTint = fract(vRD.x + 0.001) / 0.9, rRiv = step(3.5, rT); rT -= 4.0 * rRiv; int rL = int(rT + 0.5);
        float rOre = floor(vRD.y + 0.001), rMoss = fract(vRD.y + 0.001) / 0.9, rGr = floor(vRD.z + 0.001), rSnow = fract(vRD.z + 0.001) / 0.9;
        vec3 wn = normalize(vWN), aw = pow(abs(wn), vec3(5.0)); aw = max(aw - 0.02, 0.0); aw /= aw.x + aw.y + aw.z; vec3 RP = vWPos * (rL == 0 ? 0.42 : 0.52);
        float nA = rN3(vWPos * 0.9), nB = uLv > 1.5 ? 0.5 : rN3(vWPos * 3.7 + 7.0), nr = 1.0 - smoothstep(3.0, 11.0, cd); vec4 rc = vec4(0.0); vec4 rn = vec4(0.0); vec3 dn = vec3(0.0);
        #ifdef RARR
          float l = float(rL);
          if (uRHi > 0.5 && uLv < 0.5 && cd < 9.0) { // parallasse: il rilievo della grana si sposta davvero guardandolo di lato
            vec3 V = normalize(cameraPosition - vWPos), of = V / max(dot(V, wn), 0.4) * 0.016 * (1.0 - smoothstep(5.0, 9.0, cd)); of -= wn * dot(of, wn);
            for (int i = 0; i < 2; i++) { float h = aw.y > max(aw.x, aw.z) ? textureLod(tRC, vec3(RP.xz, l), 4.0).a : aw.x > aw.z ? textureLod(tRC, vec3(RP.zy, l), 4.0).a : textureLod(tRC, vec3(RP.xy, l), 4.0).a; RP += of * (h - 0.55) * 0.6; } }
          vec3 nw = vec3(0.0), ga = vec3(0.0); float gm = dot(textureLod(tRC, vec3(0.5, 0.5, l), 12.0).rgb, vec3(0.33));
          if (aw.x > 0.0) { vec4 c = texture(tRC, vec3(RP.zy, l)), n = texture(tRN, vec3(RP.zy, l)); rc += c * aw.x; rn += n * aw.x; nw += vec3(0.0, n.y * 2.0 - 1.0, n.x * 2.0 - 1.0) * aw.x; if (nr > 0.01) { vec4 e = texture(tRN, vec3(RP.zy * 5.7, l)); ga += (texture(tRC, vec3(RP.zy * 6.3 + 0.37, l)).rgb + (nr > 0.45 ? texture(tRC, vec3(RP.zy * 23.0, l)).rgb : vec3(gm))) * aw.x; dn += vec3(0.0, e.y - 0.5, e.x - 0.5) * aw.x; } }
          if (aw.y > 0.0) { vec4 c = texture(tRC, vec3(RP.xz, l)), n = texture(tRN, vec3(RP.xz, l)); rc += c * aw.y; rn += n * aw.y; nw += vec3(n.x * 2.0 - 1.0, 0.0, n.y * 2.0 - 1.0) * aw.y; if (nr > 0.01) { vec4 e = texture(tRN, vec3(RP.xz * 5.7, l)); ga += (texture(tRC, vec3(RP.xz * 6.3 + 0.37, l)).rgb + (nr > 0.45 ? texture(tRC, vec3(RP.xz * 23.0, l)).rgb : vec3(gm))) * aw.y; dn += vec3(e.x - 0.5, 0.0, e.y - 0.5) * aw.y; } }
          if (aw.z > 0.0) { vec4 c = texture(tRC, vec3(RP.xy, l)), n = texture(tRN, vec3(RP.xy, l)); rc += c * aw.z; rn += n * aw.z; nw += vec3(n.x * 2.0 - 1.0, n.y * 2.0 - 1.0, 0.0) * aw.z; if (nr > 0.01) { vec4 e = texture(tRN, vec3(RP.xy * 5.7, l)); ga += (texture(tRC, vec3(RP.xy * 6.3 + 0.37, l)).rgb + (nr > 0.45 ? texture(tRC, vec3(RP.xy * 23.0, l)).rgb : vec3(gm))) * aw.z; dn += vec3(e.x - 0.5, e.y - 0.5, 0.0) * aw.z; } }
          rNor = normalize(wn + nw * 1.15 + dn * 1.5 * nr); rRgh = rn.z; rAO = rn.w;
          // a un passo dalla roccia la stessa pietra si ripete più fitta: la grana non si sfoca mai
          { float g2 = nr > 0.01 ? dot(ga, vec3(0.33)) / (2.0 * gm) - 1.0 : 0.0; rc.rgb *= 1.0 + clamp(g2, -0.6, 0.8) * 0.85 * nr; }
        #else
          rc = texture2D(map, RP.zy) * aw.x + texture2D(map, RP.xz) * aw.y + texture2D(map, RP.xy) * aw.z; rc.a = 0.5; rNor = wn; rRgh = 0.88; rAO = 1.0; if (rL == 1) rc.rgb *= vec3(1.35, 0.95, 0.62); else if (rL == 2) rc.rgb *= 0.32;
        #endif
        // tinta del posto e di ogni singola roccia
        vec3 tl = rL == 0 ? mix(vec3(0.74, 0.72, 0.70), vec3(1.02, 0.95, 0.86), rTint) : rL == 1 ? mix(vec3(1.05, 1.18, 1.30), vec3(1.20, 1.05, 0.92), rTint) : rL == 2 ? mix(vec3(0.62, 0.62, 0.66), vec3(0.95, 0.84, 0.78), rTint) : mix(vec3(1.28, 1.24, 1.16), vec3(1.95, 1.78, 1.52), rTint);
        vec3 col = rc.rgb * tl; if (rL == 1) col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.18, 1.0, 0.78), col, 0.62);
        col *= mix(0.80, 1.18, nA); col *= 1.0 + vRK.y * 0.55; float cav = vRK.x * mix(1.0, 0.45, vRK.z * smoothstep(0.35, 0.75, 0.5 + (0.5 - rc.a) + (nB - 0.5) * 0.4)); col *= mix(0.38, 1.0, cav); rAO *= mix(0.45, 1.0, cav); rMet = 0.0; rEm = vec3(0.0);
        // licheni: macchie chiare e ocra
        if (uLv < 1.5 && rT != 2.0) { float li = smoothstep(0.60, 0.78, rN3(vWPos * 2.1 + 31.0) * 0.42 + rN3(vWPos * 9.0) * 0.30 + rN3(vWPos * 27.0) * 0.14 + rc.a * 0.22) * (1.0 - rRiv) * smoothstep(0.4, 1.2, vWPos.y) * (rL == 1 ? 0.25 : 0.7); col = mix(col, mix(vec3(0.40, 0.42, 0.36), vec3(0.34, 0.26, 0.11), smoothstep(0.56, 0.68, rN3(vWPos * 1.3 + 50.0))) * (0.6 + 0.6 * rc.a), li * 0.55); }
        // muschio sulle facce in alto, in ombra e nelle crepe
        float ms = smoothstep(0.50, 0.68, rMoss * 0.62 + wn.y * 0.40 - 0.10 * wn.z + (nA - 0.5) * 0.50 + (nB - 0.5) * 0.30 + (1.0 - cav) * 0.22 + (0.5 - rc.a) * 0.25 - 0.18 + 0.16 * smoothstep(0.55, 0.95, rMoss)) * step(0.02, rMoss) * smoothstep(0.6, 1.6, vWPos.y);
        if (ms > 0.0) { float mf = nr > 0.01 ? rN3(vWPos * 46.0) : 0.5; col = mix(col, mix(vec3(0.026, 0.050, 0.010), vec3(0.105, 0.150, 0.028), nB * 0.5 + mf * 0.5), ms * 0.94); rRgh = mix(rRgh, 0.97, ms); rNor = normalize(mix(rNor, wn + (vec3(rN3(vWPos * 38.0), 0.5, rN3(vWPos * 38.0 + 9.0)) - 0.5) * 0.9 * nr, ms * 0.8)); }
        // minerali: filoni che si riconoscono da lontano
        if (rOre > 0.5) { vec3 op = vWPos * 1.9 + vec3(rN3(vWPos * 1.6), rN3(vWPos * 1.6 + 5.0), rN3(vWPos * 1.6 + 11.0)) * 1.5; float v1 = 1.0 - abs(rN3(op) * 2.0 - 1.0), sm = smoothstep(rOre > 3.5 ? 0.80 : 0.89, 0.95, v1 + (rc.a - 0.5) * 0.10), ng = smoothstep(0.70, 0.76, rN3(vWPos * 13.0)) * smoothstep(0.60, 0.88, v1), hl = smoothstep(0.60, 0.88, v1), oz = clamp(sm + ng, 0.0, 1.0), sp = nr > 0.01 ? rN3(vWPos * 60.0) : 0.5;
          vec3 oc = rOre < 1.5 ? vec3(0.010, 0.010, 0.012) : rOre < 2.5 ? mix(vec3(0.115, 0.052, 0.030), vec3(0.235, 0.125, 0.072), sp) : rOre < 3.5 ? mix(vec3(0.95, 0.52, 0.09), vec3(1.0, 0.78, 0.30), sp) : vec3(0.006, 0.005, 0.009);
          if (rOre > 1.5 && rOre < 2.5) col = mix(col, vec3(0.125, 0.068, 0.043), hl * 0.6); else if (rOre < 1.5) col *= 1.0 - 0.6 * hl; else if (rOre < 3.5) col = mix(col, vec3(0.75, 0.70, 0.62), hl * 0.55);
          col = mix(col, oc, oz); rRgh = mix(rRgh, rOre < 1.5 ? 0.22 : rOre < 2.5 ? 0.42 : rOre < 3.5 ? 0.24 : 0.06, oz); rMet = oz * (rOre > 1.5 && rOre < 3.5 ? 0.45 : 0.0); if (rOre > 2.5 && rOre < 3.5) rEm = vec3(0.30, 0.15, 0.02) * oz * uSunInt * (0.25 + 0.6 * step(0.7, sp)); rNor = normalize(rNor + (vec3(rN3(vWPos * 24.0), rN3(vWPos * 24.0 + 4.0), rN3(vWPos * 24.0 + 8.0)) - 0.5) * 1.1 * oz); ms *= 1.0 - oz; }
        // costa e fiumi: fascia bagnata scura, alghe dove arriva l'onda; pioggia
        float hy = vWPos.y - uWaterY + (nB - 0.5) * 0.5, sea = 1.0 - smoothstep(0.55, 1.35, hy), alg = (1.0 - smoothstep(0.10, 0.75, hy)) * smoothstep(0.30, 0.62, nA * 0.6 + nB * 0.4 + wn.y * 0.25) * step(0.5, 1.0 - rSnow);
        col = mix(col, mix(vec3(0.020, 0.036, 0.010), vec3(0.075, 0.095, 0.020), nB) * (0.6 + rc.a * 0.7), alg * 0.85);
        float wetR = max(max(sea, rRiv * (0.35 + 0.6 * (1.0 - smoothstep(0.1, 1.0, vRI.w)))), uWet * 0.85); col *= mix(1.0, 0.50, wetR * (1.0 - 0.5 * ms)); rRgh = mix(rRgh, 0.20 + 0.25 * nB, wetR * (1.0 - ms * 0.8));
        // terra, sabbia o cenere raccolte alla base: la roccia si fonde col terreno
        { float gb = 1.0 - smoothstep(0.0, 0.10 + 0.26 * nB, vRI.w + (rc.a - 0.5) * 0.16); vec3 gc = rGr < 0.5 ? vec3(0.030, 0.026, 0.015) : rGr < 1.5 ? vec3(0.52, 0.41, 0.25) : rGr < 2.5 ? vec3(0.055, 0.046, 0.040) : vec3(0.62, 0.66, 0.72);
          #ifdef RGT
            if (rGr > 0.5 && rGr < 1.5 && uLv < 1.5) gc = texture(tGC, vec3(vWPos.xz * 0.25, 2.0)).rgb;
          #endif
          col = mix(col, gc, gb * 0.88); rRgh = mix(rRgh, 0.92, gb); rAO *= mix(0.42, 1.0, smoothstep(-0.02, 0.34, vRI.w)); if (rGr > 0.5 && rGr < 1.5) { float du = smoothstep(0.72, 0.95, wn.y + (nA - 0.5) * 0.3) * 0.5; col = mix(col, gc, du); } }
        // neve sulle facce in alto
        float sn = smoothstep(0.42, 0.62, wn.y + (nB - 0.5) * 0.35 + (rc.a - 0.5) * 0.25 + (1.0 - cav) * 0.2) * smoothstep(0.08, 0.5, rSnow); if (sn > 0.0) { col = mix(col, vec3(0.80, 0.85, 0.92), sn); rRgh = mix(rRgh, 0.62, sn); rNor = normalize(mix(rNor, wn, sn * 0.75)); rMet *= 1.0 - sn; }
        diffuseColor.rgb = col;`);
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rRgh, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rMet;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rNor, 0.0)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += rEm;');
      f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= rAO; reflectedLight.directDiffuse *= mix(0.72, 1.0, rAO); reflectedLight.directSpecular *= rAO; reflectedLight.indirectSpecular *= rAO;');
      sh.fragmentShader = f;
    };
    return m;
  }

  /* ---------------- modelli: tre livelli di dettaglio ---------------- */
  RC.init = function (addKind) {
    const low = (RC.low = G.lowQ() || !RC.tex), hi = G.hiQ() && !low, t0 = performance.now(); RC.U = { uND: { value: 32 }, uRHi: { value: hi ? 1 : 0 } };
    const M = (RC.mats = [material(0), material(1), material(2), material(1.2)]), D = low ? [6, 3, 1] : hi ? [16, 6, 2] : [11, 5, 2];
    for (let f = 0; f < 4; f++) for (let v = 0; v < NV; v++) {
      const sh = shaper(f, 4200 + f * 100 + v * 7), k = f === 3 ? 1.35 : 1, g = [mesh(sh, Math.round(D[0] * k)), mesh(sh, Math.round(D[1] * k)), mesh(sh, D[2] + (f === 3 ? 1 : 0))], key = RC.key(f, v), inf = (RC.info[key] = study(g[0], 4200 + f * 100 + v)); for (const q of g) delete q.userData.nb; inf.fam = f;
      // lontano bastano due sagome per famiglia: molte meno chiamate alla scheda video
      addKind(key, [{ geo: g[0], lod: g[1], lod2: g[2], mat: M[0], mat1: M[1], mat2: M[2], shadow: true }], { split: true, colors: true, fade: true, far: v < 2 ? [key, RC.key(f, v + 2), RC.key(f, v + 4)] : [], sib: RC.key(f, v % 2), far1: v ? [] : [0, 1, 2, 3, 4, 5].map((u) => RC.key(f, u)), sib1: RC.key(f, 0) });
    }
    for (let v = 0; v < NV; v++) addKind('pebbles' + v, [{ geo: gravel(5200 + v, low ? 0 : hi ? 2 : 1), lod: hi ? gravel(5200 + v, 1) : undefined, lod2: low ? undefined : gravel(5200 + v, 0), mat: M[3], shadow: hi }], { near: 1, nearOnly: hi ? 44 : 28, colors: true, noFade: true, nd: [7, 16] });
    RC.ms = performance.now() - t0;
  };

  /* ---------------- dove nascono ---------------- */
  // dati di colore di una roccia: tipo di pietra e tinta, minerale e muschio, terreno e neve
  const MOSS = [0.45, 0.80, 1, 0.92, 0, 0.16, 0.10, 0];
  RC.look = function (x, z, h, r, wet, ore) {
    const b = G.biomeAt(x, z), B = G.BIOME, cold = G.coldAt(x, z), ty = b === B.DESERTO ? 1 : b === B.VULCANO ? 2 : b === B.MONTAGNA || b === B.NEVE ? 0 : 3;
    const moss = (MOSS[b] || 0) * (h < 1.6 ? 0 : 1) * (cold > 0.5 ? 0.2 : 1) * (wet && ty === 3 ? 1 : 0.55 + r * 0.45), snow = h > 0.6 ? Math.max(G.smooth(0.35, 0.75, cold), G.smooth(46, 53, h)) : 0, gr = h < 2.3 || ty === 1 ? 1 : ty === 2 ? 2 : snow > 0.5 ? 3 : b === B.MONTAGNA ? 2 : 0;
    return [ty + (wet ? 4 : 0) + r * 0.89, (ore || 0) + Math.min(0.99, moss) * 0.89, gr + snow * 0.89];
  };
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function put(x, z, s, ry, tk, sink, I) { // appoggiata alla pendenza e affondata quanto basta
    const n = G.normalAt(x, z), h = G.heightAt(x, z), res = 1 - tk; _n.set(n[0] * tk, 1 - tk + n[1] * tk, n[2] * tk).normalize(); _q.setFromEuler(_e.set(0, ry, 0)).premultiply(_t.setFromUnitVectors(UP, _n));
    const slope = Math.min(1.6, Math.hypot(n[0], n[2]) / Math.max(0.3, n[1])), y0 = h - (0.05 + (sink || 0)) * s - slope * res * s * 0.35;
    // giro della base: se da un lato il terreno scende più della roccia, la roccia affonda finché tocca ovunque
    let gap = 0; for (let i = 0; i < 8; i++) { const a = i * 0.7854, R = s * (I ? Math.max(I.out[i * 3], I.out[AN + i * 3]) : 0.98); _p.set(Math.cos(a) * R, 0, Math.sin(a) * R).applyQuaternion(_q); const dx = _p.x, dz = _p.z; gap = Math.max(gap, y0 - (_n.x * dx + _n.z * dz) / Math.max(0.3, _n.y) - 0.10 * s - G.heightAt(x + dx, z + dz)); }
    const y = y0 - Math.min(gap, 0.62 * s); _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s)); return { m: _m.toArray(new Float32Array(16)), y, gap: gap / s };
  }
  RC.entry = function (f, v, x, z, s, ry, o) { const e = put(x, z, s, ry, o.tk === undefined ? 0.55 : o.tk, o.sink, RC.info[RC.key(f, v)]); return { gap: e.gap, kind: RC.key(f, v), e: { m: e.m, s, c: RC.look(x, z, o.h, o.r, o.wet, o.oreI) }, y: e.y }; };
  RC.pebble = (x, z, r, s, ry, wet) => ({ m: put(x, z, s, ry, 0.95, 0.0).m, c: RC.look(x, z, G.heightAt(x, z), r, wet) });

  const PB = [0.15, 0.30, 0.28, 0.26, 0.24, 0.66, 0.46, 0.72], FW = [[0.55, 0.25, 0.17, 0.03], [0.48, 0.28, 0.20, 0.04], [0.55, 0.22, 0.20, 0.03], [0.50, 0.24, 0.20, 0.06], [0.14, 0.18, 0.46, 0.22], [0.16, 0.46, 0.20, 0.18], [0.32, 0.42, 0.14, 0.12], [0.14, 0.50, 0.06, 0.30]], SEA = [0.45, 0.38, 0.17, 0];
  const pickF = (w, r) => { for (let i = 0; i < 3; i++) { if (r < w[i]) return i; r -= w[i]; } return 3; };
  // elenco delle rocce di un chunk: non dipende dalla qualità grafica né da ciò che è già caricato
  RC.chunk = function (cx, cz) {
    const C = G.CHUNK, x0 = cx * C, z0 = cz * C, L = [], GS = 16, H = G.hash2, B = G.BIOME, mid = [x0 + C / 2, z0 + C / 2];
    const poi = G.POI ? G.POI.near(mid[0], mid[1], C * 0.75 + 60).some((p) => p.type !== 'relitto') : false, tre = G.POI && G.POI.treasuresNear ? G.POI.treasuresNear(mid[0], mid[1], C) : [], rivs = G.riversNear(mid[0], mid[1], C * 0.6).length + G.bigLakes(mid[0], mid[1], C).length + G.lakes(mid[0], mid[1], C + 30).length > 0;
    const free = (x, z, r) => { if (Math.hypot(x - 4, z - 6) < 7 + r) return false; if (poi && (G.POI.clearAt(x, z) || (r > 0.6 && (G.POI.clearAt(x + r, z) || G.POI.clearAt(x - r, z) || G.POI.clearAt(x, z + r) || G.POI.clearAt(x, z - r))))) return false; for (const t of tre) if (Math.hypot(t.x - x, t.z - z) < r + 2.2) return false; if (rivs && G.wetEdge(x, z) < r * 1.1 + 0.35) return false; return true; };
    const push = (id, f, v, x, z, s, ry, o) => { const h = G.heightAt(x, z); if (h < -30 || !free(x, z, s)) return; const ny = G.normalAt(x, z)[1]; if (ny < (s > 1.3 && f !== 9 ? 0.52 : 0.62)) return; /* sulle pareti a picco le rocce non stanno su */ L.push({ id, f, v, x, z, h, s, ry, tk: o.tk, sink: o.sink, r: o.r, ore: o.ore }); };
    const oreOf = (x, z, h, b, r) => (h > 6 && (b === B.MONTAGNA || b === B.NEVE || b === B.VULCANO || h > 18) ? ((h > 28 || b === B.VULCANO) && r < 0.14 ? 3 : r < 0.5 ? 2 : 1) : 0);
    for (let gz = 0; gz < C / GS; gz++) for (let gx = 0; gx < C / GS; gx++) {
      const a = cx * 100 + gx + 1500, c = cz * 100 + gz + 1500, x = x0 + (gx + 0.1 + H(a, c, 201) * 0.8) * GS, z = z0 + (gz + 0.1 + H(a, c, 202) * 0.8) * GS, h = G.heightAt(x, z); if (h < -26) continue;
      const n = G.normalAt(x, z), sl = 1 - n[1], b = G.biomeAt(x, z), hl = Math.hypot(n[0], n[2]) || 1, ux = -n[0] / hl, uz = -n[2] / hl, up = G.heightAt(x + ux * 9, z + uz * 9), dn = G.heightAt(x - ux * 9, z - uz * 9), coast = h > -1.2 && h < 2.6;
      const talus = up - h > 8.5 && n[1] > 0.72, ridge = h - (up + dn) / 2 > 1.4; // piede di una parete; cresta
      let p = h < -1.2 ? 0.26 : (PB[b] || 0.15) + sl * 1.0 + (coast ? (sl > 0.05 ? 0.28 : -0.09) : 0) + (talus ? 0.5 : 0) + (ridge ? 0.22 : 0); if (H(a, c, 203) > p) continue;
      const w = h < 2.2 ? SEA : FW[b] || FW[0], mt = b === B.MONTAGNA || b === B.VULCANO, r = H(a, c, 204), cliff = sl > 0.34 && r < 0.62; let f = pickF(w, H(a, c, 205)); if (cliff && f !== 1) f = 3; if (f === 3 && sl < 0.05 && b !== B.DESERTO && b !== B.VULCANO) f = 1;
      let S = cliff ? 1.9 + r * 2.6 : (0.95 + Math.pow(H(a, c, 206), 1.7) * 2.1) * (mt || coast ? 1.2 : b === B.PIANURA ? 0.82 : 1); if (f === 3 && !cliff) S = 0.7 + H(a, c, 206) * 0.95;
      const ry = H(a, c, 207) * 6.283, tk = f === 2 ? 0.85 : f === 3 ? 0.22 : 0.5, id = `${cx},${cz},R,${gx},${gz},`; push(id + 0, f, (H(a, c, 208) * NV) | 0, x, z, S, ry, { tk, r: H(a, c, 209), ore: 0 });
      // attorno: pezzi medi (la stessa pietra, gli stessi strati), poi sassi e ghiaia che rotolano verso valle
      const nm = 3 + ((H(a, c, 210) * 4) | 0) + (talus ? 3 : 0), ns = 2 + ((H(a, c, 211) * 4) | 0) + (talus ? 4 : 0), ng = 2 + ((H(a, c, 212) * 3) | 0) + (talus ? 2 : 0), dx = -ux * Math.min(1, sl * 3.5), dz = -uz * Math.min(1, sl * 3.5);
      for (let i = 1; i <= nm + ns + ng; i++) {
        const q = 220 + i * 5, an = H(a, c, q) * 6.283, big = i <= nm, gr = i > nm + ns, R = S * (big ? 0.85 + H(a, c, q + 1) * 1.15 : gr ? 0.80 + H(a, c, q + 1) * 0.7 : 0.9 + H(a, c, q + 1) * 1.9) + (big ? 0.35 : 0.2), X = x + (Math.cos(an) + dx * 0.9) * R, Z = z + (Math.sin(an) + dz * 0.9) * R, r2 = H(a, c, q + 2), r3 = H(a, c, q + 3), r4 = H(a, c, q + 4);
        if (gr) { push(id + i, 9, (r2 * NV) | 0, X, Z, 0.75 + r3 * 0.85, an * 3, { tk: 0.95, r: r4 }); continue; }
        const f2 = r2 < 0.68 ? (f === 3 ? 1 : f) : f === 2 ? 1 : 0, s = big ? Math.min(S * 0.72, 0.38 + r3 * r3 * 1.05) : 0.17 + r3 * 0.24, hh = G.heightAt(X, Z), o = big && s > 0.42 && r4 < 0.26 ? oreOf(X, Z, hh, b, H(a, c, q + 60)) : 0;
        push(id + i, o ? 1 : f2, (H(a, c, q + 61) * NV) | 0, X, Z, o ? Math.max(0.8, s) : s, f2 === 2 ? ry + (r4 - 0.5) * 0.5 : an * 2, { tk: f2 === 2 ? 0.9 : 0.6, r: G.clamp(H(a, c, 209) + (r2 - 0.5) * 0.4, 0, 1), ore: o });
      }
    }
    // sassi isolati, da raccogliere anche a mani nude
    for (let gz = 0; gz < 7; gz++) for (let gx = 0; gx < 7; gx++) {
      const a = cx * 100 + gx + 1700, c = cz * 100 + gz + 1700, x = x0 + (gx + H(a, c, 241)) * C / 7, z = z0 + (gz + H(a, c, 242)) * C / 7, h = G.heightAt(x, z), b = G.biomeAt(x, z), r = H(a, c, 243); if (h < -26 || r > (h < -1 ? 0.10 : b === B.MONTAGNA || b === B.VULCANO ? 0.42 : 0.24)) continue;
      const o = oreOf(x, z, h, b, H(a, c, 244)) * (H(a, c, 245) < 0.33 ? 1 : 0), s = o ? 0.85 + H(a, c, 246) * 0.45 : 0.20 + Math.pow(H(a, c, 246), 2) * 0.6; push(`${cx},${cz},Q,${gx},${gz}`, o ? 1 : H(a, c, 247) < 0.6 ? 0 : 1, (H(a, c, 248) * NV) | 0, x, z, s, H(a, c, 249) * 6.283, { tk: 0.6, r: H(a, c, 250), ore: o });
    }
    return L;
  };
  const ORE = [null, 'carbone', 'ferro_grezzo', 'oro_grezzo'];
  RC.res = function (key, x, y, z, s, ry, m, ore, obs) { const I = RC.info[key]; return { type: 'rock', x, y, z, r: I.r * s, hp: Math.ceil(2 + Math.min(3, s) * 2 + (ore ? 2 : 0)), height: Math.max(0.2, I.H * s), size: s, solid: s > 0.4, rk: I, m, s, vein: ore ? true : undefined, ore: ore ? ORE[ore] : obs ? 'ossidiana' : null }; };
  // rocce già raccolte prima della versione nuova: lì attorno non ne nascono altre
  let old = null, oldSrc = null;
  function oldNear(cx, cz) {
    const R = G.state.removed; if (oldSrc !== R) { oldSrc = R; old = new Map(); for (const id of R) { const m = /^(-?\d+),(-?\d+),r,(\d+),(\d+)$/.exec(id); if (!m) continue; const k = m[1] + ',' + m[2], X = +m[1] * 100 + +m[3] + 50, Z = +m[2] * 100 + +m[4] + 50, l = old.get(k) || []; for (const bs of [3.9, 4.6]) l.push([+m[1] * G.CHUNK + (+m[3] + G.hash2(X, Z, 12)) * bs, +m[2] * G.CHUNK + (+m[4] + G.hash2(X, Z, 13)) * bs]); old.set(k, l); } }
    return old.get(cx + ',' + cz);
  }
  RC.populate = function (ch, add) {
    const od = oldNear(ch.cx, ch.cz), VU = G.BIOME.VULCANO;
    for (const o of RC.chunk(ch.cx, ch.cz)) {
      if (o.f === 9) { add('pebbles' + o.v, o.id, RC.pebble(o.x, o.z, o.r, o.s, o.ry)); continue; }
      if (od && o.s < 2.2 && od.some((q) => Math.hypot(q[0] - o.x, q[1] - o.z) < 1.6 + o.s)) continue;
      const obs = G.biomeAt(o.x, o.z) === VU, k = RC.entry(o.f, o.v, o.x, o.z, o.s, o.ry, { h: o.h, r: o.r, tk: o.tk, sink: o.sink, oreI: o.ore || (obs && o.r < 0.4 ? 4 : 0) }); if (k.gap > 0.66) continue; /* sul ciglio di un dirupo resterebbe sospesa */ add(k.kind, o.id, k.e, RC.res(k.kind, o.x, k.y, o.z, o.s, o.ry, k.e.m, o.ore, obs));
    }
  };
  // mondi già iniziati: le rocce che finirebbero dentro le tue costruzioni non nascono (si decide una volta sola)
  RC.load = function (builds) {
    const R = G.state.removed; if (R.has('roc:1')) return; R.add('roc:1'); const cs = new Map(), C = G.CHUNK;
    for (const b of builds || []) { if (!isFinite(b.x) || !isFinite(b.z)) continue; for (const dx of [-5, 5]) for (const dz of [-5, 5]) { const k = Math.floor((b.x + dx) / C) + ',' + Math.floor((b.z + dz) / C); const l = cs.get(k) || []; if (l[l.length - 1] !== b) l.push(b); cs.set(k, l); } }
    for (const [k, l] of cs) { const [cx, cz] = k.split(',').map(Number); for (const o of RC.chunk(cx, cz)) for (const b of l) if (Math.hypot(b.x - o.x, b.z - o.z) < (o.f === 9 ? 0.6 : o.s * 1.1) + 1.9) { R.add(o.id); break; } }
  };

  /* ---------------- collisioni sulla forma vera ---------------- */
  const loc = (r, x, y, z, o) => { const m = r.m, s2 = r.s * r.s; x -= m[12]; y -= m[13]; z -= m[14]; o[0] = (x * m[0] + y * m[1] + z * m[2]) / s2; o[1] = (x * m[4] + y * m[5] + z * m[6]) / s2; o[2] = (x * m[8] + y * m[9] + z * m[10]) / s2; return o; }, _l = [0, 0, 0];
  function hAt(I, x, z) { const u = (x / HR + 1) * HG / 2 - 0.5, v = (z / HR + 1) * HG / 2 - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > HG - 2 || j > HG - 2) return -9; const a = I.hg[j * HG + i], b = I.hg[j * HG + i + 1], c = I.hg[j * HG + HG + i], d = I.hg[j * HG + HG + i + 1], fx = u - i, fz = v - j; if (Math.min(a, b, c, d) < -8) return Math.max(a, b, c, d) > -8 && [a, b, c, d][(fz > 0.5 ? 2 : 0) + (fx > 0.5 ? 1 : 0)] > -8 ? [a, b, c, d][(fz > 0.5 ? 2 : 0) + (fx > 0.5 ? 1 : 0)] : -9; return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz; }
  function topAt(r, x, z) { const m = r.m; let y = r.y + r.height * 0.5, h = -9; for (let i = 0; i < 3; i++) { loc(r, x, y, z, _l); h = hAt(r.rk, _l[0], _l[2]); if (h < -8) return -Infinity; y = m[13] + m[1] * _l[0] + m[5] * h + m[9] * _l[2]; } return y; }
  RC.groundAt = function (x, z, feet, rad) { let b = -Infinity; if (!G.World.nearby) return b; G.World.nearby(x, z, 0.3 + (rad || 0), (r) => { if (!r.rk || !r.solid) return; const t = topAt(r, x, z); if (t > b && t <= feet + 0.55) b = t; }); return b; };
  RC.collide = function (r, p, rad) {
    loc(r, p.x, p.y + 0.6, p.z, _l); const I = r.rk, m = r.m, an = (Math.atan2(_l[2], _l[0]) / 6.28319 + 1) * AN, a0 = Math.floor(an) % AN, a1 = (a0 + 1) % AN, d = Math.hypot(_l[0], _l[2]) * r.s; let R = 0;
    for (let i = 0; i < 4; i++) { const b = Math.floor((_l[1] + i * 0.38 / r.s) / I.H * HB); if (b >= HB) break; if (b < 0) continue; const q = I.out[b * AN + a0], w = I.out[b * AN + a1]; R = Math.max(R, q + (w - q) * (an - Math.floor(an))); }
    const min = R * r.s + rad * 0.8; if (!R || d >= min || d < 1e-4) return; if (topAt(r, p.x, p.z) <= p.y + 0.56) return; const dx = p.x - m[12], dz = p.z - m[14], l = Math.hypot(dx, dz) || 1, k = Math.min(min - d, 0.35); p.x += dx / l * k; p.z += dz / l * k;
  };

  /* ---------------- piante attaccate alle rocce vicine (copie) ---------------- */
  let PL = null, lx = 1e9, lz = 1e9, seen = -1;
  const A = (n) => new Float32Array(n);
  function plantsInit() {
    // cuscinetto di muschio: cupola bassa con tante punte
    const tuft = (n, w, hh, lean, seg) => { const rnd = G.mulberry32(9 + n), po = [], co = [], ix = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(), d = Math.sqrt((i + 0.5) / n), x = Math.cos(a) * d, z = Math.sin(a) * d, h = hh * (1 - d * d * 0.55) * (0.7 + rnd() * 0.6), t = a + 1.57 + rnd(), wx = Math.cos(t) * w, wz = Math.sin(t) * w, o = po.length / 3, bx = x * (seg ? 0.35 : 0.9), bz = z * (seg ? 0.35 : 0.9); po.push(bx - wx, -0.04, bz - wz, bx + wx, -0.04, bz + wz, bx + x * lean * 0.45 + wx * 0.6, h * 0.62, bz + z * lean * 0.45 + wz * 0.6, bx + x * lean * 0.45 - wx * 0.6, h * 0.62, bz + z * lean * 0.45 - wz * 0.6, bx + x * lean, h, bz + z * lean); const k = 0.75 + rnd() * 0.5; for (const q of [0.35, 0.35, 0.9, 0.9, 1.25]) co.push(q * k, q * k, q * k); ix.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(po, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); const no = []; for (let i = 0; i < po.length; i += 3) { const l = Math.hypot(po[i], 1.1, po[i + 2]); no.push(po[i] / l, 1.1 / l, po[i + 2] / l); } g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); g.setIndex(ix); return g; };
    const mk = (geo, mat, cap, sh) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !!sh; G.scene.add(m); return { m, cap, n: 0 }; };
    const mat = (key, amp, r) => { const q = G.patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: r }), { key, wind: amp ? { amp, freq: 1.7, mode: 'tip' } : undefined }), o = q.onBeforeCompile; q.onBeforeCompile = (sh, R) => { o(sh, R); sh.uniforms.uPD = RC.U.uPD; sh.vertexShader = 'uniform float uPD;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position;\n #ifdef USE_INSTANCING\n transformed *= 1.0 - smoothstep(uPD * 0.72, uPD, distance(instanceMatrix[3].xz, cameraPosition.xz));\n #endif'); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.9, 1.0, 0.35) * 0.08 * uSunInt;'); }; return q; };
    RC.U.uPD = { value: 26 }; const c = G.hiQ() ? 1 : 0.5, iv = G.Cascate && G.Cascate.leaf ? G.Cascate.leaf() : null;
    PL = { moss: mk(tuft(16, 0.10, 0.5, 0.25, 0), mat('rocMuschio', 0, 0.95), (4200 * c) | 0), erba: mk(tuft(11, 0.030, 1, 0.75, 1), mat('rocErba', 0.09, 0.8), (1500 * c) | 0), fern: mk(G.MODELS.fern(1003), G.MAT.fernC, (170 * c) | 0, G.hiQ()), edera: iv ? mk(iv.geo, iv.mat, (3600 * c) | 0) : null };
    if (G.MAT.fernC.userData.depth) PL.fern.m.customDepthMaterial = G.MAT.fernC.userData.depth;
  }
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M4 = new THREE.Matrix4(), _c = new THREE.Color();
  RC.update = function (P) {
    if (!RC.U || !G.World.chunks) return; RC.U.uND.value = (G.World.NEAR_D || 32) * 0.8; if (RC.low || G.lowQ() || G.settings.fx === false) { if (PL) for (const k in PL) if (PL[k]) PL[k].m.count = 0; return; }
    if (!PL) plantsInit(); const D = (RC.U.uPD.value = G.hiQ() ? 26 : 17), cs = G.World.chunks.size + G.state.removed.size; if (Math.hypot(P.pos.x - lx, P.pos.z - lz) < 3 && cs === seen) return; lx = P.pos.x; lz = P.pos.z; seen = cs;
    const near = []; G.World.nearby(lx, lz, D + 3, (r) => { if (r.rk && r.s > 0.24 && r.y > 1.2) near.push(r); }); near.sort((a, b) => Math.hypot(a.x - lx, a.z - lz) - Math.hypot(b.x - lx, b.z - lz)); for (const k in PL) if (PL[k]) PL[k].n = 0;
    const add = (k, r, i, sz, lift, up, seed, col, hang) => { const o = PL[k]; if (!o || o.n >= o.cap) return; const m = r.m, I = r.rk, q = i * 3, s = r.s, T = (v, A, j) => v.set(m[0] * A[j] + m[4] * A[j + 1] + m[8] * A[j + 2], m[1] * A[j] + m[5] * A[j + 1] + m[9] * A[j + 2], m[2] * A[j] + m[6] * A[j + 1] + m[10] * A[j + 2]); T(Y, I.N, q).divideScalar(s); T(_p, I.p, q); _p.x += m[12]; _p.y += m[13]; _p.z += m[14];
      const a = seed * 6.283; if (hang) { Z.copy(Y); Z.x += Math.cos(a) * 0.4; Z.z += Math.sin(a) * 0.4; Z.y += 0.3; Z.normalize(); Y.set(Math.cos(a * 3) * 0.5, 1, Math.sin(a * 3) * 0.5); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); _p.addScaledVector(Z, lift).addScaledVector(X, (seed * 7 % 1 - 0.5) * 0.16 * s).addScaledVector(Y, (seed * 13 % 1 - 0.5) * 0.14 * s); } else { Y.y += up; Y.normalize(); X.set(Math.cos(a), 0, Math.sin(a)); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); _p.addScaledVector(Y, lift); }
      M4.makeBasis(X, Y, Z).scale(_s.set(sz, sz, sz)).setPosition(_p); o.m.setMatrixAt(o.n, M4); o.m.setColorAt(o.n, _c.setRGB(col[0], col[1], col[2])); o.n++; };
    for (const r of near) {
      const c = r.entry.c, ms = (c[1] % 1) / 0.89, sn = (c[2] % 1) / 0.89; if (sn > 0.3) continue; const I = r.rk, b = G.biomeAt(r.x, r.z), B = G.BIOME, dry = b === B.DESERTO || b === B.VULCANO, sd = Math.abs(Math.round(r.x * 91 + r.z * 57)), h = (i, k) => G.hash2(sd, i, k); if (dry) continue;
      const lush = b === B.GIUNGLA || b === B.PLUVIALE || b === B.FORESTA, ar = Math.min(6, r.s * r.s), d = Math.hypot(r.x - lx, r.z - lz), kd = d < 12 ? 1 : 0.55;
      if (ms > 0.2) { const n = Math.min(I.top.length, Math.round(I.top.length * ms * kd * Math.min(1, 0.45 + r.s * 0.28))); for (let i = 0; i < n; i++) { const q = I.top[i], cl = G.nB(I.p[q * 3] * 2.1 + sd, I.p[q * 3 + 2] * 2.1); if (cl < 0.35 - ms * 0.85) continue; const l = 0.7 + h(i, 1) * 0.7; add('moss', r, q, (0.06 + h(i, 2) * 0.10) * (0.75 + 0.25 * r.s), -0.004, 0.25, h(i, 3), [0.085 * l + h(i, 4) * 0.035, 0.135 * l, 0.022 * l]); } }
      if (r.y > 2.2 && b !== B.MONTAGNA) for (let i = 0, n = Math.min(I.base.length, Math.round((lush ? 13 : 10) * r.s + 2)); i < n; i++) { const l = 0.65 + h(i, 5) * 0.8, y = h(i, 6); add('erba', r, I.base[i], 0.11 + h(i, 7) * 0.17, -0.03, 2.4, h(i, 8), [(0.075 + y * 0.075) * l, (0.155 + y * 0.03) * l, 0.028 * l]); }
      if (lush && r.s > 0.7) for (let i = 0, n = Math.min(I.cre.length, Math.round(ar * 1.5)); i < n; i++) add('fern', r, I.cre[i], 0.22 + h(i, 9) * 0.34, -0.03, 0.9, h(i, 10), [1, 1, 1]);
      if (lush && r.s > 1.25 && c[1] % 1 > 0.55) for (let t = 0, n = Math.min(I.ivy.length, Math.round(4 + r.s * 4)); t < n; t++) { const pa = I.ivy[t], len = pa.length * (0.45 + h(t, 11) * 0.55), nl = Math.round(1 + r.s * 1.5); for (let i = 0; i < len; i++) for (let u = 0; u < nl; u++) { const l = 0.55 + h(i * 7 + u, 12 + t) * 0.6; add('edera', r, pa[i], (0.07 + h(i * 7 + u, 30 + t) * 0.07) * (1.1 - 0.4 * i / len), 0.03 + u * 0.02 + h(i, 50 + u) * 0.03, 0, h(i * 5 + u, 70 + t), [0.075 * l, 0.165 * l, 0.028 * l], 1); } }
    }
    for (const k in PL) { const o = PL[k]; if (!o) continue; o.m.count = o.n; o.m.instanceMatrix.needsUpdate = true; o.m.instanceColor.needsUpdate = true; }
  };
  RC.meshes = () => (PL ? Object.values(PL).filter(Boolean).map((o) => o.m) : []);
  RC.clear = () => { lx = 1e9; oldSrc = null; };
})();
