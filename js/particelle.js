'use strict';
/* ==========================================================
   Particelle morbide: nebbia e gocce delle cascate, fumo e scintille
   dei fuochi, fumo dei cannoni, polvere dei passi, soffioni nei prati.
   Un solo disegno per tutte; si sfumano dove toccano il terreno.
   ========================================================== */
(function () {
  const G = globalThis.G;
  const N = 2200, PT = (G.Part = { list: [], scene: new THREE.Scene() });
  let mesh = null, aP, aC, aX, mat;
  function init() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    aP = A(4); aC = A(4); aX = A(4); g.setAttribute('aP', aP); g.setAttribute('aC', aC); g.setAttribute('aX', aX); g.instanceCount = 0;
    mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 2000 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: { value: 0.002 }, uHor: { value: new THREE.Color() }, tSh: G.Cascate.S.tSh, uSM: G.Cascate.S.uSM, uShOn: G.Cascate.S.uShOn, uShPx: G.Cascate.S.uShPx, tMS: G.Ombre.U.tMS, uMS: G.Ombre.U.uMS },
      vertexShader: G.Cascate.GLSL.replace(/uniform vec4 uF[ld]\[4\];|uniform int uFN;|, uDark/g, '') + `varying float vSh; attribute vec4 aP; attribute vec4 aC; attribute vec4 aX; varying vec2 vQ; varying vec4 vC; varying vec4 vX; varying float vZ; varying vec3 vW;
        void main(){ vQ = position.xy; vC = aC; vX = aX; vSh = shd(aP.xyz); vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); vW = aP.xyz; float s = sin(aX.x), c = cos(aX.x); vec2 q = position.xy * vec2(1.0, aX.z); q = vec2(q.x*c - q.y*s, q.x*s + q.y*c) * aP.w; mv.xy += q; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vSh; uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear, uFar, uFog; uniform vec3 uSun, uSunCol, uAmb, uHor; varying vec2 vQ; varying vec4 vC; varying vec4 vX; varying float vZ; varying vec3 vW;
        float lin(float d){ float z = d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
        float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        void main(){
          float r = length(vQ); if (r > 1.0) discard; float sz = lin(texture2D(tDepth, gl_FragCoord.xy / uRes).r); if (sz < vZ) discard;
          float a; vec3 c = vC.rgb;
          if (vX.y < 0.5) { // sbuffo: batuffolo irregolare, illuminato dal sole
            float n = vn(vQ * 1.7 + vX.w * 37.0) * 0.6 + vn(vQ * 4.1 - vX.w * 19.0) * 0.4; a = smoothstep(1.0, 0.15, r) * smoothstep(0.18, 0.75, n + (1.0 - r) * 0.35) * smoothstep(0.0, 0.9, sz - vZ) * smoothstep(0.2, 1.4, vZ);
            vec3 V = normalize(vW - cameraPosition); c *= uAmb * 1.25 + uSunCol * vSh * (0.28 + 0.55 * pow(max(dot(V, uSun), 0.0), 4.0));
          } else if (vX.y < 1.5) { a = smoothstep(1.0, 0.3, r) * smoothstep(0.0, 0.05, sz - vZ); vec3 V = normalize(vW - cameraPosition); c *= uAmb * 1.3 + uSunCol * vSh * (0.40 + 2.4 * pow(max(dot(V, uSun), 0.0), 6.0)); }
          else if (vX.y < 2.5) { a = smoothstep(1.0, 0.0, r); a *= a; gl_FragColor = vec4(c * a * vC.a, 0.0); return; } // scintilla: solo luce
          else if (vX.y > 3.5) { vec2 q = vQ * vec2(1.0, 2.1 + sin(vX.w * 40.0) * 0.7); a = smoothstep(1.0, 0.8, length(q)); c *= uAmb * 1.5 + uSunCol * vSh * 0.6 + 0.02; } // foglia
          else { // soffione: raggiera di peli
            float an = atan(vQ.y, vQ.x); a = (smoothstep(0.16, 0.05, r) + smoothstep(0.62, 1.0, abs(sin(an * 5.5))) * smoothstep(1.0, 0.7, r) * step(-0.25, vQ.y)) * 0.9; c *= uAmb * 1.3 + uSunCol * vSh * 0.45; }
          a = clamp(a, 0.0, 1.0) * vC.a; float fd = vZ * uFog; c = mix(uHor, c, exp(-fd * fd));
          gl_FragColor = vec4(c * a, a); }`,
    });
    mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; PT.scene.add(mesh);
  }
  // tipo: 0 sbuffo, 1 goccia, 2 scintilla, 3 soffione, 4 foglia
  PT.add = function (o) { if (PT.list.length >= N) PT.list.splice(0, 40); o.t = 0; o.rot = o.rot === undefined ? Math.random() * 6.28 : o.rot; o.sd = Math.random(); o.va = (Math.random() - 0.5) * (o.spin || 0.5); PT.list.push(o); };
  const R = (a, b) => a + Math.random() * (b - a);
  PT.smoke = function (x, y, z, dx, dy, dz, n, c, big) { for (let i = 0; i < n; i++) { const v = R(1.5, 7); PT.add({ k: 0, x, y, z, vx: dx * v + R(-0.7, 0.7), vy: dy * v + R(-0.2, 0.9), vz: dz * v + R(-0.7, 0.7), life: R(1.6, 3.2), s0: 0.25, s1: R(1.3, 2.6) * (big || 1), c: c || [0.82, 0.81, 0.79], a: 0.62, drag: 2.2, g: -0.25, w: 0.5 }); } };
  const acc = {}; const every = (k, rate, dt) => { acc[k] = (acc[k] || 0) + rate * dt; let n = 0; while (acc[k] >= 1) { acc[k]--; n++; } return Math.min(n, 12); };
  let stp = 0;
  function emit(dt, P) {
    const cam = G.camera.position, hi = G.hiQ() ? 1 : 0.55;
    if (G.Acque) for (const f of G.Acque.falls()) {
      const d = Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z); if (d > 90) continue; const m = Math.min(1, f.h / 8), q = hi * (d > 45 ? 0.5 : 1), rx = -f.tz, rz = f.tx, id = f.x.toFixed(0) + f.z.toFixed(0);
      for (let i = every('m' + id, (7 + m * 22) * q, dt); i > 0; i--) { const u = R(-1, 1) * f.w; PT.add({ k: 0, x: f.x + rx * u + f.tx * R(-0.3, 0.9), y: f.y + R(0, 0.35), z: f.z + rz * u + f.tz * R(-0.3, 0.9), vx: f.tx * R(0.2, 1.6) + rx * R(-0.9, 0.9), vy: R(0.3, 1.0 + m * 1.7), vz: f.tz * R(0.2, 1.6) + rz * R(-0.9, 0.9), life: R(1.2, 2.6), s0: 0.22 + m * 0.2, s1: R(0.8, 1.5) + m * 1.7, c: [0.93, 0.97, 1.0], a: 0.15 + m * 0.02, drag: 1.0, g: 0.05, w: 0.35 }); }
      if (d < 45) for (let i = every('g' + id, (16 + m * 46) * q, dt); i > 0; i--) { const u = R(-1, 1) * f.w; PT.add({ k: 1, x: f.x + rx * u, y: f.y + 0.05, z: f.z + rz * u, vx: f.tx * R(-0.4, 2.0) + rx * R(-1.3, 1.3), vy: R(1.0, 2.4 + m * 2.2), vz: f.tz * R(-0.4, 2.0) + rz * R(-1.3, 1.3), life: R(0.35, 0.85), s0: R(0.010, 0.026), s1: 0.010, c: [0.95, 0.98, 1.0], a: 0.85, drag: 0.15, g: 9.8, st: 1 }); }
      // lungo il salto: sbuffi e gocce che si staccano dal velo; in alto un velo di nebbia che il vento porta via
      if (d < 55) for (let i = every('v' + id, (5 + m * 26) * q, dt); i > 0; i--) { const u = (Math.random() < 0.5 ? -1 : 1) * R(0.35, 1.08) * f.w, tm = R(0.1, 0.85) * Math.sqrt(2 * f.h / 9.8), y = f.top - 4.9 * tm * tm, o = f.v * tm + 0.35; PT.add({ k: 0, x: f.ox + rx * u + f.tx * o, y, z: f.oz + rz * u + f.tz * o, vx: f.tx * f.v * 0.9 + rx * R(-0.4, 0.4), vy: -9.8 * tm * 0.55, vz: f.tz * f.v * 0.9 + rz * R(-0.4, 0.4), life: R(0.5, 1.1), s0: 0.10, s1: R(0.35, 0.7) + m * 0.4, c: [0.94, 0.98, 1.0], a: 0.20 + m * 0.02, drag: 0.5, g: 2.5, w: 0.3 }); }
      if (d < 40) for (let i = every('w' + id, (10 + m * 34) * q, dt); i > 0; i--) { const u = R(-1.1, 1.1) * f.w, tm = R(0.1, 0.8) * Math.sqrt(2 * f.h / 9.8), y = f.top - 4.9 * tm * tm, o = f.v * tm + R(0.2, 0.7); PT.add({ k: 1, x: f.ox + rx * u + f.tx * o, y, z: f.oz + rz * u + f.tz * o, vx: f.tx * f.v * R(0.8, 1.5) + rx * R(-0.7, 0.7), vy: -9.8 * tm * 0.8, vz: f.tz * f.v * R(0.8, 1.5) + rz * R(-0.7, 0.7), life: Math.min(0.7, Math.max(0.12, Math.sqrt(2 * f.h / 9.8) - tm)), s0: R(0.010, 0.024), s1: 0.012, c: [0.96, 0.99, 1.0], a: 0.8, drag: 0.1, g: 9.8, st: 1 }); }
      if (m > 0.3) for (let i = every('n' + id, 2.2 * m * q, dt); i > 0; i--) PT.add({ k: 0, x: f.x + rx * R(-1.6, 1.6) * f.w + f.tx * R(0, 3), y: f.y + R(0.3, 1.2), z: f.z + rz * R(-1.6, 1.6) * f.w + f.tz * R(0, 3), vx: f.tx * R(0.2, 0.8), vy: R(0.2, 0.7), vz: f.tz * R(0.2, 0.8), life: R(4, 7), s0: 0.8, s1: R(2.4, 4.0), c: [0.93, 0.97, 1.0], a: 0.045, drag: 0.4, g: -0.02, w: 0.25 });
    }
    // fuochi: scintille e un filo di fumo
    if (G.Build) for (const p of G.Build.pieces) { const fl = p.t === 'falo', to = p.t === 'torcia' || p.t === 'camino'; if (!fl && !to) continue; const d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d > 40) continue; const y = p.y + (fl ? 0.45 : p.t === 'camino' ? 0.6 : 1.45);
      for (let i = every('e' + p.id, (fl ? 13 : 2.2) * hi, dt); i > 0; i--) PT.add({ k: 2, x: p.x + R(-0.18, 0.18), y, z: p.z + R(-0.18, 0.18), vx: R(-0.35, 0.35), vy: R(0.9, 2.6), vz: R(-0.35, 0.35), life: R(0.6, 1.9), s0: R(0.014, 0.032), s1: 0.004, c: [7, 2.2, 0.35], a: 1, drag: 0.7, g: -0.5, w: 0.5, wob: 2.5 });
      if (fl && d < 32) for (let i = every('s' + p.id, 4 * hi, dt); i > 0; i--) PT.add({ k: 0, x: p.x + R(-0.15, 0.15), y: y + 0.5, z: p.z + R(-0.15, 0.15), vx: 0, vy: R(0.8, 1.3), vz: 0, life: R(2.4, 4.2), s0: 0.16, s1: R(0.8, 1.4), c: [0.42, 0.41, 0.42], a: 0.20, drag: 0.25, g: -0.1, w: 0.7 }); }
    // soffioni e semi nei prati, di giorno e senza pioggia
    const wc = G.Climate ? G.Climate.cur : null, day = G.sky.day;
    if (day > 0.4 && !(wc && wc.rain > 0.1) && P.pos.y > 2 && !P.underground) for (let i = every('df', 1.6 * hi, dt); i > 0; i--) { const a = R(0, 6.28), d = R(3, 17), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d; const b = G.biomeAt(x, z); if (b > 3) continue; const g = G.World.groundAt(x, z); if (g < 2.5) continue; PT.add({ k: 3, x, y: g + R(0.3, 1.4), z, vx: 0, vy: R(0.05, 0.35), vz: 0, life: R(5, 9), s0: 0.028, s1: 0.03, c: [1, 1, 0.97], a: 0.85, drag: 0.6, g: -0.02, w: 1.1, wob: 0.8, spin: 1.2, fade: 1 }); }
    // polvere dei passi di corsa su sabbia e terra asciutta
    if (P.sprinting && P.onGround && !P.boat && (stp -= dt) < 0) { stp = 0.16; const g = G.World.groundAt(P.pos.x, P.pos.z); if (g > 0.7 && !(wc && wc.rain > 0.1) && Math.abs(P.pos.y - g) < 0.2) { const sand = g < 2.4 || G.biomeAt(P.pos.x, P.pos.z) === 4; if (sand) for (let i = 0; i < 3; i++) PT.add({ k: 0, x: P.pos.x + R(-0.2, 0.2), y: g + 0.06, z: P.pos.z + R(-0.2, 0.2), vx: R(-0.4, 0.4), vy: R(0.2, 0.7), vz: R(-0.4, 0.4), life: R(0.6, 1.2), s0: 0.08, s1: R(0.3, 0.55), c: [0.86, 0.74, 0.55], a: 0.28, drag: 2, g: 0.3, w: 0.4 }); } }
  }
  PT.update = function (dt, P) {
    // funghi che di notte fanno una luce tenue
    if (G.MAT && G.MAT.mush) { G.MAT.mush.emissive.setRGB(0.04, 0.55, 0.42); G.MAT.mush.emissiveIntensity = (G.sky.dark || 0) * 1.1; }
    const on = G.settings.fx !== false && G.started; if (!on) { PT.list.length = 0; if (mesh) mesh.geometry.instanceCount = 0; return; }
    if (!mesh) init();
    emit(dt, P);
    const wd = G.Boats ? G.Boats.wind.dir : 0, ws = Math.min(2.2, G.shared.uWind.value) * 1.3, wx = Math.sin(wd) * ws, wz = Math.cos(wd) * ws, L = PT.list, cam = G.camera.position;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.exp(-(p.drag || 0) * dt), w = (p.w || 0) * dt * 1.4; p.vx = p.vx * k + wx * w; p.vz = p.vz * k + wz * w; p.vy = p.vy * k - (p.g || 0) * dt;
      if (p.wob) { p.vx += Math.sin(p.t * 5 + p.sd * 40) * p.wob * dt; p.vz += Math.cos(p.t * 4.3 + p.sd * 31) * p.wob * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.va * dt; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; }
    L.sort((a, b) => b.d - a.d);
    for (let i = 0; i < L.length; i++) { const p = L[i], u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * (p.k ? u : Math.sqrt(u)); let a = p.a * (p.k === 0 ? Math.min(1, u * 7) * (1 - u) * (1 - u * 0.3) : p.k >= 3 ? Math.min(1, u * 6, (1 - u) * 6) : 1 - u * u);
      let rot = p.rot, st = 1; if (p.st) { st = 1 + Math.min(4, Math.abs(p.vy) * 0.9); rot = 0; }
      aP.setXYZW(i, p.x, p.y, p.z, s); aC.setXYZW(i, p.c[0], p.c[1], p.c[2], a); aX.setXYZW(i, rot, p.k, st, p.sd); }
    mesh.geometry.instanceCount = L.length; aP.needsUpdate = aC.needsUpdate = aX.needsUpdate = true;
  };
  PT.render = function (Rn, cam, S, rtA, rtB, fog) {
    if (!mesh || !PT.list.length) return; const u = mat.uniforms;
    u.tDepth.value = rtA.depthTexture; u.uRes.value.set(G.rtSize[0], G.rtSize[1]); u.uNear.value = cam.near; u.uFar.value = cam.far; u.uSun.value.copy(S.lightDir || S.sun); u.uSunCol.value.copy(S.light); u.uAmb.value.copy(S.amb); u.uFog.value = fog; u.uHor.value.copy(S.hor);
    Rn.setRenderTarget(rtB); Rn.autoClear = false; Rn.render(PT.scene, cam); Rn.autoClear = true;
  };
  PT.clear = () => { PT.list.length = 0; };
})();
