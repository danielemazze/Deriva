'use strict';
/* ==========================================================
   Generazione del mondo: altezza, biomi, scogliere coralline
   Funzioni pure (usabili anche fuori dal browser)
   ========================================================== */
(function () {
  const G = globalThis.G;

  G.initWorldGen = function (seed) {
    G.seed = seed;
    G.nA = G.makeNoise(seed);
    G.nB = G.makeNoise(seed + 101);
    G.nC = G.makeNoise(seed + 202);
    G.nD = G.makeNoise(seed + 303);
    G.hCache = new Map();
    VOLC.clear(); LAKES.clear(); CASTLES.clear(); RIV.clear(); G.rivOff = new Set(); G.rivNone = false; NODES.clear(); BIGL.clear(); G.natNone = false; G.natOff = new Set();
  };

  function fbm(n, x, z, oct) {
    let s = 0, a = 1, f = 1, t = 0;
    for (let i = 0; i < oct; i++) { s += n(x * f, z * f) * a; t += a; a *= 0.5; f *= 2.03; }
    return s / t;
  }
  G.fbm = fbm;

  // profilo verticale in funzione della "massa" continentale m
  const PROFILE = [
    [-1.3, -38], [-0.75, -26], [-0.4, -12], [-0.22, -5.5], [-0.1, -2.6],
    [-0.02, -0.6], [0.03, 0.6], [0.12, 1.6], [0.3, 4.2], [0.55, 7], [0.85, 11.5], [1.3, 19],
  ];

  // massa continentale grezza
  G.landMass = function (x, z) {
    const wx = x + G.nB(x * 0.0021 + 17.3, z * 0.0021) * 90;
    const wz = z + G.nB(x * 0.0021, z * 0.0021 + 41.7) * 90;
    let c = fbm(G.nA, wx * 0.0021, wz * 0.0021, 4);
    // arcipelago infinito: macchie di isole a varie scale
    let m = (c - 0.24) * 2.5 + fbm(G.nC, x * 0.009, z * 0.009, 2) * 0.35;
    // isola di partenza garantita
    const r = Math.sqrt(x * x + z * z);
    const spawn = 0.85 - r / 140 + G.nC(x * 0.02, z * 0.02) * 0.12;
    m = m > spawn ? m : spawn + Math.log(1 + Math.exp((m - spawn) * 6)) / 6;
    return m;
  };

  /* ---------- clima e biomi ----------
     t = temperatura, w = umidità, mt = catene montuose (0..1).
     Vicino al punto di partenza il clima è temperato e senza montagne. */
  G.BIOME = { PIANURA: 0, FORESTA: 1, PLUVIALE: 2, GIUNGLA: 3, DESERTO: 4, MONTAGNA: 5, NEVE: 6, VULCANO: 7 };
  G.BIOME_N = ['Pianura', 'Foresta', 'Foresta pluviale', 'Giungla', 'Deserto', 'Montagne', 'Neve', 'Vulcano'];
  const hashI = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };
  G.hashInt = (a, b) => hashI(a, b, G.seed | 0);

  /* ---------- vulcani: isole coniche con cratere e lava (rari, lontano dalla partenza) ---------- */
  const VC = 1100, VOLC = new Map();
  function volcSite(cx, cz) {
    const k = cx + ',' + cz; if (VOLC.has(k)) return VOLC.get(k);
    const r = G.mulberry32(hashI(cx, cz, (G.seed | 0) + 77));
    let v = null;
    if (r() < 0.3) {
      const x = cx * VC + 300 + r() * (VC - 600), z = cz * VC + 300 + r() * (VC - 600);
      if (Math.hypot(x, z) > 1000) v = { x, z, R: 230 + r() * 80, H: 58 + r() * 26, Rc: 24 + r() * 8, depth: 13 + r() * 5 };
    }
    VOLC.set(k, v); return v;
  }
  G.volcanoNear = function (x, z) {
    const v = volcSite(Math.floor(x / VC), Math.floor(z / VC)); if (!v) return null;
    const d = Math.hypot(x - v.x, z - v.z); return d < v.R ? { v, d } : null;
  };
  G.volcanoes = function (x, z, rad) { const out = []; for (let cz = Math.floor((z - rad) / VC); cz <= Math.floor((z + rad) / VC); cz++) for (let cx = Math.floor((x - rad) / VC); cx <= Math.floor((x + rad) / VC); cx++) { const v = volcSite(cx, cz); if (v) out.push(v); } return out; };
  function coneH(v, d) { const t = 1 - d / v.R; return v.H * Math.pow(Math.max(0, t), 1.55); }
  // superficie della lava nel cratere (o null)
  G.lavaAt = function (x, z) { const n = G.volcanoNear(x, z); if (!n || n.d > n.v.Rc) return null; return n.v.lava; };
  G.volcanoHeat = function (x, z) { const n = G.volcanoNear(x, z); if (!n) return 0; return (1 - n.d / n.v.R) * 12 + (n.d < n.v.Rc * 1.3 ? 22 : 0); };

  /* ---------- freddo: neve e mare ghiacciato ---------- */
  G.coldAt = function (x, z) { const c = G.climate(x, z); return G.smooth(-0.24, -0.38, c.t); };
  // banchisa: dove fa molto freddo il mare gela, con qualche canale d'acqua libera
  G.ICE_Y = 0.42;
  // valore continuo (> 0 = ghiaccio): serve anche a disegnare lastre dai bordi morbidi
  G.iceVal = function (x, z) {
    // meno ghiaccio: solo dove fa freddissimo, a lastre sparse con tanta acqua libera
    const cold = G.coldAt(x, z); if (cold < 0.85) return -0.3;
    const n = G.nA(x * 0.021 + 5, z * 0.021 - 3) * 0.5 + G.nC(x * 0.07, z * 0.07) * 0.18;
    return n + (cold - 0.97) * 1.2 - 0.2;
  };
  G.iceAt = (x, z) => G.iceVal(x, z) > 0;

  /* ---------- laghetti di montagna (con cascata dove trabocca) ---------- */
  const LC = 640, LAKES = new Map();
  function lakeSite(cx, cz) {
    const k = cx + ',' + cz; if (LAKES.has(k)) return LAKES.get(k);
    LAKES.set(k, null);
    const r = G.mulberry32(hashI(cx, cz, (G.seed | 0) + 913));
    let best = null;
    if (r() < 0.62) for (let i = 0; i < 26; i++) {
      const x = cx * LC + 80 + r() * (LC - 160), z = cz * LC + 80 + r() * (LC - 160);
      if (Math.hypot(x, z) < 400) continue;
      const cl = G.climate(x, z); if (cl.mt < 0.45) continue;
      if (G.volcanoNear(x, z) || G.volcanoNear(x + 60, z) || G.volcanoNear(x - 60, z)) continue;
      const h = baseHeight(x, z); if (h < 12 || h > 52) continue;
      // conca: si sceglie il punto più basso di un altopiano
      let flat = 0; for (let k2 = 0; k2 < 8; k2++) { const a = k2 * 0.785; flat += Math.abs(baseHeight(x + Math.cos(a) * 14, z + Math.sin(a) * 14) - h); }
      const score = -flat / 8 + r() * 0.5;
      if (!best || score > best.score) best = { x, z, h, score };
    }
    let L = null;
    if (best && best.score > -4.5) {
      const R = 13 + r() * 11;
      // il bordo più basso decide il livello dell'acqua e da dove esce la cascata
      let low = Infinity, la = 0;
      for (let k2 = 0; k2 < 24; k2++) { const a = (k2 / 24) * 6.2832; const hh = baseHeight(best.x + Math.cos(a) * R * 1.12, best.z + Math.sin(a) * R * 1.12); if (hh < low) { low = hh; la = a; } }
      const level = Math.min(best.h + 1.2, low) - 0.25;
      if (level > 9) L = { id: 'l:' + k, x: best.x, z: best.z, R, level, depth: 2.6 + r() * 2, out: la };
    }
    LAKES.set(k, L); return L;
  }
  G.lakeNear = function (x, z) {
    const L = lakeSite(Math.floor(x / LC), Math.floor(z / LC)); if (!L) return null;
    const d = Math.hypot(x - L.x, z - L.z); return d < L.R * 1.6 ? { L, d } : null;
  };
  G.lakes = function (x, z, rad) { const out = []; for (let cz = Math.floor((z - rad) / LC); cz <= Math.floor((z + rad) / LC); cz++) for (let cx = Math.floor((x - rad) / LC); cx <= Math.floor((x + rad) / LC); cx++) { const L = lakeSite(cx, cz); if (L) out.push(L); } return out; };
  /* ---------- castelli: solo in cima alle montagne alte, su un altopiano spianato ---------- */
  const CC = 1536, CASTLES = new Map();
  function castleSite(cx, cz) {
    const k = cx + ',' + cz; if (CASTLES.has(k)) return CASTLES.get(k);
    CASTLES.set(k, null);
    const r = G.mulberry32(hashI(cx, cz, (G.seed | 0) + 4127));
    let best = null;
    if (r() < 0.85) for (let i = 0; i < 70; i++) {
      const x = cx * CC + 220 + r() * (CC - 440), z = cz * CC + 220 + r() * (CC - 440);
      if (Math.hypot(x, z) < 900) continue;
      const cl = G.climate(x, z); if (cl.mt < 0.4) continue;
      const h = baseHeight(x, z); if (h < 20) continue;
      if (G.volcanoNear(x, z) || G.volcanoNear(x + 120, z) || G.volcanoNear(x - 120, z)) continue;
      let sum = 0, n = 0, mn = 1e9; for (let a2 = -2; a2 <= 2; a2++) for (let c2 = -2; c2 <= 2; c2++) { const g = baseHeight(x + a2 * 25, z + c2 * 25); sum += g; n++; mn = Math.min(mn, g); }
      if (mn < -4 || sum / n < 9) continue;
      const score = h - (h - sum / n) * 0.6 + r() * 2;
      if (!best || score > best.score) best = { x, z, h, mean: sum / n, score };
    }
    let C = null;
    if (best) {
      const lk = lakeSite(Math.floor(best.x / LC), Math.floor(best.z / LC));
      if (!lk || Math.hypot(lk.x - best.x, lk.z - best.z) > 260) C = { id: 'c:' + k, x: best.x, z: best.z, level: Math.round((best.mean * 0.55 + best.h * 0.45) * 10) / 10, R: 84, R2: 150, rotR: r() };
    }
    CASTLES.set(k, C); return C;
  }
  G.castleNear = function (x, z) {
    const C = castleSite(Math.floor(x / CC), Math.floor(z / CC)); if (!C) return null;
    const d = Math.hypot(x - C.x, z - C.z); return d < C.R2 ? { C, d } : null;
  };
  G.castleSites = function (x0, z0, size) { const out = []; for (let cz = Math.floor(z0 / CC); cz <= Math.floor((z0 + size) / CC); cz++) for (let cx = Math.floor(x0 / CC); cx <= Math.floor((x0 + size) / CC); cx++) { const C = castleSite(cx, cz); if (C && C.x >= x0 && C.x < x0 + size && C.z >= z0 && C.z < z0 + size) out.push(C); } return out; };
  // livello dell'acqua dolce nel punto (null se fuori dai laghi)
  G.lakeLevelAt = function (x, z) { if (!G._noRiv) { const b = G.bigLakeAt(x, z); if (b && b.t < 1.05) return b.L.level; } const n = G.lakeNear(x, z); if (!n || n.d > n.L.R * 1.12) return G._noRiv ? null : G.riverLevelAt(x, z); return n.L.level; };
  const _cl = { t: 0, w: 0, mt: 0 };
  G.climate = function (x, z, out) {
    out = out || _cl;
    const r = Math.sqrt(x * x + z * z), home = 1 - G.smooth(110, 220, r);
    out.t = (G.nB(x * 0.0012 + 300, z * 0.0012 - 200) * 0.85 + G.nA(x * 0.0048 - 40, z * 0.0048 + 70) * 0.15) * (1 - home * 0.85);
    out.w = G.nD(x * 0.00135 - 500, z * 0.00135 + 800) * 0.85 + G.nC(x * 0.0052 + 33, z * 0.0052 - 12) * 0.15; // biomi grandi
    out.mt = G.smooth(0.3, 0.56, G.nC(x * 0.0011 + 900, z * 0.0011 - 400)) * (1 - home);
    return out;
  };
  // pesi continui (per i colori del terreno): deserto, rigoglioso, prateria secca, montagna
  G.biomeW = function (x, z, out) {
    const c = G.climate(x, z);
    const hot = G.smooth(0.02, 0.22, c.t);
    out[0] = hot * G.smooth(-0.02, -0.22, c.w);
    out[1] = hot * G.smooth(0.0, 0.3, c.w);
    out[2] = (1 - hot) * G.smooth(0.15, -0.12, c.w);
    out[3] = G.smooth(0.35, 0.65, c.mt);
    return out;
  };
  // pesi extra: neve, cenere vulcanica
  G.biomeW2 = function (x, z, out) {
    const c = G.climate(x, z);
    out[0] = G.smooth(-0.24, -0.36, c.t);
    const vn = G.volcanoNear(x, z); out[1] = vn ? G.smooth(0.08, 0.97, 1 - vn.d / vn.v.R) : 0;
    return out;
  };
  G.heightAt = function (x, z) {
    let h = baseHeight(x, z); if (!G._noRiv && !G.natNone) h = mountains(x, z, h);
    // altopiano del castello: la cima viene spianata, i fianchi raccordati dolcemente
    const cn = G.castleNear(x, z);
    if (cn) { const k = 1 - G.smooth(cn.C.R, cn.C.R2, cn.d); h = G.lerp(h, cn.C.level, k * k * (3 - 2 * k)); }
    // laghetti: conca sotto il livello dell'acqua
    const ln = G.lakeNear(x, z);
    if (ln) {
      const L = ln.L, t = ln.d / L.R;
      const bowl = L.level - L.depth * (1 - t * t) * (t < 1 ? 1 : 0) + (t < 1 ? 0 : (t - 1) * 0.6);
      const k = 1 - G.smooth(1.0, 1.6, t);
      if (bowl < h) h = G.lerp(h, bowl, k);
      // canale d'uscita verso la cascata
      const oa = Math.atan2(z - L.z, x - L.x), da = Math.abs(G.angleDiff ? G.angleDiff(oa, L.out) : 0);
      if (t > 0.85 && t < 1.6 && da < 0.12) h = Math.min(h, L.level - 0.5 + (t - 0.85) * 2);
    }
    if (G._noRiv) return h;
    const b = G.bigLakeAt(x, z); if (b) return carveLake(b, x, z, h);
    return carveRiver(x, z, h);
  };

  /* ---------- montagne vere e laghi grandi ----------
     Si aggiungono sopra il terreno di prima. Una mappa a maglie di 16 m dice dove si può: vicino a villaggi, castelli,
     fiumi, laghi e costruzioni dei mondi già iniziati il terreno resta com'era. */
  const NM = 16, NODES = new Map(), NRAD = { village: 95, castello: 175, faro: 36, covo: 44, rovina: 40, miniera: 60, grotta: 72, accampamento: 40 };
  function node(i, j) {
    const k = i * 1048576 + j; let v = NODES.get(k); if (v !== undefined) return v; NODES.set(k, 0);
    const x = i * NM, z = j * NM; v = G.smooth(140, 260, Math.hypot(x, z)); if (G.natOff.size && G.natOff.has(i + ':' + j)) v = 0;
    if (v > 0) { const c = G.climate(x, z); if (c.mt < 0.03) v = 0; }
    if (v > 0 && G.POI) for (const p of G.POI.near(x, z, 240)) { const r = NRAD[p.type]; if (r) v *= G.smooth(r, r + 55, Math.hypot(p.x - x, p.z - z)); }
    if (v > 0) { const cn = G.castleNear(x, z); if (cn) v *= G.smooth(cn.C.R2 * 0.9, cn.C.R2 + 40, cn.d); }
    if (v > 0) for (const L of G.lakes(x, z, 90)) v *= G.smooth(L.R * 1.7 + 4, L.R * 1.7 + 50, Math.hypot(L.x - x, L.z - z));
    if (v > 0) for (const L of G.bigLakes(x, z, 170)) v *= G.smooth(L.R * 1.5, L.R * 1.5 + 60, Math.hypot(L.x - x, L.z - z));
    if (v > 0 && !G.rivNone) { let m = 1e9; for (const R of G.riversNear(x, z, 66)) for (let q = 0; q < R.p.length; q += 2) { const p = R.p[q], d = Math.hypot(p.x - x, p.z - z) - p.w; if (d < m) m = d; } v *= G.smooth(20, 62, m); }
    NODES.set(k, v); return v;
  }
  function natMask(x, z) { const u = x / NM, v = z / NM, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1); return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g; }
  const rdg = (n, x, z) => { const v = 1 - Math.abs(n(x, z)); return v * v; };
  // creste e canaloni (noise displacement a cinque scale): ogni scala lavora di più dove quella sopra è già alta, come fa l'erosione
  function mountains(x, z, h) {
    if (h < 3) return h; const mt = G.climate(x, z).mt; if (mt < 0.04) return h; const m = natMask(x, z) * G.smooth(0.04, 0.42, mt) * G.smooth(3, 17, h); if (m < 0.002) return h;
    const wx = x + G.nB(x * 0.008 + 3, z * 0.008) * 26 + G.nC(x * 0.03, z * 0.03) * 5, wz = z + G.nC(x * 0.008 - 9, z * 0.008 + 4) * 26 + G.nB(x * 0.03 + 7, z * 0.03) * 5;
    const a = rdg(G.nA, wx * 0.0072 + 31, wz * 0.0072), b = rdg(G.nD, wx * 0.0185 - 5, wz * 0.0185 + 8), c = rdg(G.nB, wx * 0.049, wz * 0.049 + 60), d = rdg(G.nC, wx * 0.115 + 14, wz * 0.115), e = G.nA(x * 0.31, z * 0.31);
    let r = (a - 0.30) * 36 + (b - 0.36) * 16 * (0.35 + a) + (c - 0.4) * 5.2 * (0.25 + a * b * 1.8) + (d - 0.4) * 1.3 * (0.2 + b) + e * 0.35;
    // bancate di roccia: gradoni sulle pareti
    const y = h + r, st = 5.2 + 2.4 * G.nB(x * 0.004, z * 0.004 + 40), q = y / st + G.nC(x * 0.017, z * 0.017 + 11) * 0.45, fq = q - Math.floor(q), sh = (G.smooth(0.28, 0.80, fq) - fq) * st; r += sh * 0.80 * G.smooth(0.05, 0.4, G.nD(x * 0.012 + 70, z * 0.012) + 0.25);
    // le cime già appuntite crescono poco, le spalle molto: massicci larghi, non guglie
    if (r > 0) r *= 1.18 - 0.80 * G.smooth(20, 46, h); else r *= G.smooth(2, 16, h) * 0.75; return Math.max(h * 0.45 + 1.2, h + r * m);
  }
  const BL = 512, BIGL = new Map();
  const lakeR = (L, a) => L.R * (1 + 0.20 * G.nB(Math.cos(a) * 1.25 + L.sd, Math.sin(a) * 1.25) + 0.09 * G.nC(Math.cos(a) * 3.1, Math.sin(a) * 3.1 + L.sd));
  G.lakeRadius = lakeR;
  function bigLake(cx, cz) {
    const k = cx + ',' + cz; let L = BIGL.get(k); if (L !== undefined) return L; BIGL.set(k, null); L = null;
    const o = G._noRiv, r = G.mulberry32(hashI(cx, cz, (G.seed | 0) + 7727)), x0 = cx * BL, z0 = cz * BL; if (r() > 0.80 && Math.hypot(x0 + BL / 2, z0 + BL / 2) > 700) return null;
    const pois = G.POI ? G.POI.near(x0 + BL / 2, z0 + BL / 2, BL * 0.71 + 200) : []; const cand = [];
    G._noRiv = true;
    try { for (let i = 0; i < 170; i++) {
      const x = x0 + 60 + r() * (BL - 120), z = z0 + 60 + r() * (BL - 120), R = (22 + r() * r() * 36) * (1 - i * 0.0018), sd = r() * 90; if (Math.hypot(x, z) < 120 + R) continue;
      const h = G.heightAt(x, z); if (h < 3.0 || h > 34) continue; const b = G.biomeAt(x, z), B = G.BIOME; if (b === B.VULCANO || b === B.NEVE || (b === B.DESERTO && R > 32)) continue;
      let lo = 1e9, hi = -1e9; for (let q = 0; q < 16; q++) { const a = q * 0.3927, g = G.heightAt(x + Math.cos(a) * R * 1.22, z + Math.sin(a) * R * 1.22); if (g < lo) lo = g; if (g > hi) hi = g; } if (lo < 2.3 || hi - lo > 6 + R * 0.28) continue;
      if (pois.some((p) => Math.hypot(p.x - x, p.z - z) < R * 1.45 + (NRAD[p.type] || 24) * 0.72 + 4)) continue; if (G.volcanoNear(x, z) || G.volcanoNear(x + 90, z) || G.volcanoNear(x - 90, z)) continue;
      const cn = G.castleNear(x, z); if (cn || G.lakes(x, z, 130).some((l) => Math.hypot(l.x - x, l.z - z) < R * 2 + 45)) continue;
      // meglio se ha le montagne attorno: si specchiano
      let mt = 0; for (let q = 0; q < 6; q++) mt = Math.max(mt, G.climate(x + Math.cos(q) * 110, z + Math.sin(q) * 110).mt); const sc = R * 0.16 - (hi - lo) * 0.45 + mt * 5 + r(); cand.push({ x, z, R, sd, sc, lo });
    } } finally { G._noRiv = o; }
    // i fiumi hanno la precedenza
    cand.sort((a, b) => b.sc - a.sc); for (let q = 0; q < Math.min(14, cand.length) && !L; q++) { const best = cand[q]; if (!G.riversNear(best.x, best.z, best.R * 1.9 + 18).some((V) => V.p.some((p) => Math.hypot(p.x - best.x, p.z - best.z) < best.R * 1.42 + p.w + 7))) L = { id: 'lg:' + k, x: best.x, z: best.z, R: best.R, sd: best.sd, level: best.lo - 0.45, depth: 2.4 + best.R * 0.075 }; }
    BIGL.set(k, L); return L;
  }
  G.natReset = () => { NODES.clear(); if (G.hCache && G.hCache.clear) G.hCache.clear(); };
  G.bigLakes = function (x, z, rad) { const out = []; if (G.natNone) return out; for (let j = Math.floor((z - rad) / BL); j <= Math.floor((z + rad) / BL); j++) for (let i = Math.floor((x - rad) / BL); i <= Math.floor((x + rad) / BL); i++) { const L = bigLake(i, j); if (L && !G.natOff.has(L.id) && Math.hypot(L.x - x, L.z - z) < rad + L.R) out.push(L); } return out; };
  G.lakeReady = (x, z) => BIGL.has(Math.floor(x / BL) + ',' + Math.floor(z / BL));
  // dentro o vicino a un lago grande: t = 1 sulla riva
  G.bigLakeAt = function (x, z) { if (G.natNone) return null; const L = bigLake(Math.floor(x / BL), Math.floor(z / BL)); if (!L || (G.natOff.size && G.natOff.has(L.id))) return null; const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d > L.R * 2.6) return null; const R = lakeR(L, Math.atan2(dz, dx)), t = d / R; return t < 1.95 ? { L, t, e: d - R } : null; };
  function carveLake(b, x, z, h) {
    const L = b.L, t = b.t; if (t < 1) { const q = 1 - t * t; return L.level - L.depth * Math.pow(q, 0.75) + G.nA(x * 0.4, z * 0.4) * 0.12 * q; }
    const bank = L.level + 0.42 * G.smooth(0, 3.2, b.e) + 0.05 * G.nB(x * 0.5, z * 0.5) * G.smooth(0, 2, b.e); return bank + (h - bank) * G.smooth(1.06, 1.95, t);
  }
  // distanza dall'acqua dolce più vicina (negativa = dentro): fiumi, laghetti e laghi
  G.wetEdge = function (x, z) { let e = 99; const r = G.riverAt(x, z); if (r) e = r.e; const b = G.bigLakeAt(x, z); if (b && b.e < e) e = b.e; const n = G.lakeNear(x, z); if (n && n.d - n.L.R * 1.08 < e) e = n.d - n.L.R * 1.08; return e; };
  // terreno com'era prima dei fiumi (villaggi, castelli e luoghi si scelgono su questo: restano dov'erano)
  G.dryHeight = function (x, z) { const o = G._noRiv; G._noRiv = true; const h = G.heightAt(x, z); G._noRiv = o; return h; };

  /* ---------- fiumi: nascono in alto (o da un laghetto), scendono a gradini con cascate fino al mare ----------
     Celle di 640 m centrate sull'origine; ogni fiume resta dentro la sua cella, quindi per sapere se un punto
     è bagnato basta guardare una cella sola. Tutto deterministico: uguale per tutti i giocatori. */
  const RC = 640, RH = 320, RB = 16, RDS = 2.5, REDGE = 34, RIV = new Map();
  const rcell = (v) => Math.floor((v + RH) / RC);
  function riverCell(cx, cz) {
    const k = cx * 73856 + cz; let c = RIV.get(k); if (c) return c;
    c = { list: [], b: new Map() }; RIV.set(k, c);
    const o = G._noRiv; G._noRiv = true;
    try { makeRivers(c, cx, cz); } finally { G._noRiv = o; }
    return c;
  }
  G.riversNear = function (x, z, rad) {
    const out = []; if (G.rivNone) return out;
    for (let cz = rcell(z - rad); cz <= rcell(z + rad); cz++) for (let cx = rcell(x - rad); cx <= rcell(x + rad); cx++) for (const r of riverCell(cx, cz).list) {
      if (r.x1 < x - rad || r.x0 > x + rad || r.z1 < z - rad || r.z0 > z + rad || (G.rivOff && G.rivOff.has(r.id))) continue;
      out.push(r);
    }
    return out;
  };
  G.riverReady = (x, z) => RIV.has(rcell(x) * 73856 + rcell(z));
  // zone dove un fiume non può passare
  function riverBlocks(cx, cz, x0, z0) {
    const out = [], mx = x0 + RC / 2, mz = z0 + RC / 2;
    if (Math.hypot(mx, mz) < 500) out.push([4, 6, 30]);
    if (G.POI) for (const p of G.POI.near(mx, mz, RC * 0.75 + 160)) { const r = { village: 76, castello: 158, faro: 30, covo: 34, rovina: 30, miniera: 50, grotta: 64, accampamento: 30 }[p.type]; if (r) out.push([p.x, p.z, r]); }
    for (const v of G.volcanoes(mx, mz, RC)) out.push([v.x, v.z, v.R + 20]);
    return out;
  }
  function makeRivers(c, cx, cz) {
    const x0 = cx * RC - RH, z0 = cz * RC - RH, home = cx === 0 && cz === 0;
    const r = G.mulberry32(hashI(cx, cz, (G.seed | 0) + 5501));
    // c'è abbastanza terra?
    let land = 0; for (let i = 0; i < 36; i++) if (G.landMass(x0 + ((i % 6) + 0.5) * RC / 6, z0 + ((i / 6 | 0) + 0.5) * RC / 6) > 0.22) land++;
    if (land < 2 && !home) return;
    const blocks = riverBlocks(cx, cz, x0, z0), lakes = G.lakes(x0 + RC / 2, z0 + RC / 2, RC).filter((L) => L.x > x0 + 70 && L.x < x0 + RC - 70 && L.z > z0 + 70 && L.z < z0 + RC - 70);
    const blocked = (x, z, skip) => { for (const b of blocks) if ((x - b[0]) * (x - b[0]) + (z - b[1]) * (z - b[1]) < b[2] * b[2]) return true; for (const L of G.lakes(x, z, 60)) if (L !== skip && Math.hypot(x - L.x, z - L.z) < L.R * 1.6 + 8) return true; return false; };
    const src = [];
    if (home) { let best = null; for (let i = 0; i < 160; i++) { const a = r() * 6.2832, d = 38 + r() * 42, x = 4 + Math.cos(a) * d, z = 6 + Math.sin(a) * d, h = G.heightAt(x, z); if (h < 5 || blocked(x, z)) continue; const sc = h - Math.abs(d - 52) * 0.05; if (!best || sc > best.sc) best = { x, z, sc, id: 'rv:h', min: 40 }; } if (best) src.push(best); }
    for (const L of lakes) { const a = L.out; if (blocked(L.x, L.z, L)) continue; src.push({ x: L.x + Math.cos(a) * L.R * 1.02, z: L.z + Math.sin(a) * L.R * 1.02, id: 'rv:' + L.id, lake: L, min: 60, dir: a }); }
    const want = home ? 0 : land > 14 ? 2 : r() < 0.85 ? 1 : 0;
    const add = (R) => { c.list.push(R); indexRiver(c, R); };
    for (const s of src) { const R = traceRiver(c, s, x0, z0, blocked); if (R) add(R); }
    if (!want) return;
    // sorgenti possibili: si provano le migliori e si tiene il fiume più lungo
    const cand = [];
    for (let i = 0; i < 150; i++) {
      const x = x0 + 60 + r() * (RC - 120), z = z0 + 60 + r() * (RC - 120);
      if (G.landMass(x, z) < 0.3) continue;
      const h = G.heightAt(x, z); if (h < 4.8 || h > 46 || blocked(x, z)) continue;
      const b = G.biomeAt(x, z); if (b === G.BIOME.DESERTO || b === G.BIOME.VULCANO) continue;
      cand.push({ x, z, sc: h * 0.4 + G.landMass(x, z) * 12 + r() * 6, id: `rv:${cx}:${cz}:${cand.length}`, min: 55 });
    }
    cand.sort((a, b) => b.sc - a.sc);
    for (let q = 0; q < want; q++) {
      let best = null, n = 0;
      for (const s of cand) { if (n >= 5) break; if (s.used || c.list.some((R) => near(R, s.x, s.z, 80))) continue; s.used = 1; n++; const R = traceRiver(c, s, x0, z0, blocked); if (R && (!best || R.len > best.len)) best = R; }
      if (best) add(best);
    }
  }
  const near = (R, x, z, d) => R.p.some((p) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < d * d);
  function traceRiver(c, s, x0, z0, blocked) {
    // strada più comoda verso il mare (o verso un fiume già tracciato): Dijkstra su una griglia di 10 m
    const GS = 10, N = Math.floor((RC - REDGE * 2) / GS), ox = x0 + REDGE, oz = z0 + REDGE;
    const H = new Float32Array(N * N).fill(NaN), D = new Float32Array(N * N).fill(Infinity), PR = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), LN = new Float32Array(N * N), CL = new Float32Array(N * N), LO = new Float32Array(N * N);
    const hAt = (i) => { let h = H[i]; if (h !== h) { const x = ox + (i % N) * GS, z = oz + ((i / N) | 0) * GS; h = H[i] = blocked(x, z, s.lake) ? 1e6 : G.heightAt(x, z); } return h; };
    const si = Math.round((s.x - ox) / GS), sj = Math.round((s.z - oz) / GS); if (si < 0 || sj < 0 || si >= N || sj >= N) return null;
    const heap = [], push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let m = k * 2 + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[k][0] <= heap[m][0]) break; const t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; } } return top; };
    const st = sj * N + si; D[st] = 0; push(0, st); H[st] = G.heightAt(s.x, s.z);
    let end = -1, join = null, pops = 0, bs = -1e9;
    while (heap.length && pops++ < 3200) {
      const [d, i] = pop(); if (done[i]) continue; done[i] = 1;
      if (d > 900) break;
      const h = hAt(i), x = ox + (i % N) * GS, z = oz + ((i / N) | 0) * GS;
      // foce: tra tutte le rive raggiungibili si preferisce quella che dà il fiume più lungo senza troppe salite
      if (h < -1.2) { const sc = Math.min(LN[i], 330) - CL[i] * 7 - Math.max(0, LO[i] - 25) * 3; if (sc > bs) { bs = sc; end = i; join = null; } continue; }
      if (i !== st) { let wet = 0; for (const R of c.list) { let bi = -1, bd = 121; for (let k = 6; k < R.p.length - 4; k++) { const q = R.p[k], e = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z); if (e < bd && q.L < h + 0.5) { bd = e; bi = k; } } if (bi >= 0) { const sc = Math.min(LN[i], 330) * 0.9 - CL[i] * 7 - Math.max(0, LO[i] - 25) * 3; if (sc > bs) { bs = sc; end = i; join = { R, k: bi }; } wet = 1; break; } } if (wet) continue; }
      const ci = i % N, cj = (i / N) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const ni = ci + a, nj = cj + b; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni; if (done[n]) continue; const hn = hAt(n); if (hn > 1e5) continue;
        if (i === st && s.dir !== undefined && Math.cos(Math.atan2(b, a) - s.dir) < 0.2) continue; // dal lago si esce dalla bocca
        const l = GS * (a && b ? 1.4142 : 1), nd = d + l * (1 + Math.max(0, hn) * 0.02 + Math.max(0, 3 - hn) * 1.3 + 0.5 * G.hash2(ni + (x0 | 0), nj + (z0 | 0), 77)) + Math.max(0, hn - h) * 9;
        if (nd < D[n]) { D[n] = nd; PR[n] = i; LN[n] = LN[i] + l; LO[n] = LO[i] + (hn < 2 ? l : 0); CL[n] = CL[i] + Math.max(0, hn - h); push(nd, n); }
      }
    }
    if (end < 0) return null;
    let raw = []; for (let i = end; i >= 0; i = PR[i]) raw.push([ox + (i % N) * GS, oz + ((i / N) | 0) * GS]);
    raw.reverse(); raw[0] = [s.x, s.z];
    if (join) { const q = join.R.p[join.k]; raw.push([q.x, q.z]); }
    if ((raw.length - 1) * GS < s.min) return null;
    // anse: si ammorbidisce la spezzata e la si fa ondeggiare un po'
    for (let it = 0; it < 2; it++) raw = raw.map((p, i) => (i && i < raw.length - 1 ? [p[0] * 0.5 + (raw[i - 1][0] + raw[i + 1][0]) * 0.25, p[1] * 0.5 + (raw[i - 1][1] + raw[i + 1][1]) * 0.25] : p));
    const wob = (i, n) => 4.2 * Math.min(1, i / 2, (n - 1 - i) / 2);
    raw = raw.map((p, i) => { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wob(i, raw.length) * G.nB(p[0] * 0.03 + 7, p[1] * 0.03) * 1.6; return [p[0] - (b[1] - a[1]) / l * w, p[1] + (b[0] - a[0]) / l * w]; });
    // spline di Catmull-Rom, un punto ogni 2,5 m
    const P = []; let acc = 0, lx = null, lz = null;
    for (let i = 0; i < raw.length - 1; i++) {
      const a = raw[Math.max(0, i - 1)], b = raw[i], d = raw[i + 1], e = raw[Math.min(raw.length - 1, i + 2)];
      for (let q = 0; q < 24; q++) { const t = q / 24, t2 = t * t, t3 = t2 * t, f = (k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t3);
        const x = f(0), z = f(1); if (lx !== null) acc += Math.hypot(x - lx, z - lz); if (lx === null || acc >= RDS) { P.push({ x, z }); acc = 0; } lx = x; lz = z; }
    }
    { const l = raw[raw.length - 1]; P.push({ x: l[0], z: l[1] }); }
    const n = P.length; if (n < 12) return null;
    const g = P.map((p) => G.heightAt(p.x, p.z)), sm = g.map((v, i) => { let q = 0, w = 0; for (let k = -2; k <= 2; k++) if (g[i + k] !== undefined) { q += g[i + k]; w++; } return q / w; });
    // livello dell'acqua: scende piano, e dove il monte cala troppo in fretta salta (cascata)
    const T = []; let mn = Infinity; for (let i = 0; i < n; i++) { mn = Math.min(mn, sm[i]); T.push(Math.max(0, mn - 0.35)); }
    const Lend = join ? join.R.p[join.k].L : 0, falls = [];
    let L = s.lake ? s.lake.level - 0.04 : T[0] - 0.05, last = -9;
    for (let i = 0; i < n; i++) {
      const t = Math.max(T[i], Lend);
      if (i) {
        if (L - t > 0.95 && i - last > 5 && i > 3 && i < n - 2) {
          const j = Math.min(n - 1, i + 14), low = Math.max(T[j], Lend);
          let hF = Math.min(11, Math.max(1.4, L - (t * 0.4 + low * 0.6))); if (L - hF < Lend + 0.12) hF = L - Lend - 0.02;
          if (hF > 0.8) { falls.push({ i, h: hF, top: L, bot: L - hF }); L -= hF; last = i; }
        } else L = Math.max(Math.min(L, t), L - (L - t > 0.02 ? 0.045 : 0.004) * RDS);
      }
      L = Math.max(L, Lend); P[i].L = L; P[i].g = sm[i];
    }
    if (s.lake) P[0].L = s.lake.level;
    // larghezza e profondità: cresce verso il mare; pozza larga e fonda sotto ogni cascata
    const big = Math.min(1, n * RDS / 260);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), p = P[i];
      p.w = (1.25 + (1.3 + 2.3 * big) * Math.pow(u, 0.7)) * (1 + 0.22 * G.nC(p.x * 0.06, p.z * 0.06)) * (join ? 0.8 : 1 + 0.7 * G.smooth(0.86, 1, u));
      p.d = 0.5 + p.w * 0.2; p.f = 0;
    }
    for (const F of falls) for (let k = 0; k < 5; k++) { const p = P[F.i + k]; if (!p) break; const q = [0.75, 1, 1, 0.65, 0.25][k], m = Math.min(1, F.h / 6); p.w += (0.9 + m * 2.2) * q; p.d = Math.max(p.d, p.d + (0.4 + m * 1.3) * q); p.f = Math.max(p.f, q); }
    let s0 = 0; const R = { id: s.id, p: P, falls, lake: s.lake || null, join: join ? join.R.id : null, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; if (i) s0 += Math.hypot(p.x - a.x, p.z - a.z); p.s = s0; R.x0 = Math.min(R.x0, p.x - 30); R.x1 = Math.max(R.x1, p.x + 30); R.z0 = Math.min(R.z0, p.z - 30); R.z1 = Math.max(R.z1, p.z + 30); });
    R.len = s0; return R;
  }
  const bkey = (i, j) => i * 65536 + j;
  function indexRiver(c, R) {
    const F = new Set(R.falls.map((f) => f.i));
    for (let i = 0; i < R.p.length - 1; i++) {
      const a = R.p[i], b = R.p[i + 1], reach = Math.max(a.w, b.w) + 4 + Math.min(20, Math.max(Math.abs(a.g - a.L), Math.abs(b.g - b.L)) * 1.5 + 4);
      const S = { R, a, b, dx: b.x - a.x, dz: b.z - a.z, fall: F.has(i + 1), reach, nf: null };
      { let bd = 26; for (const f of R.falls) { const sf = (R.p[f.i - 1].s + R.p[f.i].s) / 2, d = Math.abs((a.s + b.s) / 2 - sf); if (d < bd) { bd = d; f.s = sf; S.nf = f; } } } S.l2 = S.dx * S.dx + S.dz * S.dz || 1e-6;
      for (let j = Math.floor((Math.min(a.z, b.z) - reach) / RB); j <= Math.floor((Math.max(a.z, b.z) + reach) / RB); j++) for (let q = Math.floor((Math.min(a.x, b.x) - reach) / RB); q <= Math.floor((Math.max(a.x, b.x) + reach) / RB); q++) {
        const k = bkey(q, j); let l = c.b.get(k); if (!l) c.b.set(k, (l = [])); l.push(S);
      }
    }
  }
  const _ri = { e: 0, w: 0, L: 0, d: 0, dist: 0, f: 0, R: null, tx: 0, tz: 0 };
  // punto più vicino del fiume: e = distanza dalla riva (negativa = dentro l'acqua)
  G.riverAt = function (x, z) {
    if (G.rivNone) return null;
    const c = RIV.get(rcell(x) * 73856 + rcell(z)) || riverCell(rcell(x), rcell(z));
    if (!c.b.size) return null;
    const l = c.b.get(bkey(Math.floor(x / RB), Math.floor(z / RB))); if (!l) return null;
    let bs = null, be = 1e9, bt = 0;
    for (const S of l) {
      if (G.rivOff.size && G.rivOff.has(S.R.id)) continue;
      let t = ((x - S.a.x) * S.dx + (z - S.a.z) * S.dz) / S.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - S.a.x - S.dx * t, ez = z - S.a.z - S.dz * t, e = Math.sqrt(ex * ex + ez * ez) - (S.a.w + (S.b.w - S.a.w) * t);
      if (e < be) { be = e; bs = S; bt = t; }
    }
    if (!bs || be > 26) return null;
    const a = bs.a, b = bs.b, o = _ri; o.e = be; o.R = bs.R; o.w = a.w + (b.w - a.w) * bt; o.d = a.d + (b.d - a.d) * bt; o.f = a.f + (b.f - a.f) * bt;
    const k = bs.fall ? G.smooth(0.38, 0.62, bt) : bt; o.L = a.L + (b.L - a.L) * k; o.fall = bs.fall ? 1 : 0; o.nf = bs.nf; o.l = l; o.tx = a.tx; o.tz = a.tz; o.s = a.s + (b.s - a.s) * bt;
    return o;
  };
  function carveRiver(x, z, h) {
    const r = G.riverAt(x, z); if (!r) return h;
    const e = r.e; let L = r.L;
    // fuori dall'acqua il livello è una media dei tratti vicini: vicino a cascate e anse le sponde restano morbide, senza lame
    if (e > 0.15 && r.nf) {
      const l = r.l, q = 1 / (0.35 + e * 0.42); let sw = 0, sl = 0;
      for (const S of l) {
        if (S.R !== r.R) continue; let t = ((x - S.a.x) * S.dx + (z - S.a.z) * S.dz) / S.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - S.a.x - S.dx * t, ez = z - S.a.z - S.dz * t, w = Math.exp((e - Math.sqrt(ex * ex + ez * ez) + S.a.w + (S.b.w - S.a.w) * t) * q); sw += w; sl += w * (S.a.L + (S.b.L - S.a.L) * t);
      }
      L += (sl / sw - L) * G.smooth(0.15, 1.4, e);
    }
    if (e < 0) { // letto: conca con sassi e buche
      const q = 1 + e / r.w, bed = L - r.d * Math.pow(1 - q * q, 0.7) + G.nA(x * 0.45 + 3, z * 0.45) * 0.16 * (1 - q);
      return L < 0.35 ? Math.min(h, bed) : bed;
    }
    const bank = L + 0.32 * G.smooth(0, 1.3, e);
    if (h < bank && L < 0.35) return h;
    const VR = 2.6 + Math.min(20, Math.abs(h - bank) * 1.35), k = G.smooth(0.7, 0.7 + VR, e);
    // le pareti delle gole sono irregolari: speroni e rientranze
    const rough = h - bank > 1.2 ? (Math.abs(G.nB(x * 0.16, z * 0.16)) * 1.3 - 0.3) * Math.min(1, (h - bank) * 0.25) * 4 * k * (1 - k) : 0;
    return bank + (h - bank) * k + rough;
  }
  // acqua del fiume nel punto: livello, o null se è asciutto
  G.riverLevelAt = function (x, z) { const r = G.riverAt(x, z); return r && r.e < 0.25 ? r.L : null; };
  function baseHeight(x, z) {
    const m = G.landMass(x, z);
    let h = G.piecewise(PROFILE, m);
    const landT = G.smooth(0.02, 0.5, m);
    const cl = G.climate(x, z);
    // catene montuose: creste affilate nell'entroterra
    if (cl.mt > 0.001) {
      const inland = G.smooth(0.12, 0.65, m);
      const rg = 1 - Math.abs(G.nA(x * 0.0055 + 13, z * 0.0055 - 7)), rg2 = 1 - Math.abs(G.nB(x * 0.014 - 3, z * 0.014 + 9));
      h += cl.mt * inland * (rg * rg * 34 + rg2 * rg2 * 9 + 4);
    }
    // dune nel deserto
    const hot = G.smooth(0.02, 0.22, cl.t), dry = G.smooth(-0.02, -0.22, cl.w);
    if (hot * dry > 0.01) { const d = Math.sin(x * 0.045 + G.nC(x * 0.01, z * 0.01) * 3) * 0.5 + 0.5; h += hot * dry * G.smooth(0.1, 0.5, m) * (d * d * 2.2 + G.nD(x * 0.03, z * 0.03) * 0.8); }
    // colline nell'entroterra
    const hills = fbm(G.nD, x * 0.011, z * 0.011, 4);
    h += hills * 5 * landT + Math.abs(G.nD(x * 0.004 + 9, z * 0.004)) * 7 * G.smooth(0.35, 1.0, m);
    // fondale: dune e piccole irregolarità
    const sea = 1 - G.smooth(-0.1, 0.05, m);
    h += (G.nC(x * 0.05, z * 0.05) * 0.7 + G.nB(x * 0.17, z * 0.17) * 0.25) * sea;
    // spiagge piatte
    const beach = 1 - G.smooth(0.08, 0.28, m);
    h = G.lerp(h, G.lerp(h, 0.9 + hills * 0.4, 0.55), beach * G.smooth(-0.15, 0.05, m));
    // vulcano: l'isola conica sale dal mare, con il cratere in cima
    const vn = G.volcanoNear(x, z);
    if (vn) {
      const v = vn.v, t = 1 - vn.d / v.R;
      if (h < 0) h *= 1 - G.smooth(0.05, 0.45, t) * 0.97;
      const ridge = 1 + 0.08 * G.nB(x * 0.05, z * 0.05) + 0.06 * Math.abs(G.nA(Math.atan2(z - v.z, x - v.x) * 3, vn.d * 0.02));
      const cone = coneH(v, vn.d) * ridge;
      if (v.rim === undefined) { v.rim = coneH(v, v.Rc); v.floor = v.rim - v.depth; v.lava = v.floor + 2.2; }
      h = h * (1 - G.smooth(0.0, 0.3, t) * 0.4) + cone;
      if (vn.d < v.Rc) { const q = vn.d / v.Rc; h = Math.min(h, v.floor + v.depth * q * q * q); }
    }
    // micro dettaglio
    h += G.nA(x * 0.25, z * 0.25) * 0.12;
    return h;
  }

  G.normalAt = function (x, z) {
    const e = 0.75;
    const hl = G.heightAt(x - e, z), hr = G.heightAt(x + e, z);
    const hd = G.heightAt(x, z - e), hu = G.heightAt(x, z + e);
    const nx = hl - hr, nz = hd - hu, ny = 2 * e;
    const l = Math.hypot(nx, ny, nz);
    return [nx / l, ny / l, nz / l];
  };

  // bioma: pianura, foresta, foresta pluviale, giungla, deserto, montagne
  G.biomeAt = function (x, z) {
    const c = G.climate(x, z), B = G.BIOME;
    const vn = G.volcanoNear(x, z); if (vn && vn.d < vn.v.R * 0.8) return B.VULCANO;
    if (G.smooth(-0.24, -0.38, c.t) > 0.5) return B.NEVE;
    if (c.mt > 0.5) return B.MONTAGNA;
    if (c.t > 0.12) return c.w < -0.12 ? B.DESERTO : c.w < 0.28 ? B.GIUNGLA : B.PLUVIALE;
    return c.w < 0.05 ? B.PIANURA : B.FORESTA;
  };
  G.isHot = (x, z) => G.climate(x, z).t > 0.12;
  G.reefAt = function (x, z) {
    // 0..1 densità di corallo
    const r = G.nC(x * 0.018 + 70, z * 0.018 - 30) * 0.6 + G.nA(x * 0.06, z * 0.06) * 0.4;
    return G.smooth(-0.15, 0.45, r);
  };
  G.isLand = (x, z) => G.heightAt(x, z) > 0.25;
})();
