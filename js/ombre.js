'use strict';
/* ==========================================================
   Ombre morbide.
   1) ombra delle montagne: una mappa larga più di un chilometro dice,
      per ogni punto, fino a che altezza arriva l'ombra dei rilievi
      verso il sole. Il bordo si allarga con la distanza.
   2) ombre vicine (alberi, rocce, case): il bordo è netto dove l'oggetto
      tocca terra e sfuma allontanandosi (PCSS).
   ========================================================== */
(function () {
  const G = globalThis.G, N = 144, CS = 9;
  const OM = (G.Ombre = { U: { tMS: { value: null }, uMS: { value: new THREE.Vector4(0, 0, 0, 0) } } });
  OM.GLSL = `
    uniform highp sampler2D tMS; uniform vec4 uMS;
    float mountSh(vec3 p){ if (uMS.w < 0.5) return 1.0; vec2 q = (p.xz - uMS.xy) / uMS.z; if (q.x < 1.0 || q.y < 1.0 || q.x > ${(N - 2).toFixed(1)} || q.y > ${(N - 2).toFixed(1)}) return 1.0;
      ivec2 i = ivec2(floor(q)); vec2 f = fract(q); vec2 s = mix(mix(texelFetch(tMS, i, 0).xy, texelFetch(tMS, i + ivec2(1, 0), 0).xy, f.x), mix(texelFetch(tMS, i + ivec2(0, 1), 0).xy, texelFetch(tMS, i + ivec2(1, 1), 0).xy, f.x), f.y);
      float w = 1.2 + s.y * 0.035; return 1.0 - smoothstep(1.4, 1.4 + w * 2.0, s.x - p.y) * smoothstep(0.0, 6.0, min(min(q.x - 1.0, q.y - 1.0), min(${(N - 2).toFixed(1)} - q.x, ${(N - 2).toFixed(1)} - q.y))); }`;
  let H = null, D = null, tex = null, ox = 1e9, oz = 1e9, row = 0, sx = 9, sy = 9, sz = 9, dirty = false, cache = new Map();
  { const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; OM.U.tMS.value = t; }
  const hC = (i, j) => { const k = i * 1048576 + j; let v = cache.get(k); if (v === undefined) cache.set(k, (v = G.heightAt(i * CS, j * CS))); return v; };
  function sweep(d) { // dal lato del sole verso quello opposto
    const ax = Math.abs(d.x) >= Math.abs(d.z), a = ax ? d.x : d.z, b = ax ? d.z : d.x, s = Math.sign(a) || 1, off = b / Math.abs(a), l = Math.hypot(1, off) * CS, drop = l * Math.max(0.02, d.y) / Math.max(1e-3, Math.hypot(d.x, d.z)), A = tex.image.data;
    for (let q = 0; q < N; q++) { const u = s > 0 ? N - 1 - q : q; for (let v = 0; v < N; v++) { const o = ax ? v * N + u : u * N + v; let S = -999, W = 0; if (q) { const pu = u + s, f = v + off, i = Math.floor(f), t = f - i; if (i >= 0 && i < N - 1) { const o1 = ax ? i * N + pu : pu * N + i, o2 = ax ? (i + 1) * N + pu : pu * N + i + 1, s1 = Math.max(A[o1 * 4], H[o1]), s2 = Math.max(A[o2 * 4], H[o2]), w1 = A[o1 * 4] > H[o1] ? A[o1 * 4 + 1] : 0, w2 = A[o2 * 4] > H[o2] ? A[o2 * 4 + 1] : 0; S = s1 + (s2 - s1) * t - drop; W = w1 + (w2 - w1) * t + l; } } A[o * 4] = S; A[o * 4 + 1] = W; } }
    tex.needsUpdate = true;
  }
  OM.reset = () => { cache.clear(); ox = 1e9; row = 0; OM.U.uMS.value.w = 0; };
  OM.update = function (cam, S) {
    const on = !G.lowQ() && (G.settings.shadows || 0) > 0 && G.settings.mshadow !== false; const u = OM.U.uMS.value; if (!on) { u.w = 0; return; }
    if (!H) { H = new Float32Array(N * N); D = new Float32Array(N * N); tex = new THREE.DataTexture(new Float32Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.FloatType); OM.U.tMS.value = tex; }
    const wx = Math.round(cam.position.x / CS / 12) * 12 - N / 2, wz = Math.round(cam.position.z / CS / 12) * 12 - N / 2;
    // le altezze si leggono poche righe per fotogramma: niente scatti
    if (wx !== OM.nx || wz !== OM.nz) { OM.nx = wx; OM.nz = wz; row = 0; if (cache.size > 90000) cache.clear(); }
    if (row < N) { const t0 = performance.now(); while (row < N && performance.now() - t0 < (u.w ? 1.2 : 30)) { for (let i = 0; i < N; i++) D[row * N + i] = hC(wx + i, wz + row); row++; } if (row < N) return; H.set(D); ox = wx; oz = wz; dirty = true; }
    const d = S.lightDir || S.sun; if (dirty || Math.abs(d.x - sx) + Math.abs(d.y - sy) + Math.abs(d.z - sz) > 0.006) { dirty = false; sx = d.x; sy = d.y; sz = d.z; sweep(d); u.set(ox * CS, oz * CS, CS, 1); }
  };
  // ombre vicine: la sfumatura cresce con la distanza tra chi fa ombra e chi la riceve
  OM.pcss = function () {
    const C = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', s = C[k], i = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), j = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', i); if (i < 0 || j < 0) return false;
    C[k] = s.slice(0, i) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			{ // shadowRadius = quanto si allarga la sfumatura per unità di profondità
			float an = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); mat2 rm = mat2(cos(an), sin(an), -sin(an), cos(an)); vec2 tx = 1.0 / shadowMapSize;
			float sr = max(shadowRadius * 0.045, tx.x * 2.5), bz = 0.0, bn = 0.0;
			for (int i = 0; i < 6; i++) { float f = (float(i) + 0.5) / 6.0, a = float(i) * 2.39996; float z = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + rm * vec2(cos(a), sin(a)) * sqrt(f) * sr)); if (z < shadowCoord.z) { bz += z; bn += 1.0; } }
			if (bn > 0.5) { float pr = clamp((shadowCoord.z - bz / bn) * shadowRadius, tx.x * 1.1, sr); shadow = 0.0; for (int i = 0; i < 11; i++) { float f = (float(i) + 0.5) / 11.0, a = float(i) * 2.39996 + 0.7; shadow += texture2DCompare(shadowMap, shadowCoord.xy + rm * vec2(cos(a), sin(a)) * sqrt(f) * pr, shadowCoord.z); } shadow /= 11.0; }
			}
		` + s.slice(j); return true;
  };
  OM.pcss();
})();
