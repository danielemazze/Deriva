'use strict';
/* ==========================================================
   Cascate: tutto quello che sta attorno all'acqua che cade.
   - parete di roccia scolpita col rumore (strati, blocchi, crepe) appoggiata sul terreno vero
   - materiale fisico: roccia bagnata lucida, muschio, ombre
   - edera, felci e funghi in copie (instancing), appoggiati alla parete
   - licheni e acqua che di notte fanno una luce tenue
   - ombre del sole lette anche da acqua, nebbia e particelle (C.S)
   ========================================================== */
(function () {
  const G = globalThis.G;
  const C = (G.Cascate = { map: new Map() });
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  // dati condivisi con acqua, luce e particelle: mappa delle ombre e cascate più vicine
  C.S = { tSh: { value: null }, uSM: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uShPx: { value: 1 / 2048 }, uFl: { value: v4(4) }, uFd: { value: v4(4) }, uFN: { value: 0 }, uDark: { value: 0 }, tMS: G.Ombre.U.tMS, uMS: G.Ombre.U.uMS };
  C.GLSL = G.Ombre.GLSL + `
    uniform sampler2D tSh; uniform mat4 uSM; uniform float uShOn, uShPx, uDark; uniform vec4 uFl[4]; uniform vec4 uFd[4]; uniform int uFN;
    float upk(vec4 v){ return dot(v, vec4(255.0/256.0/16777216.0, 255.0/256.0/65536.0, 255.0/65536.0, 255.0/256.0)); }
    float shd(vec3 p){ float ms = mountSh(p); if (uShOn < 0.5 || ms < 0.01) return ms; vec4 c = uSM * vec4(p, 1.0); vec3 s = c.xyz / c.w; if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return ms;
      float o = uShPx * 1.6, z = s.z - 0.0012, r = 0.0;
      r += step(z, upk(texture2D(tSh, s.xy + vec2(-o, -0.4 * o)))); r += step(z, upk(texture2D(tSh, s.xy + vec2(0.4 * o, -o)))); r += step(z, upk(texture2D(tSh, s.xy + vec2(o, 0.4 * o)))); r += step(z, upk(texture2D(tSh, s.xy + vec2(-0.4 * o, o)))); return r * 0.25 * ms; }`;
  // chiamata a ogni fotogramma prima di disegnare l'acqua
  C.share = function (sun, S, cam) {
    const u = C.S, on = sun.castShadow && sun.shadow.map; u.uShOn.value = on ? 1 : 0; u.tSh.value = on ? sun.shadow.map.texture : null; if (on) { u.uSM.value.copy(sun.shadow.matrix); u.uShPx.value = 1 / sun.shadow.mapSize.x; }
    u.uDark.value = S.dark || 0;
    const l = G.Acque ? G.Acque.falls() : [], p = cam.position; for (const f of l) f._d = (f.x - p.x) ** 2 + (f.z - p.z) ** 2;
    l.sort((a, b) => a._d - b._d); let n = 0;
    for (const f of l) { if (n > 3 || f._d > 8100) break; u.uFl.value[n].set(f.x, f.y, f.z, f.h); u.uFd.value[n].set(f.tx, f.tz, f.w, f.v); n++; }
    u.uFN.value = n;
  };

  /* ---------------- materiali ---------------- */
  let rock, ivy, ivyG, proxy, fernG, mushG;
  const NS = 'float cH(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); } float cN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(cH(i),cH(i+vec2(1,0)),f.x), mix(cH(i+vec2(0,1)),cH(i+vec2(1,1)),f.x), f.y); }\n';
  function wrap(mat, fn) { const o = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { o(sh, r); fn(sh); }; return mat; }
  function init() {
    if (rock) return;
    const T = G.TEX.rockT;
    rock = G.patch(new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(1.7, 1.7), vertexColors: true, roughness: 1 }), { key: 'cascRoccia' });
    wrap(rock, (sh) => {
      sh.uniforms.uDark = C.S.uDark;
      sh.vertexShader = 'attribute vec4 aK; varying vec4 vK; varying vec2 vM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = aK; vM = uv;');
      let f = NS + 'varying vec4 vK; varying vec2 vM; uniform float uDark; float cWet, cMoss;\n' + sh.fragmentShader;
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        { float n1 = cN(vM * 2.3), n2 = cN(vM * 9.0 + 3.0), n3 = cN(vM * 31.0); float lm = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          cMoss = smoothstep(0.42, 0.62, vK.y * 0.75 + (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.35 + (0.35 - lm) * 0.5);
          cWet = clamp(vK.x * (0.75 + 0.5 * n1), 0.0, 1.0);
          vec3 ms = mix(vec3(0.030, 0.060, 0.012), vec3(0.115, 0.165, 0.030), n2 * 0.55 + n3 * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, ms, cMoss * 0.92);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.58, 0.59), cWet * (1.0 - cMoss * 0.55)) * mix(0.42, 1.0, vK.w); }`);
      // velo d'acqua che scorre sulla roccia bagnata: liscia, con rivoli che si muovono
      f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float cRiv = cN(vec2(vM.x * 16.0 + cN(vM * 3.0) * 3.0, vM.y * 3.2 + uTime * 1.9)); roughnessFactor = mix(roughnessFactor, mix(0.34, 0.10, smoothstep(0.35, 0.75, cRiv)), cWet * (1.0 - cMoss * 0.7)); roughnessFactor = mix(roughnessFactor, 0.95, cMoss * (1.0 - cWet * 0.5));`);
      f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vec3((cRiv - 0.5) * 0.5, (cN(vec2(vM.x * 9.0, vM.y * 5.0 + uTime * 2.6)) - 0.5) * 0.35, 0.0) * cWet * (1.0 - cMoss) + vec3(cN(vM * 38.0) - 0.5, cN(vM * 38.0 + 9.0) - 0.5, 0.0) * cMoss * 0.9);`);
      // la roccia bagnata riflette il cielo di taglio
      f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular += mix(irradiance, vec3(dot(irradiance, vec3(0.3, 0.5, 0.2))), 0.7) * 0.26 * (0.05 + 0.95 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0)) * cWet * (1.0 - cMoss * 0.7) * (0.35 + 1.1 * smoothstep(0.35, 0.8, cRiv));`);
      // licheni che di notte si accendono piano nelle crepe umide
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uDark > 0.01) { float g = smoothstep(0.60, 0.85, cN(vM * 1.3 + 5.0)) * smoothstep(0.52, 0.80, cN(vM * 13.0)) * vK.z; totalEmissiveRadiance += mix(vec3(0.02, 0.62, 0.50), vec3(0.05, 0.35, 0.85), cN(vM * 0.6)) * g * uDark * (0.75 + 0.25 * sin(uTime * 0.8 + vM.x * 2.0)); }`);
      sh.fragmentShader = f;
    });
    ivy = G.patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.48 }), { key: 'cascEdera' });
    wrap(ivy, (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float fl = sin(uTime * (2.2 + fract(ip.x * 7.3) * 2.0) + ip.y * 5.0 + ip.x * 3.0) * (0.25 + 0.5 * uWind); transformed.z += -position.y * fl * 0.32; transformed.x += position.y * fl * 0.10; }
        #endif`);
      // la luce passa attraverso la foglia
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.9, 1.0, 0.3) * 0.10 * uSunInt;');
      if (!/uniform float uSunInt/.test(sh.fragmentShader)) sh.fragmentShader = 'uniform float uSunInt;\n' + sh.fragmentShader;
    });
    // foglia d'edera: cinque punte, piegata lungo la nervatura; l'attacco è nell'origine, la punta in basso
    const L = [[0, 0.02], [0.30, 0.10], [0.52, -0.16], [0.30, -0.36], [0.34, -0.62], [0.0, -1.0], [-0.34, -0.62], [-0.30, -0.36], [-0.52, -0.16], [-0.30, 0.10]], po = [], co = [], ix = [];
    const pt = (x, y, k) => { po.push(x, y, 0.10 + Math.abs(x) * 0.38 - y * y * 0.22); co.push(k, k, k); }; pt(0, -0.30, 0.78); L.forEach(([x, y]) => pt(x, y, x === 0 ? 0.85 : 1.1)); for (let i = 0; i < L.length; i++) ix.push(0, 1 + ((i + 1) % L.length), 1 + i);
    ivyG = new THREE.BufferGeometry(); ivyG.setAttribute('position', new THREE.Float32BufferAttribute(po, 3)); ivyG.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); ivyG.setIndex(ix); ivyG.computeVertexNormals();
    fernG = [G.MODELS.fern(1000), G.MODELS.fern(1001), G.MODELS.fern(1002)]; mushG = G.MODELS.mushrooms(5);
    proxy = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  }

  C.leaf = () => { init(); return { geo: ivyG, mat: ivy }; };

  /* ---------------- parete ---------------- */
  // terreno come lo disegna la scheda video (stessi triangoli), con i punti della griglia ricordati
  function ground() {
    const st = G.CHUNK / G.World.res(), M = new Map(), h = (i, j) => { const k = i * 1048576 + j; let v = M.get(k); if (v === undefined) M.set(k, (v = G.heightAt(i * st, j * st))); return v; };
    return (x, z) => { const gx = x / st, gz = z / st, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, b = h(i + 1, j), c = h(i, j + 1); if (fx + fz <= 1) { const a = h(i, j); return a + (b - a) * fx + (c - a) * fz; } const d = h(i + 1, j + 1); return d + (c - d) * (1 - fx) + (b - d) * (1 - fz); };
  }
  function build(f) {
    init(); const t0 = performance.now();
    const low = G.lowQ(), hi = G.hiQ(), gr = ground(), sx = -f.tz, sz = f.tx, W = f.w, H = f.h, U = W + 3.2 + Math.min(2.5, H * 0.3), T0 = -3.2, T1 = 4.5 + Math.min(4, H * 0.4);
    const du = low ? 0.5 : hi ? 0.17 : 0.26, nu = Math.round(U * 2 / du) + 1, ns = Math.min(low ? 26 : hi ? 84 : 54, Math.round((T1 - T0 + H) / du)) + 1, n = nu * ns;
    const B = new Float32Array(n * 3), par = new Float32Array(n), TT = 72, py = new Float32Array(TT + 1), ps = new Float32Array(TT + 1);
    for (let a = 0; a < nu; a++) { const u = -U + a * 2 * U / (nu - 1), bx = f.ox + sx * u, bz = f.oz + sz * u;
      for (let k = 0; k <= TT; k++) { const t = T0 + (T1 - T0) * k / TT; py[k] = gr(bx + f.tx * t, bz + f.tz * t);
        // spalle di roccia ai lati del labbro: tengono l'acqua prima del salto
        const au = Math.abs(u), kl = G.smooth(W * 0.96, W * 0.96 + 0.3, au) * (1 - G.smooth(W + 0.6, W + 2.2, au)) * G.smooth(-3.1, -2.0, t) * (1 - G.smooth(0.05 + 0.25 * G.nB(u * 0.9, 3), 0.75, t)); if (kl > 0) { const yt = f.top + 0.10 + G.nB(u * 0.8 + 5, t * 0.8) * 0.16; if (py[k] < yt) py[k] += (yt - py[k]) * kl; }
        ps[k] = k ? ps[k - 1] + Math.hypot((T1 - T0) / TT, py[k] - py[k - 1]) : 0; }
      let k = 0; for (let b = 0; b < ns; b++) { const s = ps[TT] * b / (ns - 1); while (k < TT - 1 && ps[k + 1] < s) k++; const q = Math.min(1, (s - ps[k]) / (ps[k + 1] - ps[k] || 1)), t = T0 + (T1 - T0) * (k + q) / TT, i = b * nu + a; B[i * 3] = bx + f.tx * t - f.ox; B[i * 3 + 1] = py[k] + (py[k + 1] - py[k]) * q - f.top; B[i * 3 + 2] = bz + f.tz * t - f.oz; par[i] = s; } }
    const normals = (P) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const idx = []; for (let b = 0; b < ns - 1; b++) for (let a = 0; a < nu - 1; a++) { const i = b * nu + a; idx.push(i, i + 1, i + nu, i + 1, i + nu + 1, i + nu); }
    const g0 = normals(B), N0 = g0.attributes.normal.array, D = new Float32Array(n * 3), amp = new Float32Array(n), dis = new Float32Array(n);
    // strati e blocchi: ogni banco di roccia sporge o rientra, con spigoli e crepe
    const sd = (f.ox * 7 + f.oz * 13) | 0, ca = Math.cos(0.09), sa = Math.sin(0.09);
    for (let i = 0; i < n; i++) {
      const a = i % nu, b = (i / nu) | 0, u = -U + a * 2 * U / (nu - 1), x = B[i * 3] + f.ox, y = B[i * 3 + 1] + f.top, z = B[i * 3 + 2] + f.oz, ny = N0[i * 3 + 1];
      const e = Math.min(a, nu - 1 - a) / nu * 9, e2 = Math.min(b, ns - 1 - b) / ns * 10, steep = G.smooth(0.16, 0.52, 1 - ny) * Math.min(1, e) * Math.min(1, e2);
      const wv = G.nA(u * 0.22 + sd, y * 0.12), yy = (y * ca + u * sa) * 1.15 + wv * 0.9, bd = Math.floor(yy), fy = yy - bd, w1 = 0.8 + G.hash2(bd, sd, 7) * 1.5, uu = u / w1 + G.hash2(bd, sd, 8) * 9 + G.nB(u * 0.7, y * 0.7) * 0.22, bu = Math.floor(uu), fu = uu - bu;
      const blk = G.hash2(bu, bd, sd), ed = Math.min(fu, 1 - fu) * w1, ey = Math.min(fy, 1 - fy) / 1.15, cr = G.smooth(0, 0.16, Math.min(ed, ey * 1.4));
      let d = 0.10 + blk * 0.46 * cr + (1 - fy) * 0.13 + G.nA(u * 0.35 + 9, y * 0.35) * 0.22 + G.nB(u * 1.9, y * 1.9) * 0.09 + G.nC(u * 4.6, y * 4.6) * 0.045; d = Math.max(0.05, d);
      { const li = 0.12 + Math.max(0, -B[i * 3 + 1]) * 0.24 + Math.max(0, Math.abs(u) - W * 0.92) * 1.6; d = Math.min(d, li); } // dietro l'acqua la roccia non la buca
      const o = d * steep - 0.22 * (1 - steep); amp[i] = steep; dis[i] = d;
      D[i * 3] = B[i * 3] + N0[i * 3] * o; D[i * 3 + 1] = B[i * 3 + 1] + N0[i * 3 + 1] * o * (steep > 0.2 ? 0.8 : 1); D[i * 3 + 2] = B[i * 3 + 2] + N0[i * 3 + 2] * o;
    }
    g0.dispose(); const g = normals(D), N = g.attributes.normal.array, uv = new Float32Array(n * 2), K = new Float32Array(n * 4), col = new Float32Array(n * 3), cold = G.coldAt(f.x, f.z) > 0.5, bi = G.biomeAt(f.x, f.z), dry = bi === G.BIOME.DESERTO || bi === G.BIOME.VULCANO;
    for (let i = 0; i < n; i++) {
      const a = i % nu, u = -U + a * 2 * U / (nu - 1), y = D[i * 3 + 1] + f.top; uv[i * 2] = u * 0.42 + sd * 0.37; uv[i * 2 + 1] = -par[i] * 0.42;
      let av = 0, c = 0; for (const o of [-1, 1, -nu, nu, -2 * nu, 2 * nu]) if (dis[i + o] !== undefined) { av += dis[i + o]; c++; }
      const ao = G.clamp(0.72 + (dis[i] - av / c) * 5, 0.12, 1) * (0.7 + 0.3 * G.clamp(dis[i] * 2.5, 0, 1)), lat = Math.max(0, Math.abs(u) - W * 0.9), sp = Math.max(0, 1 - (y - f.y) / (1.2 + H * 0.12));
      const wet = G.clamp(Math.exp(-lat * 1.25) + sp * Math.exp(-lat * 0.35) * 0.9, 0, 1);
      K[i * 4] = wet; K[i * 4 + 1] = cold || dry ? 0 : G.clamp(0.22 + N[i * 3 + 1] * 0.85 + (1 - ao) * 0.35 + G.nB(u * 0.5, y * 0.5 + 40) * 0.3 - (lat <= 0 ? 0.5 : 0), 0, 1); K[i * 4 + 2] = dry ? 0 : G.clamp(1.15 - ao * 0.7, 0, 1) * amp[i]; K[i * 4 + 3] = ao;
      const j = 0.80 + G.hash2(Math.floor(u * 1.3), Math.floor(y * 1.6), sd) * 0.28; col[i * 3] = j * 1.02; col[i * 3 + 1] = j; col[i * 3 + 2] = j * 0.96;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.BufferAttribute(K, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere();
    const grp = new THREE.Group(); grp.position.set(f.ox, f.top, f.oz);
    const add = (m, cs) => { m.castShadow = cs !== false; m.receiveShadow = true; grp.add(m); return m; };
    add(new THREE.Mesh(g, rock));
    // l'acqua che cade fa ombra sulla parete e sulla pozza
    if (f.geo) { const p = new THREE.Mesh(f.geo, proxy); p.castShadow = true; grp.add(p); }
    if (!low && !cold && !dry) f.later = () => plants(f, grp, add, { D, N, amp, nu, ns, U, W, H, hi });
    C.ms = performance.now() - t0; G.scene.add(grp); return grp;
  }

  /* ---------------- edera, felci, funghi (tutto in copie) ---------------- */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), _c = new THREE.Color();
  function inst(geo, mat, ms, cols) { const m = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((a, i) => { m.setMatrixAt(i, a); if (cols) m.setColorAt(i, cols[i]); }); m.frustumCulled = false; if (mat.userData.depth) m.customDepthMaterial = mat.userData.depth; return m; }
  function plants(f, grp, add, o) {
    const { D, N, amp, nu, ns, U, W, H, hi } = o, rnd = G.mulberry32(((f.ox * 31 + f.oz * 17) | 0) >>> 0), R = (a, b) => a + rnd() * (b - a), bot = f.y - f.top;
    const at = (A, a, b, v) => { const i = Math.min(nu - 2, Math.max(0, a)), j = Math.min(ns - 2, Math.max(0, b)), i0 = i | 0, j0 = j | 0, fx = i - i0, fy = j - j0, q = (j0 * nu + i0) * 3; return v.set(...[0, 1, 2].map((k) => (A[q + k] * (1 - fx) + A[q + 3 + k] * fx) * (1 - fy) + (A[q + nu * 3 + k] * (1 - fx) + A[q + nu * 3 + 3 + k] * fx) * fy)); };
    const col = (u) => (u + U) / (2 * U) * (nu - 1), leaves = [], lc = [], cap = hi ? 3400 : 1500;
    // edera: rami che partono dal bordo alto e scendono seguendo la roccia
    for (let v = 0, nv = Math.round((hi ? 46 : 24) * Math.min(1.4, 0.5 + H / 7)); v < nv && leaves.length < cap; v++) {
      const sd = rnd() < 0.5 ? -1 : 1, u0 = sd * (W * 1.02 + Math.pow(rnd(), 1.3) * (U - W - 0.8) + 0.12); let a = col(u0), b0 = -1;
      for (let b = 2; b < ns - 2; b++) if (amp[b * nu + (a | 0)] > 0.45) { b0 = b; break; } if (b0 < 0) continue;
      let b1 = b0; while (b1 < ns - 2 && amp[b1 * nu + (a | 0)] > 0.35) b1++; if (b1 - b0 < 5) continue;
      const end = b0 + (b1 - b0) * R(0.35, 1.0), hue = R(-0.02, 0.03), drift = R(-0.05, 0.05); at(D, a, b0 - 1, _p);
      let lx = _p.x, ly = _p.y, lz = _p.z, acc = 0;
      for (let b = b0 - 1; b < end && leaves.length < cap; b += 0.18) {
        a += drift + (rnd() - 0.5) * 0.16; at(D, a, b, _p); acc += Math.hypot(_p.x - lx, _p.y - ly, _p.z - lz); lx = _p.x; ly = _p.y; lz = _p.z; if (acc < 0.055) continue; acc = 0; if (_p.y < bot + 0.25) break;
        const th = 1 - (b - b0) / (end - b0), sp = 0.05 + 0.13 * th;
        for (let q = rnd() < 0.5 + th * 0.4 ? 2 : 1; q > 0; q--) {
          at(D, a + R(-sp, sp) / (2 * U) * (nu - 1), b + R(-0.3, 0.3), _p); at(N, a, b, Z).normalize(); Z.x += R(-0.45, 0.45); Z.y += R(0.05, 0.6); Z.z += R(-0.45, 0.45); Z.normalize(); Y.set(R(-0.5, 0.5), 1, R(-0.5, 0.5)); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X);
          const s = R(0.075, 0.15) * (0.7 + 0.5 * th); _p.addScaledVector(Z, 0.03 + rnd() * 0.05); _m.makeBasis(X, Y, Z).scale(_s.set(s, s, s)).setPosition(_p); leaves.push(_m.clone()); const l = R(0.55, 1.15); lc.push(new THREE.Color((0.075 + hue) * l, 0.165 * l, 0.028 * l));
        } } }
    if (leaves.length) add(inst(ivyG, ivy, leaves, lc), false);
    // felci sulle sporgenze e lungo il bordo, funghi luminosi negli angoli umidi
    const fr = [[], [], []], mu = []; const want = Math.round((hi ? 46 : 22) * Math.min(1.5, 0.5 + H / 7));
    for (let t = 0, k = 0; t < want * 30 && k < want; t++) {
      const a = rnd() * (nu - 5) + 2, b = rnd() * (ns - 5) + 2, i = (b | 0) * nu + (a | 0), u = -U + a * 2 * U / (nu - 1), ny = N[i * 3 + 1]; if (Math.abs(u) < W * 1.06 || amp[i] < 0.3 || ny < 0.28) continue; at(D, a, b, _p); if (_p.y < bot + 0.25) continue;
      at(N, a, b, Y).normalize(); Y.y += 0.9; Y.normalize(); X.set(Math.cos(t), 0, Math.sin(t)); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); const s = R(0.32, 0.78); _p.addScaledVector(Y, -0.04 * s); _m.makeBasis(X, Y, Z).scale(_s.set(s, s, s)).setPosition(_p);
      if (mu.length < 9 && ny > 0.45 && _p.y < bot + H * 0.6 && rnd() < 0.3) { _m.makeBasis(X, Y, Z).scale(_s.setScalar(R(0.8, 1.5))).setPosition(_p); mu.push(_m.clone()); } else fr[(rnd() * 3) | 0].push(_m.clone()); k++; }
    fr.forEach((l, i) => { if (l.length) add(inst(fernG[i], G.MAT.fern, l), hi); }); if (mu.length) add(inst(mushG, G.MAT.mush, mu), false);
  }

  const drop = (g) => { G.scene.remove(g); g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.material === rock) o.geometry.dispose(); }); };
  C.clear = function () { for (const g of C.map.values()) drop(g); C.map.clear(); };
  let tick = 0, q0 = '';
  // le spalle di roccia sono solide
  function solid(P) {
    if (P.fly || P.boat) return;
    for (const f of C.map.keys()) { if (f.h < 0.9) continue; const dx = P.pos.x - f.ox, dz = P.pos.z - f.oz; if (dx * dx + dz * dz > 100) continue;
      const u = -dx * f.tz + dz * f.tx, t = dx * f.tx + dz * f.tz, a = Math.abs(u) - f.w, s = Math.sign(u); if (a < -0.25 || a > 1.75 || t < -2.2 || t > 0.95 || P.pos.y > f.top - 0.35) continue;
      const m = [a + 0.25, 1.75 - a, 0.95 - t], k = m.indexOf(Math.min(...m)); if (k === 2) { P.pos.x += f.tx * m[2]; P.pos.z += f.tz * m[2]; } else { const q = (k ? m[1] : -m[0]) * s; P.pos.x += -f.tz * q; P.pos.z += f.tx * q; } }
  }
  C.update = function (dt, P) {
    if (C.map.size && G.started) solid(P);
    if ((tick -= dt) > 0 || !G.Acque || !G.World.res) return; tick = 0.25;
    const q = G.World.res() + '|' + G.lowQ() + '|' + G.hiQ(); if (q !== q0) { q0 = q; C.clear(); }
    for (const f of C.map.keys()) if (f.later) { const h = f.later; f.later = null; h(); return; } // le piante un attimo dopo la roccia: niente scatti
    const l = G.Acque.falls(), live = new Set(l), px = P.pos.x, pz = P.pos.z; let made = 0;
    for (const f of l) { const d = Math.hypot(f.x - px, f.z - pz); if (!C.map.has(f)) { if (!made && d < 130) { C.map.set(f, build(f)); made = 1; } } else if (d > 170) { drop(C.map.get(f)); C.map.delete(f); } }
    for (const [f, g] of C.map) if (!live.has(f)) { drop(g); C.map.delete(f); }
  };
})();
