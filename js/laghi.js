'use strict';
/* ==========================================================
   Laghi: acqua quasi ferma che fa da specchio. Da vicino la scena si
   disegna una seconda volta capovolta (riflesso planare); altrove
   si usano cielo e riflessi a schermo. Dati per la nebbia dell'alba
   e del tramonto (luce.js) e ninfee sulla riva.
   Dove sono, quanto sono larghi e a che livello lo decide worldgen.js.
   ========================================================== */
(function () {
  const G = globalThis.G, V3 = THREE.Vector3;
  const LG = (G.Laghi = { map: new Map(), on: false });
  LG.S = { uLk: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uLkN: { value: 0 }, uMist: { value: 0 }, uAmbF: { value: new THREE.Color() } };
  const X = { tMir: { value: null }, tMirD: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirI: { value: new THREE.Matrix4() }, uMirK: { value: 0 }, uMirY: { value: -999 }, uWnd: { value: 0.3 } };
  let mat = null, rt = null, vc = null, fr = 0;
  function init() {
    if (mat) return; const A = G.Acque.shader();
    mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending, uniforms: Object.assign({}, A.U, X),
      vertexShader: 'varying vec3 vP; varying float vZ; varying float vE; attribute float aE; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; vE = aE; vec4 mv = viewMatrix * vec4(vP, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: A.HD + `
        uniform sampler2D tMir, tMirD; uniform mat4 uMirM, uMirI; uniform float uMirK, uMirY, uWnd; varying vec3 vP; varying float vZ, vE;
        void main(){
          vec2 suv = gl_FragCoord.xy / uRes; float sz = lin(texture2D(tDepth, suv).r); if (sz < vZ - 0.03) discard;
          vec3 V = uCam - vP; float dist = length(V); V /= dist; float sh = shd(vP), L = lightS(sh);
          // acqua ferma, con chiazze appena increspate dove passa un soffio di vento
          float puff = smoothstep(0.42, 0.75, vn(vP.xz * 0.045 - uTime * vec2(0.05, 0.03)) * 0.65 + vn(vP.xz * 0.16 + uTime * 0.07) * 0.35), amp = (0.006 + (0.008 + 0.070 * puff) * uWnd) / (1.0 + dist * 0.02);
          vec2 nt = texture2D(tNormal, vP.xz * 0.11 + uTime * vec2(0.010, 0.007)).xy + texture2D(tNormal, vP.xz * 0.37 - uTime * vec2(0.013, 0.021)).xy - 1.0; nt += (texture2D(tNormal, vP.xz * 0.021 + uTime * 0.002).xy - 0.5) * 0.8;
          vec3 N = normalize(vec3(nt.x * amp * 2.2, 1.0, nt.y * amp * 2.2)); bool un = uUnder > 0.5 && V.y < 0.0; if (un) N = -N; float ndv = max(dot(N, V), 0.0);
          float th0 = max(sz - vZ, 0.0); vec2 ruv = suv + (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * 0.10 * clamp(th0 * 0.5, 0.0, 1.0); float rz = lin(texture2D(tDepth, ruv).r); if (rz < vZ) { ruv = suv; rz = sz; }
          float thick = max(rz - vZ, 0.0), vth = thick * max(abs(V.y), 0.10); vec3 refr = texture2D(tScene, ruv).rgb; { float sl = dot(refr, vec3(0.3, 0.55, 0.15)), sm = 0.10 + 0.45 * dot(uSunCol, vec3(0.3, 0.55, 0.15)) * 0.35; refr *= min(1.0, sm / max(sl, 1e-4)); } /* sott'acqua il fondo bagnato non luccica */
          { vec2 cp = vP.xz * 1.1; float c = pow(1.0 - abs(vn(cp + uTime * 0.22) - vn(cp * 1.31 - uTime * 0.18 + 5.0)), 10.0); refr += refr * uSunCol * c * 0.7 * sh * exp(-vth * 0.8) * smoothstep(0.05, 0.4, vth); }
          vec3 T = exp(-vec3(0.80, 0.27, 0.30) * (thick * 0.30 + vth * 0.85)); vec3 col = refr * T + vec3(0.018, 0.085, 0.080) * L * (1.0 - T.g);
          vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01; vec3 refl = skyC(R);
          if (uMirK > 0.5 && abs(vP.y - uMirY) < 0.06 && !un) { // specchio vero
            vec4 q = uMirM * vec4(vP, 1.0); vec2 mu = q.xy / q.w + N.xz * vec2(1.2, 1.9) * (0.35 + 0.65 * smoothstep(2.0, 30.0, dist)); mu = clamp(mu, 0.002, 0.998); vec3 m = texture2D(tMir, mu).rgb;
            float md = texture2D(tMirD, mu).r; if (md < 0.99999) { vec4 vp = uMirI * vec4(mu * 2.0 - 1.0, md * 2.0 - 1.0, 1.0); m = fogIt(m, V, length(vp.xyz / vp.w)); } refl = m; }
          else { float tt = 0.35, hit = 0.0; for (int i = 0; i < 16; i++) { if (uSSR < 0.5 && i > 8) break; tt *= uSSR > 0.5 ? 1.45 : 1.9; vec4 cl = uVP * vec4(vP + R * tt, 1.0); vec3 nd = cl.xyz / cl.w; if (abs(nd.x) > 1.0 || abs(nd.y) > 1.0 || cl.w < 0.0) break;
              vec2 u2 = nd.xy * 0.5 + 0.5; float s2 = lin(texture2D(tDepth, u2).r); if (cl.w > s2 + 0.1 && cl.w < s2 + tt * 0.5 + 1.5) { refl = mix(refl, fogIt(texture2D(tScene, u2).rgb, V, dist + tt), 0.92 * smoothstep(1.0, 0.8, abs(nd.x)) * smoothstep(1.0, 0.85, abs(nd.y))); hit = 1.0; break; } }
            if (hit < 0.5) refl = mix(refl, vec3(0.045, 0.075, 0.035) * L * 1.6, 0.5 * (1.0 - smoothstep(0.12, 0.45, R.y))); }
          float F = 0.02 + 0.98 * pow(1.0 - ndv, 4.2); F = clamp(F * 1.12 + 0.05, 0.0, 0.97) * (un ? 0.2 : 1.0); col = mix(col, refl, F);
          float spc = max(dot(R, uSunDir), 0.0); col += uSunCol * sh * (pow(spc, 900.0) * 6.0 + pow(spc, 90.0) * 0.10);
          if (uDark > 0.01) col += vec3(0.01, 0.20, 0.26) * uDark * smoothstep(0.93, 0.995, vn(vP.xz * 9.0 + uTime * 0.15)) * exp(-max(-vE, 0.0) * 0.25);
          col = fogIt(col, V, dist); vec3 under = fogIt(texture2D(tScene, suv).rgb, V, dist);
          gl_FragColor = vec4(mix(under, col, smoothstep(0.0, 0.07, th0)), 0.0);
        }`,
    });
  }
  LG.material = () => { init(); return mat; };
  LG.near = (x, z, r) => G.bigLakes(x, z, r).concat(G.lakes(x, z, r));
  function build(L) {
    init(); const S = 72, K = 9, pos = [0, 0, 0], ed = [-L.R], idx = [];
    for (let k = 1; k <= K; k++) for (let i = 0; i < S; i++) { const a = i / S * 6.28319, R = L.sd !== undefined ? G.lakeRadius(L, a) * 1.045 : L.R * 1.16, q = R * Math.pow(k / K, 0.8); pos.push(Math.cos(a) * q, 0, Math.sin(a) * q); ed.push(q - R); }
    for (let i = 0; i < S; i++) idx.push(0, 1 + (i + 1) % S, 1 + i); for (let k = 0; k < K - 1; k++) for (let i = 0; i < S; i++) { const a = 1 + k * S + i, b = 1 + k * S + (i + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(ed, 1)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.position.set(L.x, L.level, L.z); m.renderOrder = 10; m.updateMatrixWorld(); G._waterScene.add(m); return m;
  }
  const drop = (m) => { G._waterScene.remove(m); m.geometry.dispose(); };
  LG.clear = () => { for (const o of LG.map.values()) drop(o.m); LG.map.clear(); LG.S.uLkN.value = 0; };
  let tick = 0;
  LG.update = function (dt, P) {
    if ((tick -= dt) > 0 || !G._water) return; tick = 0.5; const x = P.pos.x, z = P.pos.z, live = new Set();
    for (const L of LG.near(x, z, Math.min(420, (G.settings.view + 1) * G.CHUNK))) { live.add(L.id); if (!LG.map.has(L.id)) LG.map.set(L.id, { L, m: build(L) }); }
    for (const [k, o] of LG.map) if (!live.has(k)) { drop(o.m); LG.map.delete(k); }
    // maglie vicine calcolate in anticipo, una alla volta
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (!G.lakeReady(x + a * 470, z + b * 470)) { G.bigLakes(x + a * 470, z + b * 470, 0); break; }
  };
  // laghi più vicini alla telecamera: dati per la nebbia
  LG.share = function (S, cam) {
    const u = LG.S, l = [...LG.map.values()].map((o) => ({ L: o.L, d: Math.hypot(o.L.x - cam.position.x, o.L.z - cam.position.z) - o.L.R })).sort((a, b) => a.d - b.d); let n = 0;
    for (const o of l) { if (n > 1 || o.d > 130) break; u.uLk.value[n++].set(o.L.x, o.L.z, o.L.R, o.L.level); } u.uLkN.value = n; LG.dist = n ? Math.max(0, l[0].d) : 999; LG.first = n ? l[0].L : null;
    const y = S.sun.y, wc = G.Climate ? G.Climate.cur : null, gold = G.smooth(-0.04, 0.05, y) * (1 - G.smooth(0.26, 0.52, y));
    u.uMist.value = (0.10 + gold * 0.95 + (S.dark || 0) * 0.35 + (wc ? wc.rain * 0.35 : 0)) * (1 - 0.6 * G.smooth(3, 8, G.Climate ? G.Climate.windLevel() : 3)); u.uAmbF.value.copy(S.amb).lerp(S.hor, 0.45); X.uWnd.value = Math.min(1.6, G.shared.uWind.value * 0.8);
  };

  /* ---------------- specchio ---------------- */
  const _n = new V3(0, 1, 0), _r = new V3(), _c = new V3(), _v = new V3(), _t = new V3(), _l = new V3(), _rot = new THREE.Matrix4(), _pl = new THREE.Plane(), _q = new THREE.Vector4(), _cp = new THREE.Vector4(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere();
  LG.mirror = function (R, scene, cam, P) {
    X.uMirK.value = 0; const S = G.settings; if (!G.hiQ() || S.mirror === false || (G.dyn && G.dyn.noMirror) || P.under || P.underground) return;
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); let best = null, bd = 150;
    for (const o of LG.map.values()) { const L = o.L, d = Math.hypot(L.x - cam.position.x, L.z - cam.position.z) - L.R; if (d > bd || cam.position.y < L.level + 0.05 || cam.position.y > L.level + 60) continue; _sp.center.set(L.x, L.level, L.z); _sp.radius = L.R * 1.3; if (!_fr.intersectsSphere(_sp)) continue; bd = d; best = L; }
    if (!best) return;
    const w = Math.max(64, Math.round(G.rtSize[0] * 0.5)), h = Math.max(64, Math.round(G.rtSize[1] * 0.5));
    if (!rt || rt.width !== w || rt.height !== h) { if (rt) { rt.depthTexture.dispose(); rt.dispose(); } rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); X.tMir.value = rt.texture; X.tMirD.value = rt.depthTexture; fr = 0; X.uMirY.value = -999; }
    X.uMirK.value = 1; const pre = S.preset === 'custom' ? S.basePreset : S.preset; if (fr++ % (pre === 'ultra' ? 1 : 2) && X.uMirY.value === best.level) return; // in Alta a fotogrammi alterni
    if (!vc) vc = new THREE.PerspectiveCamera();
    _r.set(best.x, best.level, best.z); _c.setFromMatrixPosition(cam.matrixWorld); _rot.extractRotation(cam.matrixWorld);
    _v.subVectors(_r, _c).reflect(_n).negate().add(_r); _l.set(0, 0, -1).applyMatrix4(_rot).add(_c); _t.subVectors(_r, _l).reflect(_n).negate().add(_r);
    vc.position.copy(_v); vc.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); vc.lookAt(_t); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    X.uMirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // piano di taglio obliquo: niente sotto il pelo dell'acqua
    _pl.setFromNormalAndCoplanarPoint(_n, _r); _pl.constant += 0.03; _pl.applyMatrix4(vc.matrixWorldInverse); _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant); const e = vc.projectionMatrix.elements;
    _q.x = (Math.sign(_cp.x) + e[8]) / e[0]; _q.y = (Math.sign(_cp.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14]; _cp.multiplyScalar(2 / _cp.dot(_q)); e[2] = _cp.x; e[6] = _cp.y; e[10] = _cp.z + 1; e[14] = _cp.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert(); X.uMirI.value.copy(vc.projectionMatrixInverse);
    const hid = [], hide = (m) => { if (m && m.visible) { m.visible = false; hid.push(m); } }; // nello specchio i dettagli minuti non servono
    for (const m of G.Prato.meshes()) hide(m); if (G.Rocce.meshes) for (const m of G.Rocce.meshes()) hide(m); if (P.vm) hide(P.vm); for (const k of Object.values(G.World.kinds)) if (k.near && k.near < 3) for (const c of k.cells.values()) for (const m of c.meshes) hide(m);
    const ac = R.autoClear; R.autoClear = true; R.setRenderTarget(rt); R.render(scene, vc); R.autoClear = ac; for (const m of hid) m.visible = true; X.uMirY.value = best.level;
  };

  /* ---------------- ninfee ---------------- */
  LG.lily = function (seed) {
    const rnd = G.mulberry32(seed), pos = [], nor = [], col = [], tri = (a, b, c, n, k, k2) => { pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n); col.push(...k, ...k2, ...k2); }, np = 5 + ((rnd() * 4) | 0);
    for (let i = 0; i < np; i++) { const a = rnd() * 6.283, d = i ? 0.22 + rnd() * 0.55 : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, r = 0.13 + rnd() * 0.12, a0 = rnd() * 6.283, S = 14, y = 0.012 + i * 0.003, l = 0.75 + rnd() * 0.5, c1 = [0.050 * l, 0.105 * l, 0.022 * l], c2 = rnd() < 0.25 ? [0.15 * l, 0.085 * l, 0.035 * l] : [0.075 * l, 0.165 * l, 0.034 * l]; for (let q = 0; q < S; q++) { const b = a0 + 0.22 + q / S * 5.85, c = a0 + 0.22 + (q + 1) / S * 5.85; tri([x, y, z], [x + Math.cos(c) * r, y + 0.008, z + Math.sin(c) * r], [x + Math.cos(b) * r, y + 0.008, z + Math.sin(b) * r], [0, 1, 0], c1, c2); } }
    if (seed % 2 === 0) { const w = rnd() < 0.5, pc = w ? [0.86, 0.84, 0.78] : [0.84, 0.30, 0.48], pt = w ? [0.94, 0.93, 0.90] : [0.95, 0.62, 0.74], x = 0.05, z = 0.04; for (let g = 0; g < 3; g++) { const n = 9 - g * 2, L = 0.125 - g * 0.024, up = 0.35 + g * 0.50; for (let i = 0; i < n; i++) { const a = (i + g * 0.5) / n * 6.283, dx = Math.cos(a), dz = Math.sin(a), sx = -dz * L * 0.26, sz = dx * L * 0.26, b = [x + dx * 0.012, 0.022, z + dz * 0.012], m = [x + dx * L * 0.55, 0.022 + L * up * 0.45, z + dz * L * 0.55], t = [x + dx * L * (1 - up * 0.25), 0.022 + L * up * 1.15, z + dz * L * (1 - up * 0.25)], N = [-dx * 0.4, 0.9, -dz * 0.4], l = [m[0] + sx, m[1], m[2] + sz], r = [m[0] - sx, m[1], m[2] - sz]; tri(b, l, r, N, pc, pt); tri(t, r, l, N, pt, pt); } } for (let i = 0; i < 6; i++) { const a = i * 1.047, b = a + 1.047; tri([x, 0.062, z], [x + Math.cos(b) * 0.018, 0.045, z + Math.sin(b) * 0.018], [x + Math.cos(a) * 0.018, 0.045, z + Math.sin(a) * 0.018], [0, 1, 0], [0.85, 0.55, 0.05], [0.75, 0.42, 0.03]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  };
})();
