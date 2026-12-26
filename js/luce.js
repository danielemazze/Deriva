'use strict';
/* ==========================================================
   Luce: raggi volumetrici veri (la foschia si illumina dove arriva
   il sole e resta scura dove c'è ombra: si legge la mappa delle ombre)
   e bagliore (bloom) a più livelli. Tutto a mezza risoluzione o meno.
   ========================================================== */
(function () {
  const G = globalThis.G;
  const LU = (G.Luce = { U: { tVol: { value: null }, tBloom: { value: null }, uVolK: { value: 0 }, uBloomK: { value: 0 } } });
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  let vol, blur, down, up, rtV, rtV2, mips = [], black, key = '';
  function init() {
    if (vol) return;
    black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    LU.U.tVol.value = black; LU.U.tBloom.value = black;
    const M = (u, fs) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: VS, fragmentShader: fs });
    vol = M({ tDepth: { value: null }, tSh: { value: null }, uSM: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uNear: { value: 0.1 }, uFar: { value: 2000 }, uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uTime: G.shared.uTime, uDen: { value: 0.01 }, uN: { value: 18 }, uMax: { value: 60 }, uF: { value: 0 }, uGY: { value: 0 }, uFl: G.Cascate.S.uFl, uFd: G.Cascate.S.uFd, uFN: G.Cascate.S.uFN, tMS: G.Ombre.U.tMS, uMS: G.Ombre.U.uMS, uLk: G.Laghi.S.uLk, uLkN: G.Laghi.S.uLkN, uMist: G.Laghi.S.uMist, uAmbF: G.Laghi.S.uAmbF }, G.Ombre.GLSL + `
      #include <packing>
      uniform sampler2D tDepth, tSh; uniform mat4 uSM, uInvProj, uCamWorld; uniform float uNear, uFar, uTime, uDen, uMax, uF, uGY; uniform int uN, uFN, uLkN; uniform vec4 uLk[2]; uniform float uMist; uniform vec3 uAmbF; uniform vec4 uFl[4], uFd[4]; uniform vec3 uSun, uCol; varying vec2 vUv;
      float lin(float d){ float z = d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
      float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y), mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec4 vr = uInvProj * vec4(vUv*2.0-1.0, 1.0, 1.0); vec3 rv = normalize(vr.xyz / vr.w); vec3 ray = normalize((uCamWorld * vec4(rv, 0.0)).xyz), cp = uCamWorld[3].xyz;
        float dist = min(lin(texture2D(tDepth, vUv).r) / max(-rv.z, 1e-3), uMax);
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uF, vec2(0.06711056, 0.00583715))));
        float st = dist / float(uN), acc = 0.0, tr = 1.0, shd = 0.0, mist = 0.0, trM = 1.0, fogA = 0.0;
        float mu = dot(ray, uSun), g = 0.70, ph = (1.0 - g*g) / pow(1.0 + g*g - 2.0*g*mu, 1.5) * 0.30 + 0.07;
        for (int i = 0; i < uN; i++) {
          vec3 p = cp + ray * st * (float(i) + jit);
          vec4 sc = uSM * vec4(p, 1.0); vec3 s = sc.xyz / sc.w;
          float lit = 1.0; if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) lit = step(s.z - 0.0015, unpackRGBAToDepth(texture2D(tSh, s.xy))); shd += 1.0 - lit; lit *= mountSh(p);
          float d = uDen * (0.35 + 1.3 * n3(p * vec3(0.16, 0.30, 0.16) + vec3(uTime * 0.09, 0.0, uTime * 0.06))) * exp(-max(p.y - uGY - 2.0, 0.0) * 0.055);
          // nebbia d'acqua attorno alle cascate: densa dove batte, più rada salendo
          for (int j = 0; j < 4; j++) { if (j >= uFN) break; vec3 q = p - uFl[j].xyz; vec2 sd = vec2(-uFd[j].y, uFd[j].x); float H = uFl[j].w, l = dot(q.xz, sd), f = dot(q.xz, uFd[j].xy) - 1.2; l = max(abs(l) - uFd[j].z * 0.7, 0.0); float R = 1.6 + H * 0.42; if (q.y < -0.5 || f * f + l * l > R * R * 9.0) continue;
            float md = exp(-(f * f + l * l) / (R * R)) * exp(-max(q.y, 0.0) / (0.8 + H * 0.42)) * (0.016 + 0.0045 * min(H, 8.0)) * (0.25 + 1.5 * n3(p * vec3(0.9, 0.7, 0.9) + vec3(0.0, -uTime * 0.5, uTime * 0.25))); d += md; mist += md * lit * st * tr; }
          // nebbia sul lago: bassa, a banchi che scorrono piano; all'alba e al tramonto è più fitta
          for (int j = 0; j < 2; j++) { if (j >= uLkN) break; float y = p.y - uLk[j].w, l = length(p.xz - uLk[j].xy); if (y < -0.4 || y > 9.0 || l > uLk[j].z * 1.7) continue;
            float bk = n3(vec3(p.x * 0.055 + uTime * 0.035, uTime * 0.03, p.z * 0.055 - uTime * 0.02)), wi = n3(vec3(p.x * 0.24 - uTime * 0.10, p.y * 0.55 - uTime * 0.06, p.z * 0.24)); float hg = 0.55 + 2.3 * bk * bk;
            float md = uMist * exp(-max(y, 0.0) / hg) * smoothstep(1.65, 0.75, l / uLk[j].z) * (0.25 + 1.5 * smoothstep(0.25, 0.8, bk * 0.6 + wi * 0.4)) * 0.105; float a = 1.0 - exp(-md * st); fogA += a * trM * (0.35 + 0.65 * lit); trM *= 1.0 - a; d += md; }
          acc += lit * d * st * tr; tr *= exp(-d * st);
        }
        vec3 o = uCol * acc * ph * mix(0.17, 1.25, smoothstep(0.03, 0.40, shd / float(uN))); o /= 1.0 + dot(o, vec3(0.3, 0.55, 0.15)) * 0.8; o += uCol * mist * 0.07;
        float an = degrees(acos(clamp(dot(ray, -uSun), -1.0, 1.0))); vec3 bow = exp(-pow((vec3(an) - vec3(42.4, 41.2, 40.0)) / vec3(0.75, 0.8, 0.9), vec3(2.0))); o += uCol * bow * min(mist * 1.6, 0.6) * 0.17;
        o += (uAmbF * 0.95 + uCol * 0.10) * fogA; gl_FragColor = vec4(o, trM);
      }`);
    blur = M({ t: { value: null }, uD: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 uD; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv) * 0.26; for (int i = 1; i < 4; i++) { float f = float(i), w = i == 1 ? 0.20 : i == 2 ? 0.11 : 0.06; c += (texture2D(t, vUv + uD * f * 1.35) + texture2D(t, vUv - uD * f * 1.35)) * w; } gl_FragColor = c; }');
    down = M({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uTh: { value: 1.1 } }, `
      uniform sampler2D t; uniform vec2 uPx; uniform float uFirst, uTh; varying vec2 vUv;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o * uPx).rgb, vec3(12.0)); if (uFirst > 0.5) { float l = max(max(c.r, c.g), c.b); float k = clamp(l - uTh * 0.6, 0.0, uTh * 0.8); k = k * k / (uTh * 3.2 + 1e-4); c *= max(k, l - uTh) / max(l, 1e-4); c /= 1.0 + dot(c, vec3(0.3, 0.55, 0.15)) * 0.25; } return c; }
      void main(){ vec3 c = s(vec2(0.0)) * 0.125 + (s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0))) * 0.125 + (s(vec2(-2.0,0.0)) + s(vec2(2.0,0.0)) + s(vec2(0.0,-2.0)) + s(vec2(0.0,2.0))) * 0.0625 + (s(vec2(-2.0,-2.0)) + s(vec2(2.0,-2.0)) + s(vec2(-2.0,2.0)) + s(vec2(2.0,2.0))) * 0.03125; gl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }`);
    up = M({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, `
      uniform sampler2D t; uniform vec2 uPx; uniform float uK; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; c += (texture2D(t, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(t, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, uPx.y)).rgb + texture2D(t, vUv - vec2(0.0, uPx.y)).rgb) * 2.0;
        c += texture2D(t, vUv + uPx).rgb + texture2D(t, vUv - uPx).rgb + texture2D(t, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(t, vUv + vec2(-uPx.x, uPx.y)).rgb; gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`);
    up.blending = THREE.CustomBlending; up.blendSrc = THREE.OneFactor; up.blendDst = THREE.OneFactor; up.transparent = true;
  }
  function targets() {
    const [w, h] = G.rtSize, k = w + 'x' + h; if (k === key) return; key = k;
    for (const r of [rtV, rtV2, ...mips]) if (r) r.dispose();
    const mk = (d) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    rtV = mk(2); rtV2 = mk(2); mips = [2, 4, 8, 16, 32, 64].map(mk);
  }
  const pass = (R, mat, rt, clear) => { const p = G._post; p.quad.material = mat; R.setRenderTarget(rt); R.autoClear = clear !== false; R.render(p.scene, p.cam); R.autoClear = true; };
  let fr = 0;
  // chiamata dopo che la scena (rtA) e l'immagine completa (rtB) sono pronte
  LU.render = function (R, cam, sun, S, rtA, rtB, P) {
    const set = G.settings, low = G.lowQ(), U = LU.U; init(); fr = (fr + 1) % 8;
    const volOn = !low && set.vol !== false && set.godrays !== false && sun.castShadow && sun.shadow.map && !P.under && !P.underground, bloomOn = !low && set.bloom !== false;
    U.uVolK.value = volOn ? 1 : 0; U.uBloomK.value = bloomOn ? (set.shaders ? 0.95 : 0.6) : 0;
    if (!volOn && !bloomOn) return;
    targets();
    if (volOn) {
      const u = vol.uniforms, wc = G.Climate ? G.Climate.cur : null, low2 = 1 - G.smooth(0.1, 0.55, Math.abs((S.lightDir || S.sun).y));
      u.tDepth.value = rtA.depthTexture; u.tSh.value = sun.shadow.map.texture; u.uSM.value.copy(sun.shadow.matrix); u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld); u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uSun.value.copy(S.lightDir || S.sun); u.uCol.value.copy(S.light); u.uMax.value = Math.max(sun.shadow.camera.right, G.Laghi.first ? Math.min(150, G.Laghi.dist + G.Laghi.first.R * 2) : 0); u.uF.value = fr; u.uN.value = G.hiQ() ? 24 : 14;
      const bw = G.biomeW ? G.biomeW(cam.position.x, cam.position.z, [0, 0, 0, 0]) : [0, 0];
      u.uGY.value = Math.max(0, G.heightAt(cam.position.x, cam.position.z));
      u.uDen.value = (0.0085 + low2 * 0.013 + bw[1] * 0.007 + (wc ? wc.rain * 0.006 : 0)) * (set.shaders ? 1.5 : 1) * (1 + S.dark * 0.8);
      pass(R, vol, rtV);
      blur.uniforms.t.value = rtV.texture; blur.uniforms.uD.value.set(1 / rtV.width, 0); pass(R, blur, rtV2);
      blur.uniforms.t.value = rtV2.texture; blur.uniforms.uD.value.set(0, 1 / rtV.height); pass(R, blur, rtV);
      U.tVol.value = rtV.texture;
    }
    if (bloomOn) {
      let src = rtB; down.uniforms.uTh.value = 1.35 - S.dark * 0.85;
      mips.forEach((m, i) => { down.uniforms.t.value = src.texture; down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); down.uniforms.uFirst.value = i ? 0 : 1; pass(R, down, m); src = m; });
      for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.uPx.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.uK.value = 0.85; pass(R, up, mips[i - 1], false); }
      U.tBloom.value = mips[0].texture;
    }
  };
  LU.prepare = function () { init(); };
})();
