'use strict';
/* ==========================================================
   Acqua dei fiumi: superficie che scorre (segue le anse), rapide,
   schiuma, cascate vere, nebbia d'acqua. Il percorso, il livello e il
   letto li decide worldgen.js; qui si disegna e si fa sentire.
   L'acqua si disegna dopo la scena, quindi vede il fondo attraverso
   (rifrazione) e sa quanto è profonda in ogni punto.
   ========================================================== */
(function () {
  const G = globalThis.G;
  const A = (G.Acque = { map: new Map() });
  const V3 = THREE.Vector3;
  let mat = null, fallMat = null;
  const HEAD = `
    uniform sampler2D tScene, tDepth, tNormal; uniform vec2 uRes; uniform float uNear, uFar, uTime, uFogDen, uUnder, uSSR; uniform mat4 uVP;
    uniform vec3 uCam, uSunDir, uSunCol, uZen, uHor, uAmb;
    float lin(float d){ float z = d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
    float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
    vec3 skyC(vec3 r){ float y = max(r.y, 0.0); return mix(uHor, uZen, pow(y, 0.42)); }
    vec3 fogIt(vec3 col, vec3 V, float dist){ float fd = dist * uFogDen; float fog = 1.0 - exp(-fd*fd); return mix(col, mix(uHor, uZen, 0.08) + uSunCol*0.06*pow(max(dot(-V, uSunDir),0.0), 6.0), fog); }
    float lightL(){ return clamp(dot(uSunCol, vec3(0.3,0.5,0.2))*0.32 + dot(uAmb, vec3(0.3,0.5,0.2))*0.8, 0.02, 1.3); }`;
  function init() {
    if (mat) return;
    const wu = G._water.material.uniforms, U = {};
    for (const k of ['tScene', 'tDepth', 'tNormal', 'uRes', 'uNear', 'uFar', 'uTime', 'uFogDen', 'uUnder', 'uSSR', 'uVP', 'uCam', 'uSunDir', 'uSunCol', 'uZen', 'uHor', 'uAmb']) U[k] = wu[k];
    mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending, uniforms: U,
      vertexShader: `attribute vec4 aF; attribute vec2 aT; attribute vec2 aK; uniform float uTime; varying vec4 vF; varying vec2 vTg; varying vec2 vK; varying vec3 vP; varying float vZ;
        float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        void main(){ vF = aF; vTg = aT; vK = aK; vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
          // rilievo dell'acqua: increspature che corrono e onde ferme sulle rapide (noise displacement)
          float mid = 1.0 - aF.y * aF.y; vec2 q = vec2(aF.x, aF.y * aF.z);
          p.y += ((vn(vec2(q.x * 0.55 - uTime * aF.w * 0.55, q.y * 0.7)) - 0.5) * (0.05 + 0.10 * aK.x) + (vn(vec2(q.x * 1.3 - uTime * 0.25, q.y * 1.1 + 9.0)) - 0.5) * 0.16 * aK.x + (vn(q * 0.9 + uTime * 1.3) - 0.5) * 0.12 * aK.y) * mid;
          vP = p; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: HEAD + `
        varying vec4 vF; varying vec2 vTg; varying vec2 vK; varying vec3 vP; varying float vZ;
        void main(){
          vec2 suv = gl_FragCoord.xy / uRes; float sz = lin(texture2D(tDepth, suv).r);
          if (sz < vZ - 0.03) discard;
          vec3 V = uCam - vP; float dist = length(V); V /= dist;
          vec2 q = vec2(vF.x, vF.y * vF.z); float sp = vF.w * (1.0 - 0.45 * vF.y * vF.y), rap = vK.x, pool = vK.y;
          // due strati di onde che scorrono con la corrente (flow map): non si allungano mai
          float ph0 = fract(uTime * 0.22), ph1 = fract(uTime * 0.22 + 0.5), mixk = abs(ph0 * 2.0 - 1.0);
          vec2 fa = vec2(q.x - sp * ph0 * 4.5, q.y), fb = vec2(q.x - sp * ph1 * 4.5 + 3.7, q.y + 1.9);
          vec2 n1 = texture2D(tNormal, fa * vec2(0.10, 0.17)).xy + texture2D(tNormal, fa * vec2(0.27, 0.41) + 0.31).xy - 1.0;
          vec2 n2 = texture2D(tNormal, fb * vec2(0.10, 0.17)).xy + texture2D(tNormal, fb * vec2(0.27, 0.41) + 0.31).xy - 1.0;
          vec2 nf = mix(n1, n2, mixk) * (0.30 + rap * 0.55 + pool * 0.35);
          vec3 N = normalize(vec3(nf.x * vTg.x - nf.y * vTg.y, 1.0, nf.x * vTg.y + nf.y * vTg.x));
          bool un = uUnder > 0.5 && V.y < 0.0; if (un) N = -N;
          float ndv = max(dot(N, V), 0.0), L = lightL();
          float th0 = max(sz - vZ, 0.0);
          vec2 ruv = suv + (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * 0.05 * clamp(th0 * 0.6, 0.0, 1.0) / (1.0 + dist * 0.06);
          float rz = lin(texture2D(tDepth, ruv).r); if (rz < vZ) { ruv = suv; rz = sz; }
          float thick = max(rz - vZ, 0.0), vth = thick * max(abs(V.y), 0.12);
          vec3 refr = texture2D(tScene, ruv).rgb;
          // luce che balla sul fondo
          { vec2 cp = q * 1.5 + vec2(-uTime * sp * 0.35, 0.0); float c = pow(1.0 - abs(vn(cp) - vn(cp * 1.31 + vec2(uTime * 0.4, 5.0))), 9.0); refr += refr * uSunCol * c * 1.1 * exp(-vth * 0.9) * smoothstep(0.03, 0.25, vth); }
          // acqua di montagna: limpida, verde-azzurra dove è fonda
          vec3 T = exp(-vec3(0.95, 0.24, 0.27) * (thick * 0.45 + vth * 0.75));
          vec3 col = refr * T + mix(vec3(0.02, 0.13, 0.12), vec3(0.05, 0.25, 0.22), pool * 0.6 + rap * 0.4) * L * (1.0 - T.g);
          vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; float fr = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
          vec3 refl = skyC(R);
          // rive e alberi riflessi
          { vec3 Rr = reflect(-V, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.45))); float tt = 0.35; float hit = 0.0;
            for (int i = 0; i < 16; i++) { if (uSSR < 0.5 && i > 8) break; tt *= uSSR > 0.5 ? 1.42 : 1.85; vec4 cl = uVP * vec4(vP + Rr * tt, 1.0); vec3 nd = cl.xyz / cl.w; if (abs(nd.x) > 1.0 || abs(nd.y) > 1.0 || cl.w < 0.0) break;
              vec2 u2 = nd.xy * 0.5 + 0.5; float s2 = lin(texture2D(tDepth, u2).r); if (cl.w > s2 + 0.1 && cl.w < s2 + tt * 0.5 + 1.5) { vec3 sc = fogIt(texture2D(tScene, u2).rgb, V, dist + tt); refl = mix(refl, sc, 0.92 * smoothstep(1.0, 0.8, abs(nd.x)) * smoothstep(1.0, 0.85, abs(nd.y))); hit = 1.0; break; } }
            // senza riscontro sullo schermo: in mezzo al bosco si riflette il verde scuro delle sponde, non il cielo aperto
            if (hit < 0.5) refl = mix(refl, vec3(0.045, 0.075, 0.035) * L * 1.6, 0.55 * (1.0 - smoothstep(0.25, 0.7, R.y))); }
          col = mix(col, refl, clamp(fr, 0.0, 0.85) * (un ? 0.2 : 1.0));
          float spc = max(dot(R, uSunDir), 0.0); col += uSunCol * (pow(spc, 600.0) * 5.0 + pow(spc, 60.0) * 0.12);
          // schiuma: filetti nella corrente, creste sulle rapide, ribollio sotto le cascate, bordo contro le rive e i sassi
          float f1 = mix(vn(fa * vec2(1.1, 3.4)) * 0.6 + vn(fa * vec2(3.1, 7.5)) * 0.4, vn(fb * vec2(1.1, 3.4)) * 0.6 + vn(fb * vec2(3.1, 7.5)) * 0.4, mixk);
          float f2 = vn(vP.xz * 3.1 + uTime * vec2(0.9, -0.7)) * 0.55 + vn(vP.xz * 8.0 - uTime * 1.3) * 0.45;
          float edge = (1.0 - smoothstep(0.0, 0.16 + rap * 0.22, vth)) * smoothstep(0.0, 0.03, vth);
          float foam = smoothstep(0.66, 0.90, f1 * 0.72 + f2 * 0.28 + rap * 0.24) * smoothstep(0.25, 0.62, f2) * (0.12 + rap * 0.80) + edge * smoothstep(0.35, 0.75, f1 * 0.5 + f2 * 0.5) * (0.30 + rap * 0.5);
          // merletto: la schiuma si apre in una rete sempre più rada allontanandosi dalla cascata
          vec2 lp = vP.xz + vec2(vn(vP.xz * 0.9 + uTime * 0.35), vn(vP.xz * 0.9 - uTime * 0.31 + 7.0)) * 1.3 - vTg * uTime * 0.7;
          float lc = (1.0 - abs(vn(lp * 1.7) * 2.0 - 1.0)) * 0.55 + (1.0 - abs(vn(lp * 4.3 + 3.0) * 2.0 - 1.0)) * 0.45;
          foam *= mix(1.0, smoothstep(0.28, 0.74, lc), 0.7 * (1.0 - pool));
          foam = max(foam, smoothstep(1.02 - pool * 0.42, 1.10 - pool * 0.22, lc + pool * 0.10 + (f2 - 0.5) * 0.12) * step(0.02, pool) * 0.85);
          foam = max(foam, smoothstep(1.16 - pool * 0.74, 1.36 - pool * 0.62, f2 * 0.62 + f1 * 0.38 + pool * 0.18) * step(0.02, pool) * (0.72 + 0.28 * f2));
          col = mix(col, vec3(0.80, 0.87, 0.90) * (0.72 + 0.36 * f2) * (L * 0.88 + 0.03), clamp(foam, 0.0, 0.94));
          col = fogIt(col, V, dist);
          float a = smoothstep(0.0, 0.05, th0); // riva morbida
          vec3 under = fogIt(texture2D(tScene, suv).rgb, V, dist);
          gl_FragColor = vec4(mix(under, col, a), 0.0);
        }`,
    });
    fallMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending, uniforms: U,
      vertexShader: `attribute vec4 aF; attribute vec3 aN; uniform float uTime; varying vec4 vF; varying vec3 vP; varying vec3 vN; varying float vZ;
        float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        void main(){ vF = aF; vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; float d = aF.y * aF.w; // metri caduti
          float v = uTime * 3.4; p += aN * ((vn(vec2(aF.x * aF.z * 1.6, d * 0.55 - v)) - 0.5) * (0.16 + 0.30 * aF.y) + (vn(vec2(aF.x * aF.z * 4.1, d * 1.3 - v * 1.7)) - 0.5) * 0.14);
          vP = p; vN = aN; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: HEAD + `
        varying vec4 vF; varying vec3 vP; varying vec3 vN; varying float vZ;
        void main(){
          vec2 suv = gl_FragCoord.xy / uRes; float sz = lin(texture2D(tDepth, suv).r); if (sz < vZ - 0.03) discard;
          vec3 V = uCam - vP; float dist = length(V); V /= dist; float L = lightL();
          float k = vF.y, d = k * vF.w, x = vF.x * vF.z; float t = uTime;
          // veli d'acqua: strisce lunghe che cadono sempre più veloci
          float fall = sqrt(d + 0.15) * 2.2, u = x + (vn(vec2(x * 0.8, d * 0.35 - t)) - 0.5) * 0.35 * k;
          float s1 = vn(vec2(u * 3.4, fall * 1.1 - t * 2.6)), s2 = vn(vec2(u * 9.0, fall * 2.3 - t * 4.6)), s3 = vn(vec2(u * 21.0, fall * 4.6 - t * 7.4));
          float s = s1 * 0.45 + s2 * 0.33 + s3 * 0.22;
          float e = 1.0 - abs(vF.x), body = smoothstep(0.0, 0.20 + 0.25 * k, e + (s1 - 0.5) * 0.5 * (0.35 + k));
          float white = smoothstep(0.30 - k * 0.12, 0.72, s + k * 0.10) * smoothstep(0.0, 0.10, k + 0.02);
          float a = clamp(body * mix(0.62, 1.0, white) * mix(1.0, smoothstep(0.20, 0.46, s + 0.12), k * 0.8), 0.0, 1.0);
          vec2 ruv = suv + vec2(s2 - 0.5, s1 - 0.5) * 0.02 / (1.0 + dist * 0.05); vec3 back = texture2D(tScene, ruv).rgb, bk0 = texture2D(tScene, suv).rgb;
          vec3 thin = back * vec3(0.62, 0.80, 0.80) + vec3(0.03, 0.16, 0.17) * L; // vicino al labbro è vetro verde
          float lit = 0.62 + 0.38 * max(dot(normalize(vN + vec3(0.0, 0.3, 0.0)), uSunDir), 0.0); float back2 = pow(max(dot(-V, uSunDir), 0.0), 3.0) * 0.5;
          vec3 wcol = mix(vec3(0.62, 0.76, 0.80), vec3(0.90, 0.95, 0.98), smoothstep(0.35, 0.8, s)) * (L * lit * 0.92 + 0.03) + uSunCol * back2 * 0.35;
          vec3 col = mix(thin, wcol, white);
          col += uSunCol * pow(max(dot(reflect(-V, normalize(vN + vec3((s2 - 0.5), 0.0, (s1 - 0.5)) * 0.8)), uSunDir), 0.0), 40.0) * 0.5 * (1.0 - white);
          col = fogIt(col, V, dist); vec3 bg = fogIt(bk0, V, dist);
          a *= smoothstep(0.0, 0.10, sz - vZ + 0.03);
          if (a < 0.02) discard;
          gl_FragColor = vec4(mix(bg, col, a), 0.0);
        }`,
    });
  }
  A.materials = () => { init(); return [mat, fallMat]; };

  /* ---------------- geometria di un fiume ---------------- */
  const CS = 10; // punti da riva a riva
  function build(R) {
    init();
    const grp = [], P = R.p, F = R.falls, n = P.length;
    // dove il fiume è diventato mare si ferma (il mare ha la sua acqua)
    let end = n - 1; for (let i = 1; i < n; i++) if (P[i].L < 0.06 && !R.join) { end = Math.min(n - 1, i + 3); break; }
    const cuts = [0, ...F.map((f) => f.i).filter((i) => i <= end), end + 1];
    const speed = (i) => { const a = P[Math.max(0, i - 3)], b = P[Math.min(n - 1, i + 3)], sl = Math.max(0, (a.L - b.L) / Math.max(1, b.s - a.s)); return { v: 0.55 + Math.min(1.7, sl * 26), r: Math.min(1, sl * 16) }; };
    for (let q = 0; q < cuts.length - 1; q++) {
      const i0 = cuts[q], i1 = cuts[q + 1] - 1; if (i1 - i0 < 1) continue;
      const rows = [];
      if (q > 0) { const a = P[i0 - 1], b = P[i0]; rows.push({ x: a.x + (b.x - a.x) * 0.45, z: a.z + (b.z - a.z) * 0.45, L: b.L, w: b.w, tx: b.tx, tz: b.tz, s: a.s + (b.s - a.s) * 0.45, pool: 1, sp: { v: 0.6, r: 0.4 } }); }
      const hF = q > 0 ? Math.min(1, F[q - 1].h / 4) : 0;
      for (let i = i0; i <= i1; i++) { const p = P[i], dn = q > 0 ? (p.s - P[i0].s) : 99; let sp = speed(i); if (cuts[q + 1] <= end && P[Math.min(i1 + 1, n - 1)].s - p.s < 5) sp = { v: 1.6, r: Math.max(sp.r, 0.35) }; if (dn < 7) sp = { v: Math.min(sp.v, 0.8), r: Math.max(0.15, sp.r * 0.4) }; rows.push({ x: p.x, z: p.z, L: p.L, w: p.w, tx: p.tx, tz: p.tz, s: p.s, pool: Math.max(0, 1 - dn / (5 + hF * 5)) * (0.55 + 0.45 * hF), sp }); }
      if (cuts[q + 1] <= end) { const a = P[i1], b = P[i1 + 1]; rows.push({ x: a.x + (b.x - a.x) * 0.40, z: a.z + (b.z - a.z) * 0.40, L: a.L, w: a.w, tx: a.tx, tz: a.tz, s: a.s + (b.s - a.s) * 0.40, pool: 0, sp: { v: 2, r: 0.5 } }); }
      const mid = rows[rows.length >> 1], pos = [], f = [], tg = [], k = [], idx = [];
      for (const r of rows) for (let c = 0; c <= CS; c++) { const u = c / CS * 2 - 1, w = r.w + 0.55; pos.push(r.x - r.tz * u * w - mid.x, r.L - mid.L, r.z + r.tx * u * w - mid.z); f.push(r.s, u, w, r.sp.v); tg.push(r.tx, r.tz); k.push(r.sp.r, r.pool); }
      for (let j = 0; j < rows.length - 1; j++) for (let c = 0; c < CS; c++) { const a = j * (CS + 1) + c, b = a + CS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(tg, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 2)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
      const m = new THREE.Mesh(g, mat); m.position.set(mid.x, mid.L, mid.z); m.renderOrder = 11; m.updateMatrixWorld(); G._waterScene.add(m); grp.push(m);
    }
    const falls = [];
    for (const fl of F) {
      if (fl.i > end) continue;
      const a = P[fl.i - 1], b = P[fl.i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l, H = fl.top - fl.bot;
      const ox = a.x + dx * 0.36, oz = a.z + dz * 0.36, v = 1.5 + Math.min(1.6, H * 0.16), NR = 12 + Math.round(Math.min(10, H)), W = a.w * 0.94, pos = [], f = [], nr = [], idx = [], NC = 16;
      for (let j = 0; j <= NR; j++) { const kk = j / NR, y = H * kk, tm = Math.sqrt(2 * Math.max(0, y) / 9.8), out = v * tm + 0.05, w = W * (1 + 0.10 * kk);
        for (let c = 0; c <= NC; c++) { const u = c / NC * 2 - 1, rg = 0.18 * G.nA((ox + u * 5) * 0.7, (oz + u * 3) * 0.7) * kk; pos.push(tx * (out + rg) - tz * u * w, -y + (j === NR ? -0.15 : 0.02), tz * (out + rg) + tx * u * w); f.push(u, kk, w, H); nr.push(tx * 0.95, 0.3, tz * 0.95); } }
      for (let j = 0; j < NR; j++) for (let c = 0; c < NC; c++) { const p = j * (NC + 1) + c, q = p + NC + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 4)); g.setAttribute('aN', new THREE.Float32BufferAttribute(nr, 3)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
      const m = new THREE.Mesh(g, fallMat); m.position.set(ox, fl.top, oz); m.renderOrder = 11; m.updateMatrixWorld(); G._waterScene.add(m); grp.push(m);
      const reach = v * Math.sqrt(2 * H / 9.8);
      falls.push({ x: ox + tx * reach, y: fl.bot, z: oz + tz * reach, tx, tz, w: W, h: H, top: fl.top, ox, oz, v });
    }
    return { R, grp, falls };
  }
  const drop = (o) => { for (const m of o.grp) { G._waterScene.remove(m); m.geometry.dispose(); } };
  A.clear = function () { for (const o of A.map.values()) drop(o); A.map.clear(); };
  A.falls = () => { const l = []; for (const o of A.map.values()) for (const f of o.falls) l.push(f); return l; };
  let tick = 0;
  A.update = function (dt, P, t) {
    if (!G._water) return;
    const px = P.pos.x, pz = P.pos.z;
    if ((tick -= dt) <= 0) {
      tick = 0.5; const near = new Set(), rad = Math.min(420, (G.settings.view + 1) * G.CHUNK);
      for (const R of G.riversNear(px, pz, rad)) { near.add(R); if (!A.map.has(R)) A.map.set(R, build(R)); }
      for (const [R, o] of A.map) if (!near.has(R)) { drop(o); A.map.delete(R); }
      // celle vicine preparate in anticipo, una alla volta: niente scatti quando si cammina
      let made = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = px + a * 560, z = pz + b * 560; if (!made && !G.riverReady(x, z)) { G.riversNear(x, z, 0); made = 1; } }
    }
    // la corrente porta con sé chi è in acqua
    if (!P.boat && !P.fly) { const r = G.riverAt(px, pz); if (r && r.e < 0 && P.pos.y < r.L - 0.35) { const dep = Math.min(1, (r.L - P.pos.y) / 1.5), v = (0.7 + (r.fall ? 2 : 0)) * dep * (P.swim ? 1.5 : 0.35); P.pos.x += r.tx * v * dt; P.pos.z += r.tz * v * dt; } }
    // rumore: cascata forte vicino, mormorio lungo il fiume
    let k = 0; for (const o of A.map.values()) { for (const f of o.falls) k = Math.max(k, (1 - Math.hypot(f.x - px, f.y - P.pos.y, f.z - pz) / (22 + f.h * 6)) * Math.min(1, 0.45 + f.h * 0.09)); }
    const r = G.riverAt(px, pz); if (r && r.L > 0.2) k = Math.max(k, 0.16 * (1 - Math.max(0, r.e) / 26));
    A.noise = Math.max(0, k);
  };
})();
