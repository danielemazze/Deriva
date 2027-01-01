'use strict';
/* ==========================================================
   Prato filo per filo: ogni filo d'erba è un oggetto vero, disegnato
   dalla scheda video (instanced foliage). Base scura, punte chiare,
   tanti toni di verde, raffiche di vento che corrono sull'erba, l'erba
   si piega dove cammini. Nessuna carta trasparente.
   L'altezza del terreno, la densità e i toni stanno in una piccola mappa
   che segue il giocatore: la leggono sia i fili sia il terreno sotto.
   ========================================================== */
(function () {
  const G = globalThis.G;
  const PR = (G.Prato = { ready: false });
  const TILE = 8, MAXT = 512, GS = 1.6;
  const U = (PR.U = {
    tGM: { value: null }, uGM: { value: new THREE.Vector4(1, 1, 0, 0) }, // passo in metri, lato in texel, n° attivo, densità
    uGDist: { value: 60 }, uWindDir: { value: new THREE.Vector2(1, 0) }, uPush: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0)) },
    uGCam: { value: new THREE.Vector3() }, uGSun: { value: new THREE.Vector3(0, 1, 0) },
  });
  const blank = () => { const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  U.tGM.value = blank();

  /* ---------------- toni del verde (uguali per i fili e per il terreno lontano) ---------------- */
  G.GLSL_GRASS = `
    float gH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }
    // lush = umido (giungla), dry = prateria, can = sotto gli alberi, sec = siccità
    // bx = montagna, freddo, cenere, deserto
    vec3 gTone(vec2 p, float lush, float dry, float can, float sec, vec4 bx){
      float a = gN(p * 0.021), b = gN(p * 0.083 + 17.0), c = gN(p * 0.31 - 5.0);
      vec3 col = mix(vec3(0.030, 0.092, 0.014), vec3(0.072, 0.142, 0.022), smoothstep(0.25, 0.75, a * 0.6 + b * 0.4));
      col = mix(col, vec3(0.022, 0.088, 0.038), smoothstep(0.52, 0.82, b) * 0.8);              // verde bluastro
      col = mix(col, vec3(0.112, 0.138, 0.028), smoothstep(0.55, 0.85, a * 0.5 + c * 0.5) * 0.6); // oliva
      col = mix(col, vec3(0.190, 0.168, 0.058), smoothstep(0.68, 0.95, gN(p * 0.047 + 71.0)) * (0.22 + dry * 0.45)); // macchie paglierine
      col *= mix(vec3(1.0), vec3(0.62, 0.92, 0.62), lush);
      col = mix(col, col * vec3(1.22, 1.08, 0.78), dry * 0.4);
      col = mix(col, col * vec3(0.62, 0.78, 0.62), can * 0.7);
      col = mix(col, mix(vec3(0.200, 0.158, 0.048), vec3(0.128, 0.132, 0.034), a) * (0.8 + 0.5 * c), smoothstep(0.45, 1.0, dry) * 0.55);  // prateria dorata
      col = mix(col, mix(vec3(0.092, 0.100, 0.034), vec3(0.135, 0.098, 0.045), smoothstep(0.35, 0.7, b)), bx.x * 0.72);                      // pascolo d'alta quota
      col = mix(col, vec3(0.235, 0.215, 0.150) * (0.75 + 0.5 * c), bx.y * 0.85);                                                            // erba gelata e secca
      col = mix(col, vec3(0.300, 0.225, 0.100) * (0.75 + 0.5 * c), bx.w * 0.88);                                                            // ciuffi del deserto
      col = mix(col, mix(vec3(0.034, 0.028, 0.022), vec3(0.120, 0.052, 0.024), smoothstep(0.55, 0.8, c)), smoothstep(0.02, 0.35, bx.z) * 0.9); // erba bruciata
      return mix(col, vec3(0.22, 0.17, 0.07), sec * 0.6);
    }
    vec4 gCell(highp sampler2D t, vec2 xz, vec4 gm){ // altezza (stessi triangoli del terreno), densità, taglia, toni
      vec2 q = xz / gm.x, i = floor(q), f = q - i; int n = int(gm.y);
      ivec2 a = ivec2(i) % n; a += n * ivec2(lessThan(a, ivec2(0))); ivec2 b = (a + 1) % n;
      vec4 A = texelFetch(t, a, 0), B = texelFetch(t, ivec2(b.x, a.y), 0), C = texelFetch(t, ivec2(a.x, b.y), 0), D = texelFetch(t, b, 0);
      float h = f.x + f.y <= 1.0 ? A.x + (B.x - A.x) * f.x + (C.x - A.x) * f.y : D.x + (C.x - D.x) * (1.0 - f.x) + (B.x - D.x) * (1.0 - f.y);
      vec2 yz = mix(mix(A.yz, B.yz, f.x), mix(C.yz, D.yz, f.x), f.y);
      return vec4(h, yz, A.w);
    }
    // 24 bit: umido, prateria, chiome, montagna (0-15), freddo (0-15), cenere e deserto (0-3)
    void gUnpack(float w, out vec3 b, out vec4 bx){ int v = int(w + 0.5); b = vec3(v & 15, (v >> 4) & 15, (v >> 8) & 15) / 15.0; bx = vec4(float((v >> 12) & 15) / 15.0, float((v >> 16) & 15) / 15.0, float((v >> 20) & 3) / 3.0, float((v >> 22) & 3) / 3.0); }
    float gBio(highp sampler2D t, vec2 xz, vec4 gm){ int n = int(gm.y); ivec2 a = ivec2(floor(xz / gm.x)) % n; a += n * ivec2(lessThan(a, ivec2(0))); return texelFetch(t, a, 0).w; }`;

  /* ---------------- materiale dei fili ---------------- */
  function bladeMat(flower) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { uTime: G.shared.uTime, uWind: G.shared.uWind, uDry: G.shared.uDry, uWet: G.shared.uWet, uCSh: G.shared.uCSh }, G.Ombre.U);
      sh.uniforms.tTile = m.userData.tTile; sh.uniforms.uN = m.userData.uN; sh.uniforms.uTo = m.userData.uTo;
      sh.vertexShader = `
        uniform highp sampler2D tGM, tTile; uniform vec4 uGM; uniform float uGDist, uTime, uWind, uDry; uniform int uN, uTo; uniform vec2 uWindDir; uniform vec4 uPush[4]; uniform vec3 uGCam;
        varying vec3 vRoot; varying vec3 vTip; varying float vT; varying vec3 vWP; varying float vFl;
        ${flower ? 'attribute float aPet;' : ''}
        ${G.GLSL_GRASS}
        uvec3 pcg3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
        ` + sh.vertexShader.replace('#include <beginnormal_vertex>', `
          int gT = gl_InstanceID / uN, gB = gl_InstanceID - gT * uN;
          vec4 tl = texelFetch(tTile, ivec2((gT + uTo) % 32, (gT + uTo) / 32), 0);
          uvec3 rh = pcg3(uvec3(uint(int(tl.x) + 100000), uint(int(tl.y) + 100000), uint(gB${flower ? ' + 70001' : ''})));
          vec3 r1 = vec3(rh) / 4294967295.0; vec3 r2 = vec3(pcg3(rh)) / 4294967295.0;
          vec2 p0 = (tl.xy + r1.xy) * ${TILE.toFixed(1)};
          // ciuffi: i fili vicini si raccolgono attorno a un centro e se ne aprono verso l'esterno
          vec2 ci = floor(p0 / 0.62), cc = (ci + 0.2 + 0.6 * vec2(gH(ci), gH(ci + 31.7))) * 0.62; float ch = gH(ci + 7.7);
          vec4 g = gCell(tGM, p0, uGM); vec3 bio; vec4 bx; gUnpack(gBio(tGM, p0 + (r2.xy - 0.5) * 7.0, uGM), bio, bx); // ai confini i biomi si mescolano filo per filo
          float sp = clamp(max(max(bx.y, bx.z * 1.4), bx.w) + bx.x * 0.35, 0.0, 1.0);
          p0 = mix(p0, cc, ${flower ? '0.0' : 'mix(0.30, 0.74, sp) * sqrt(r1.z)'}); g.x = gCell(tGM, p0, uGM).x;
          float dist = distance(vec3(p0.x, g.x, p0.y), uGCam);
          float rank = (float(gB) + 0.5) / float(uN) * tl.w;             // posto in classifica: lontano restano solo i primi
          float dens = dist < 5.0 ? 1.0 : pow(5.0 / dist, 1.2);
          float vis = smoothstep(0.0, 0.12, dens * 1.12 - rank) * step(0.001, g.y);
          vis *= smoothstep(uGDist, uGDist * 0.72, dist);
          ${flower ? `float fz = gN(p0 * 0.055 + 40.0) * 0.6 + gN(p0 * 0.21 + 9.0) * 0.4; vis *= step(r2.z, smoothstep(0.48, 0.82, fz) * g.y * (1.0 - 0.85 * bx.w) * (1.0 - 0.45 * bio.z) * (1.0 + 0.8 * bx.x)) * step(dist, uGDist * 0.58) * step(bx.y, 0.45) * step(bx.z, 0.2);`
            : 'vis *= step(r2.z, g.y); vis *= step(gH(ci + 3.3), mix(1.0, 0.42, sp));'} // nei climi duri l'erba sta a ciuffi staccati
          float dry1 = step(0.93 - 0.25 * max(bio.y * 0.6, sp), r2.x), tall = step(0.965 - 0.075 * smoothstep(0.5, 1.0, bio.y), r2.y);
          float bh = (0.30 + 0.32 * r1.z + 0.22 * ch) * g.z * (1.0 + tall * 0.55) * vis;
          float bw = (0.0090 + 0.0080 * r2.y) * pow(clamp(dens * mix(0.32, 1.0, uGM.w), 0.03, 1.0), -0.6) * mix(1.0, 1.25, step(40.0, dist)) * step(0.001, vis);
          bw *= clamp(g.z, 0.45, 1.0) * (1.0 + 0.85 * bio.x) * (1.0 - 0.28 * sp);
          bw = max(bw, dist * 0.00115) * step(0.001, vis);
          ${flower ? 'bh = (0.30 + 0.24 * r1.z) * (0.7 + 0.3 * g.z) * vis; bw = 0.005 * step(0.001, vis);' : ''}
          float ang = r1.z * 41.0 + r2.x * 6.2832; vec2 fd = vec2(sin(ang), cos(ang));
          vec2 outw = p0 - cc; outw /= max(length(outw), 0.05);
          vec2 lean = mix(fd, outw, mix(0.5, 0.85, sp)) * (${flower ? '0.10' : '(0.16 + 0.42 * r2.z) * (1.0 + 0.55 * bio.x + 0.5 * sp)'});
          // vento: raffiche larghe che corrono sul prato + tremolio di ogni filo
          vec2 wd = uWindDir; float wA = clamp(uWind, 0.0, 2.2);
          vec2 wp = p0 - wd * uTime * (1.6 + wA * 2.2);
          float g1 = gN(wp * 0.075), g2 = gN(wp * 0.23 + 11.0);
          float gust = smoothstep(0.30, 0.85, g1 * 0.68 + g2 * 0.32);
          vec2 wb = wd * (0.05 + gust * 0.46) * wA * (0.75 + 0.5 * ch);
          float fl = sin(uTime * (3.2 + r2.x * 2.6) + r1.x * 40.0 + dot(p0, wd) * 0.9) * (0.05 + 0.10 * gust) * wA;
          wb += wd * fl + vec2(-wd.y, wd.x) * fl * 0.6;
          lean += wb / (1.0 + length(wb) * 0.55);
          // l'erba si apre dove passi
          float flat_ = 0.0;
          for (int i = 0; i < 4; i++) { vec2 dv = p0 - uPush[i].xz; float dl = length(dv), R = uPush[i].w; if (R < 0.01 || dl > R || abs(g.x - uPush[i].y) > 1.2) continue; float k = 1.0 - dl / R; lean += dv / max(dl, 0.05) * k * 1.5; flat_ = max(flat_, k); }
          float t = position.y;
          float ll = length(lean); float len = bh * (1.0 - flat_ * 0.45);
          vec3 ax = normalize(vec3(lean.x, 1.0, lean.y));
          float bend = min(ll, 1.7);
          vec3 cpos = vec3(lean.x * t * t * len, len * t * (1.0 - 0.26 * bend * t) , lean.y * t * t * len);
          vec3 tang = normalize(vec3(lean.x * 2.0 * t, 1.0 - 0.52 * bend * t, lean.y * 2.0 * t));
          vec3 toC = normalize(uGCam - vec3(p0.x, g.x + 0.3, p0.y));
          vec2 cs = normalize(vec2(toC.z, -toC.x) + 1e-4), sd0 = vec2(fd.y, -fd.x); if (dot(cs, sd0) < 0.0) cs = -cs;
          vec3 side = normalize(vec3(mix(sd0, cs, 0.5), 0.0).xzy); side = normalize(side - tang * dot(side, tang));
          float wt = position.x * max(bw * (1.0 - pow(t, 1.8) * 0.94), min(bw, dist * 0.0008)); // punte mai più sottili di un pixel
          vec3 fN = normalize(cross(side, tang)); if (fN.y < 0.0) fN = -fN;
          vec3 gPos = vec3(p0.x, g.x - 0.02, p0.y) + cpos + side * wt;
          vec3 objectNormal = normalize(fN * 0.45 + side * position.x * 0.32 + vec3(0.0, 0.95, 0.0));
          vec3 tone = gTone(p0, bio.x, bio.y, bio.z, uDry, bx);
          // ogni filo ha il suo verde: più giallo, più blu, più chiaro; qualcuno è secco
          float hv = r2.y; vec3 bc = tone * (0.72 + 0.62 * r1.x) * mix(vec3(1.0), hv < 0.5 ? vec3(1.32, 1.10, 0.62) : vec3(0.76, 1.0, 1.22), abs(hv - 0.5) * 1.5) * (0.86 + 0.28 * ch);
          bc = mix(bc, vec3(0.30, 0.235, 0.105) * (0.7 + 0.5 * r1.y), dry1 * 0.85);
          vRoot = bc * vec3(0.060, 0.070, 0.075) ; vTip = bc * mix(vec3(1.30, 1.42, 1.15), vec3(2.1, 1.75, 0.9), r2.z * r2.z * 0.6); vT = t; vFl = 0.0;
          vTip = mix(vTip, vec3(0.46, 0.34, 0.13) * (0.8 + 0.4 * r1.y), tall * smoothstep(0.35, 0.9, bio.y) * 0.9);   // spighe nella prateria
          vTip = mix(vTip, vec3(0.62, 0.66, 0.70), smoothstep(0.35, 0.9, bx.y) * (0.35 + 0.5 * r1.x));               // brina
          vTip = mix(vTip, vec3(0.42, 0.075, 0.018), smoothstep(0.2, 0.8, bx.z) * step(0.90, r1.x));                // punte ancora calde
          ${flower ? `{
            float kind = gH(floor(p0 / 5.5) + 3.0) * 0.65 + r2.x * 0.35; float cen = step(5.5, aPet);
            vec3 pc = kind < 0.24 ? vec3(0.86, 0.85, 0.78) : kind < 0.42 ? vec3(0.95, 0.62, 0.04) : kind < 0.58 ? vec3(0.78, 0.055, 0.03) : kind < 0.75 ? vec3(0.26, 0.13, 0.62) : vec3(0.88, 0.36, 0.56);
            // fiori diversi per bioma: papaveri e margherite, genziane d'alta quota, corolle tropicali, fiori di sottobosco
            if (bx.x > 0.45) pc = kind < 0.36 ? vec3(0.07, 0.10, 0.72) : kind < 0.60 ? vec3(0.88, 0.88, 0.84) : kind < 0.80 ? vec3(0.42, 0.10, 0.60) : vec3(0.92, 0.70, 0.08);
            else if (bio.x > 0.45) pc = kind < 0.40 ? vec3(0.95, 0.20, 0.02) : kind < 0.62 ? vec3(0.85, 0.03, 0.30) : kind < 0.82 ? vec3(0.95, 0.50, 0.03) : vec3(0.92, 0.86, 0.80);
            else if (bx.w > 0.4) pc = kind < 0.5 ? vec3(0.95, 0.72, 0.06) : vec3(0.90, 0.30, 0.52);
            else if (bio.y > 0.65) pc = kind < 0.45 ? vec3(0.80, 0.045, 0.02) : kind < 0.75 ? vec3(0.90, 0.88, 0.80) : vec3(0.16, 0.20, 0.72);
            else if (bio.z > 0.45) pc = kind < 0.6 ? vec3(0.88, 0.90, 0.88) : vec3(0.40, 0.22, 0.78);
            if (aPet > -0.5) {
              vec3 topP = vec3(lean.x * len, len * (1.0 - 0.26 * bend), lean.y * len); vec3 up = normalize(vec3(lean.x * 0.9, 1.0, lean.y * 0.9) + vec3(fd.x, 0.0, fd.y) * 0.35);
              vec3 e1 = normalize(cross(up, vec3(0.31, 0.0, 0.95))), e2 = cross(up, e1); float sz = (0.023 + 0.019 * r1.y) * vis * (1.0 + step(18.0, dist) * 0.8);
              float a = aPet * 1.0472; vec2 pd = vec2(cos(a), sin(a)), pn = vec2(-pd.y, pd.x);
              vec2 lp = cen > 0.5 ? position.xz * 0.42 : pd * position.y * 1.3 + pn * position.x * 0.48;
              gPos = vec3(p0.x, g.x - 0.02, p0.y) + topP + (e1 * lp.x + e2 * lp.y) * sz + up * (cen > 0.5 ? 0.25 : 0.28 * position.y) * sz;
              objectNormal = normalize(up + vec3(0.0, 0.5, 0.0)); vRoot = cen > 0.5 ? vec3(0.62, 0.36, 0.03) : pc * 0.75; vTip = cen > 0.5 ? vRoot : pc; vT = cen > 0.5 ? 1.0 : position.y; vFl = 1.0;
            } }` : ''}
          vWP = gPos;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = gPos;');
      sh.fragmentShader = 'uniform vec3 uGSun; uniform float uWet; varying vec3 vRoot; varying vec3 vTip; varying float vT; varying vec3 vWP; varying float vFl;\n' + G.GLSL_CLOUDSH + '\n' + sh.fragmentShader
        .replace('#include <map_fragment>', 'diffuseColor.rgb = mix(vRoot, vTip, vFl > 0.5 ? vT : smoothstep(0.03, 0.78, vT) * (0.34 + 0.66 * vT)) * (1.0 - uWet * 0.25);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vFl > 0.5 ? 0.8 : 0.58, 0.32, uWet * 0.7);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { // la luce passa attraverso i fili guardando verso il sole
            vec3 Vw = normalize(vWP - cameraPosition); float tr = pow(max(dot(Vw, uGSun), 0.0), 3.0) * 0.9 + 0.16;
            reflectedLight.directDiffuse += directLight.color * vTip * vec3(0.85, 1.2, 0.45) * tr * vT * vT * (1.0 - vFl) * RECIPROCAL_PI * 1.5;
            // petali: la luce entra e li accende del loro colore (subsurface scattering)
            reflectedLight.directDiffuse += directLight.color * vFl * (pow(vTip, vec3(1.25)) * 1.25 + vRoot * 0.25) * (0.30 + 2.6 * tr) * (1.0 - 0.55 * smoothstep(0.4, 1.0, max(dot(normalize(vNormal), directLight.direction), 0.0))) * RECIPROCAL_PI;
            float cs = cloudSh(vWP.xz) * mountSh(vWP); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }
          #endif
          { float ao = vFl > 0.5 ? 1.0 : 0.10 + 0.90 * smoothstep(0.0, 0.75, vT); reflectedLight.directSpecular *= ao * vT; reflectedLight.indirectSpecular *= ao * vT; reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(ao, 1.0, 0.35); }`);
    };
    m.customProgramCacheKey = () => 'prato' + (flower ? 'F' : '');
    return m;
  }
  function bladeGeo(seg) {
    const pos = [], idx = [];
    for (let i = 0; i < seg; i++) { const t = i / seg; pos.push(-1, t, 0, 1, t, 0); }
    pos.push(0, 1, 0);
    for (let i = 0; i < seg - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    { const a = (seg - 1) * 2; idx.push(a, a + 1, a + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setIndex(idx); g._maxInstanceCount = 1e9; g.instanceCount = 0; return g;
  }
  // lo = da lontano: gambo dritto, petali di due triangoli, niente bottone
  function flowerGeo(lo) {
    const pos = [], pet = [], idx = []; const S = lo ? 1 : 3;
    for (let i = 0; i <= S; i++) { pos.push(-1, i / S, 0, 1, i / S, 0); pet.push(-1, -1); }
    for (let i = 0; i < S; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    if (lo) for (let k = 0; k < 6; k++) { const b = pos.length / 3; for (const [x, y] of [[0, 0.1], [-0.8, 0.66], [0.8, 0.66], [0, 1.02]]) { pos.push(x, y, 0); pet.push(k); } idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    else for (let k = 0; k < 6; k++) { const b = pos.length / 3; for (const [x, y] of [[0, 0.1], [-0.8, 0.62], [0.8, 0.62], [-0.45, 0.95], [0.45, 0.95]]) { pos.push(x, y, 0); pet.push(k); } idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4); }
    if (!lo) { const b = pos.length / 3; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; pos.push(Math.cos(a), 1, Math.sin(a)); pet.push(6); } for (let i = 1; i < 5; i++) idx.push(b, b + i, b + i + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('aPet', new THREE.Float32BufferAttribute(pet, 1));
    g.setIndex(idx); g._maxInstanceCount = 1e9; g.instanceCount = 0; return g;
  }

  // da molto lontano: gambo di un triangolo e corolla a stella di due (6 punte, come i 6 petali)
  function starGeo() {
    const pos = [-1, 0, 0, 1, 0, 0, 0, 1, 0], pet = [-1, -1, -1], idx = [0, 1, 2]; for (const o of [0, 1]) { const b = pos.length / 3; for (let k = 0; k < 3; k++) { pos.push(0, 1.05, 0); pet.push(o + k * 2); } idx.push(b, b + 1, b + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('aPet', new THREE.Float32BufferAttribute(pet, 1));
    g.setIndex(idx); g._maxInstanceCount = 1e9; g.instanceCount = 0; return g;
  }

  /* ---------------- anelli di dettaglio ---------------- */
  // k = quota di fili che si vede ancora a quella distanza (deve seguire "dens" nello shader: 1.12 * (5 / r)^1.2)
  const RINGS = [{ r: 8, k: 1, seg: 4 }, { r: 16, k: 0.64, seg: 3 }, { r: 32, k: 0.28, seg: 2 }, { r: 52, k: 0.122, seg: 1 }, { r: 1e9, k: 0.068, seg: 1 }];
  // con il LOD: più anelli, quindi meno fili che poi non si vedono, e fili più semplici prima
  const RINGS2 = [{ r: 2.5, k: 1, seg: 4 }, { r: 5.5, k: 1, seg: 3 }, { r: 8, k: 0.94, seg: 3 }, { r: 11, k: 0.64, seg: 2 }, { r: 15, k: 0.437, seg: 2 }, { r: 21, k: 0.302, seg: 2 }, { r: 32, k: 0.202, seg: 1 }, { r: 46, k: 0.122, seg: 1 }, { r: 1e9, k: 0.079, seg: 1 }];
  let rings = null, flow = null, flowF = null, flowS = null;
  // elenco delle mattonelle di tutti gli anelli in una texture sola: un invio per fotogramma invece di dodici
  const RT = { n: 0, data: new Float32Array(MAXT * 12 * 4), tex: null }; RT.tex = new THREE.DataTexture(RT.data, 32, MAXT * 12 / 32, THREE.RGBAFormat, THREE.FloatType); RT.tex.needsUpdate = true; const _pv = new Float32Array(17);
  function mkRing(geo, flower) {
    const q = RT.n++, data = RT.data.subarray(q * MAXT * 4, (q + 1) * MAXT * 4), tex = RT.tex;
    const mat = bladeMat(flower); mat.userData = { tTile: { value: tex }, uN: { value: 1 }, uTo: { value: q * MAXT } };
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = -1; mesh.visible = false; mesh.matrixAutoUpdate = false;
    G.scene.add(mesh); return { mesh, mat, data, tex, n: 0 };
  }
  PR.init = function () { if (rings) return; rings = RINGS2.map((q) => mkRing(bladeGeo(q.seg), false)); flow = mkRing(flowerGeo(), true); flowF = mkRing(flowerGeo(true), true); flowS = mkRing(starGeo(), true); PR.ready = true; };
  const OLD = () => [rings[0], rings[1], rings[3], rings[6], rings[7]]; // senza LOD: i cinque anelli di prima (4, 3, 2, 1, 1 tratti)
  PR.meshes = () => (rings ? rings.concat(flow, flowF, flowS).map((r) => r.mesh) : []);

  /* ---------------- mappa del prato (4×4 blocchi attorno al giocatore) ---------------- */
  let map = null, mN = 0, side = 0, slots = new Map(), tmax = new Map(), ver = 0;
  // posto (fisso) di ogni ciuffo raccoglibile
  PR.GS = GS; PR.cells = Math.floor(G.CHUNK / GS);
  PR.cellPos = (cx, cz, gx, gz) => [cx * G.CHUNK + (gx + G.hash2(cx * 1000 + gx, cz * 1000 + gz, 21)) * GS, cz * G.CHUNK + (gz + G.hash2(cx * 1000 + gx, cz * 1000 + gz, 22)) * GS];
  const _bw = [0, 0, 0, 0];
  function field(ch) {
    // densità e altezza dell'erba sui vertici del terreno del blocco
    if (ch.gf) return ch.gf;
    const N = ch.N, V = N + 1, step = G.CHUNK / N, S = N + 3, H = ch.H, D = new Float32Array(V * V), Z = new Float32Array(V * V), x0 = ch.cx * G.CHUNK, z0 = ch.cz * G.CHUNK, B = G.BIOME;
    ch.gf = { D, Z }; if (ch.maxH < 1.8) return ch.gf;
    const poi = G.POI ? G.POI.near(x0 + 32, z0 + 32, 108).filter((p) => p.type !== 'relitto') : [];
    const M = (N >> 1) + 1, cD = new Float32Array(M * M), cZ = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = x0 + i * 2 * step, z = z0 + j * 2 * step, h = H[(Math.min(N, j * 2) + 1) * S + Math.min(N, i * 2) + 1], o = j * M + i;
      if (h < 1.6 || h > 32) continue;
      const b = G.biomeAt(x, z); 
      let d = G.smooth(-0.95, -0.55, G.nB(x * 0.03, z * 0.03)) * (0.82 + 0.18 * G.smooth(-0.5, 0.1, G.nC(x * 0.11, z * 0.11)));
      let q = 0.72 + 0.42 * G.nB(x * 0.017 + 60, z * 0.017) + 0.22 * G.nC(x * 0.06, z * 0.06);
      if (b === B.DESERTO) { d = 0.62 * G.smooth(0.05, 0.42, G.nB(x * 0.045 + 8, z * 0.045)) * (1 - G.smooth(20, 26, h)); q *= 0.78; }
      else if (b === B.NEVE) { d = 0.60 * G.smooth(-0.15, 0.30, G.nC(x * 0.06, z * 0.06 + 12)) * (1 - G.smooth(18, 25, h)); q *= 0.70; }
      else if (b === B.VULCANO) { d = 0.55 * G.smooth(-0.05, 0.35, G.nB(x * 0.05, z * 0.05 + 30)) * (1 - G.smooth(16, 24, h)); q *= 0.52; }
      else if (b === B.PIANURA) { G.biomeW(x, z, _bw); q *= 1.12 + 0.34 * G.smooth(0.5, 1, _bw[2]); } else if (b === B.MONTAGNA) { q *= 0.66; d *= 1 - G.smooth(20, 29, h); } else { d *= 1 - G.smooth(18, 26, h); if (b === B.GIUNGLA || b === B.PLUVIALE) q *= 1.22; else q *= 0.92; }
      if (poi.length) { const c = G.POI.clearAt(x, z); if (c === 2) d = 0; else if (c === 1) { q *= 0.82; d *= 0.95; } }
      cD[o] = Math.max(0, d); cZ[o] = Math.max(0.36, Math.min(1.75, q));
    }
    const bio2 = ch.bio2;
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i, h = H[(j + 1) * S + i + 1]; if (h < 1.7) continue;
      const a = i >> 1, b = j >> 1, a2 = Math.min(M - 1, a + (i & 1)), b2 = Math.min(M - 1, b + (j & 1));
      let d = (cD[b * M + a] + cD[b * M + a2] + cD[b2 * M + a] + cD[b2 * M + a2]) * 0.25; if (d <= 0) continue;
      const hl = H[(j + 1) * S + i], hr = H[(j + 1) * S + i + 2], hd = H[j * S + i + 1], hu = H[(j + 2) * S + i + 1], ny = 2 * step / Math.hypot(hl - hr, 2 * step, hd - hu);
      d *= G.smooth(1.9, 2.8, h) * G.smooth(0.62, 0.75, ny) * (1 - 0.42 * bio2[k * 4 + 2]);
      const rv = bio2[k * 4 + 3]; if (rv > 0) d *= 1 - G.smooth(0.62, 0.86, rv);
      D[k] = d; Z[k] = (cZ[b * M + a] + cZ[b * M + a2] + cZ[b2 * M + a] + cZ[b2 * M + a2]) * 0.25 * (0.75 + 0.25 * G.smooth(1.9, 4, h)) * (rv > 0 ? 1.15 : 1);
    }
    return ch.gf;
  }
  // toglie l'erba dove è stata raccolta, sotto i pavimenti costruiti e nelle buche
  function cuts(ch) {
    const f = field(ch), N = ch.N, V = N + 1, step = G.CHUNK / N, D = f.D.slice(), x0 = ch.cx * G.CHUNK, z0 = ch.cz * G.CHUNK;
    const zero = (x, z, rx, rz, round) => { for (let j = Math.max(0, Math.ceil((z - rz - z0) / step)); j <= Math.min(N, Math.floor((z + rz - z0) / step)); j++) for (let i = Math.max(0, Math.ceil((x - rx - x0) / step)); i <= Math.min(N, Math.floor((x + rx - x0) / step)); i++) { if (round && Math.hypot(x0 + i * step - x, z0 + j * step - z) > rx) continue; D[j * V + i] = 0; } };
    const R = G.state && G.state.removed, pre = `${ch.cx},${ch.cz},g,`;
    if (R && R.size) { if (!ch.gcut) { ch.gcut = []; for (const id of R) if (id.startsWith(pre)) ch.gcut.push(id); } for (const id of ch.gcut) { const p = id.split(','), gx = +p[3], gz = +p[4]; if (gx < PR.cells && gz < PR.cells) { const [x, z] = PR.cellPos(ch.cx, ch.cz, gx, gz); zero(x, z, Math.max(0.75, step * 0.72), Math.max(0.75, step * 0.72), true); } } }
    if (G.Build) for (const p of G.Build.pieces) { if (!/^(pavimento|letto|banco|baule|forziere|falo|fornace)/.test(p.t) || p.x < x0 - 2 || p.x > x0 + 66 || p.z < z0 - 2 || p.z > z0 + 66) continue; if (Math.abs(p.y - G.World.groundAt(p.x, p.z)) > 1.6) continue; const r = p.t.startsWith('pav') ? 1.9 : 0.9; zero(p.x, p.z, r, r); }
    if (G.Campi) for (const p of G.Campi.all()) if (p.x > x0 - 2 && p.x < x0 + 66 && p.z > z0 - 2 && p.z < z0 + 66) zero(p.x, p.z, 0.62, 0.62);
    if (G.Dig) for (const s of G.Dig.list) { const r = Math.abs(s[3]); if (s[0] < x0 - r || s[0] > x0 + 64 + r || s[2] < z0 - r || s[2] > z0 + 64 + r) continue; const h = G.heightAt(s[0], s[2]); if (Math.abs(h - s[1]) < r + 0.3) zero(s[0], s[2], r + 0.5, r + 0.5, true); }
    return D;
  }
  PR.mow = function (ch, id) { if (ch.gcut) ch.gcut.push(id); const k = ch.cx + ',' + ch.cz; slots.delete(k); };
  PR.refresh = function () { slots.clear(); };
  PR.clear = function () { slots.clear(); tmax.clear(); if (map) { for (let i = 1; i < map.image.data.length; i += 4) map.image.data[i] = 0; map.needsUpdate = true; } };
  function write(ch) {
    const N = ch.N, V = N + 1, S = N + 3, D = cuts(ch), Z = ch.gf.Z, H = ch.H, A = map.image.data, ox = ((ch.cx % 4) + 4) % 4 * N, oz = ((ch.cz % 4) + 4) % 4 * N, b1 = ch.bio, b2 = ch.bio2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * V + i, o = ((oz + j) * side + ox + i) * 4;
      A[o] = H[(j + 1) * S + i + 1]; A[o + 1] = D[k]; A[o + 2] = Z[k];
const q4 = (v, m) => Math.round(G.clamp(v, 0, 1) * m);
      A[o + 3] = q4(b1[k * 4 + 1], 15) + q4(b1[k * 4 + 2], 15) * 16 + q4(b2[k * 4 + 2], 15) * 256 + q4(b1[k * 4 + 3], 15) * 4096 + q4(b2[k * 4], 15) * 65536 + q4(b2[k * 4 + 1] * 2.2, 3) * 1048576 + q4(b1[k * 4], 3) * 4194304;
    }
    // il più alto valore di densità di ogni mattonella (quelle vuote non si disegnano)
    const per = N / (G.CHUNK / TILE);
    for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { let m = 0, y = 0; for (let j = Math.floor(b * per); j < Math.min(V, Math.ceil((b + 1) * per) + 1); j++) for (let i = Math.floor(a * per); i < Math.min(V, Math.ceil((a + 1) * per) + 1); i++) { const v = D[j * V + i]; if (v > m) m = v; } y = H[(Math.min(N, Math.round((b + 0.5) * per)) + 1) * S + Math.min(N, Math.round((a + 0.5) * per)) + 1]; tmax.set((ch.cx * 8 + a) + ',' + (ch.cz * 8 + b), [m, y]); }
    map.needsUpdate = true; ver++;
  }

  /* ---------------- ogni fotogramma ---------------- */
  const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere(new THREE.Vector3(), 6.6);
  let bn = -1, dn = -1, bt = 0;
  PR.update = function (cam, P, dt) {
    const S = G.settings, dens = S.grass * (G.dyn && G.dyn.grassK || 1);
    if (!PR.ready) return;
    const on = dens > 0;
    for (const r of rings) r.mesh.visible = false; flow.mesh.visible = flowF.mesh.visible = flowS.mesh.visible = false;
    U.uGM.value.w = on ? Math.min(1, dens * 1.5) : 0;
    if (!on) return;
    const N = G.World.res();
    if (N !== mN) { mN = N; side = N * 4; if (map) map.dispose(); map = new THREE.DataTexture(new Float32Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.FloatType); map.needsUpdate = true; U.tGM.value = map; slots.clear(); tmax.clear(); }
    U.uGM.value.set(G.CHUNK / N, side, 1, U.uGM.value.w);
    // pezzi costruiti o buche nuove: si ricontrolla l'erba sotto
    if ((bt -= dt) <= 0) { bt = 0.7; const a = G.Build ? G.Build.pieces.length : 0, b = G.Dig ? G.Dig.list.length : 0; if (a !== bn || b !== dn) { bn = a; dn = b; slots.clear(); } }
    const c0 = Math.floor(cam.position.x / G.CHUNK - 1.5), c1 = Math.floor(cam.position.z / G.CHUNK - 1.5);
    let done = 0; const need = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const cx = c0 + i, cz = c1 + j, k = cx + ',' + cz, ch = G.World.chunks.get(k); if (!ch || ch.N !== N) continue; const sl = (((cx % 4) + 4) % 4) + ':' + (((cz % 4) + 4) % 4); if (slots.get(k) === ch) continue; need.push([Math.hypot((cx + 0.5) * 64 - cam.position.x, (cz + 0.5) * 64 - cam.position.z), k, ch, sl]); }
    need.sort((a, b) => a[0] - b[0]);
    const lim = slots.size < 4 ? 16 : 1;
    for (const [, k, ch, sl] of need) { for (const [o] of slots) { const [a, b] = o.split(',').map(Number); if (o !== k && (((a % 4) + 4) % 4) + ':' + (((b % 4) + 4) % 4) === sl) { slots.delete(o); for (let q = 0; q < 64; q++) tmax.delete((a * 8 + (q & 7)) + ',' + (b * 8 + (q >> 3))); } } write(ch); slots.set(k, ch); if (++done >= lim) break; }
    const dist = Math.min(88, (G.shared.uGrassDist.value || 60) * (0.55 + 0.45 * Math.min(1, dens)));
    U.uGDist.value = dist; U.uGCam.value.copy(cam.position);
    { const wd = G.Boats ? G.Boats.wind.dir : 0; U.uWindDir.value.set(Math.sin(wd), Math.cos(wd)); }
    if (G.sky) U.uGSun.value.copy(G.sky.lightDir || G.sky.sun);
    // chi calpesta l'erba: il giocatore e gli animali vicini
    { const p = U.uPush.value; for (const v of p) v.w = 0; if (P && !P.boat && !P.fly && G.started) p[0].set(P.pos.x, P.pos.y, P.pos.z, P.crouch ? 1.25 : 0.95); let k = 1; if (G.Entities && G.Entities.list) for (const a of G.Entities.list) { if (k > 3) break; const st = a.st; if (!st || st.x === undefined || Math.abs(st.x - cam.position.x) > 16 || Math.abs(st.z - cam.position.z) > 16) continue; p[k++].set(st.x, G.World.groundAt(st.x, st.z), st.z, 0.8); } }
    cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
    const NB = Math.max(200, Math.round(TILE * TILE * 185 * Math.min(1.5, dens))), T = Math.ceil(dist / TILE), tx = Math.floor(cam.position.x / TILE), tz = Math.floor(cam.position.z / TILE);
    for (const r of rings) r.n = 0; flow.n = flowF.n = flowS.n = 0; const lod = G.LOD.on(), RG = lod ? RINGS2 : RINGS, rs = lod ? rings : OLD();
    for (let j = -T; j <= T; j++) for (let i = -T; i <= T; i++) {
      const m = tmax.get((tx + i) + ',' + (tz + j)); if (!m || m[0] <= 0.01) continue;
      const cx = (tx + i + 0.5) * TILE, cz = (tz + j + 0.5) * TILE, d = Math.hypot(cx - cam.position.x, m[1] - cam.position.y, cz - cam.position.z) - TILE * 0.71;
      if (d > dist) continue;
      _sp.center.set(cx, m[1], cz); if (!_fr.intersectsSphere(_sp)) continue;
      let q = 0; while (d > RG[q].r) q++;
      const r = rs[q]; if (r.n < MAXT) { r.data[r.n * 4] = tx + i; r.data[r.n * 4 + 1] = tz + j; r.data[r.n * 4 + 3] = RG[q].k; r.n++; }
      const f = d < (lod ? 8 : 11) ? flow : lod && d > 13 ? flowS : flowF; if (d < dist * 0.58 && f.n < MAXT) { f.data[f.n * 4] = tx + i; f.data[f.n * 4 + 1] = tz + j; f.data[f.n * 4 + 3] = 0.02; f.n++; }
    }
    PR.count = 0; { const e = _pm.elements; let c = _pv[16] !== ver % 1e6; for (let i = 0; i < 16; i++) { const v = Math.fround(e[i]); if (v !== _pv[i]) { _pv[i] = v; c = true; } } if (c || lod !== RT.lod || dens !== RT.dens) { _pv[16] = ver % 1e6; RT.lod = lod; RT.dens = dens; RT.tex.needsUpdate = true; } }
    const put = (r, n) => { r.mesh.visible = r.n > 0; if (!r.n) return; r.mat.userData.uN.value = n; r.mesh.geometry.instanceCount = r.n * n; PR.count += r.n * n; };
    rs.forEach((r, q) => put(r, Math.round(NB * RG[q].k))); { const nf = Math.max(20, Math.round(TILE * TILE * 6 * Math.min(1.3, dens))); put(flow, nf); put(flowF, nf); put(flowS, nf); }
  };
})();
