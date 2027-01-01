'use strict';
/* ==========================================================
   Mondo: materiali, chunk infiniti, vegetazione istanziata,
   risorse raccoglibili e collisioni
   ========================================================== */
(function () {
  const G = globalThis.G;
  const W = (G.World = { chunks: new Map(), kinds: {}, dirty: new Set(), queue: [] });
  const M = G.MODELS;

  /* ---------------- MATERIALI ---------------- */
  G.createMaterials = function (TEX, settings) {
    const MAT = (G.MAT = {});
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const leafDepth = (map) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45 });
    const PH = G.PHOTO || {};
    const ph = (k, fb) => PH[k] || fb;
    MAT.terrain = G.patch(std({ map: ph('grass', TEX.grassT.map), normalMap: ph('grassN', TEX.grassT.normal), normalScale: new THREE.Vector2(1.0, 1.0), roughness: 0.95 }), {
      terrain: { tSand: { value: ph('sand', TEX.sandT.map) }, tSandN: { value: ph('sandN', TEX.sandT.normal) }, tRock: { value: ph('gravel', TEX.rockT.map) }, tRockN: { value: ph('gravelN', TEX.rockT.normal) },
        tDirt: { value: ph('dirt', TEX.sandT.map) }, tDirtN: { value: ph('dirtN', TEX.sandT.normal) }, tSea: { value: ph('seabed', TEX.sandT.map) }, tSeaN: { value: ph('seabedN', TEX.sandT.normal) },
        uDual: (MAT.uDual = { value: G.lowQ() ? 0 : 1 }) },
      key: 'terrain',
    });
    const treeWind = { amp: 0.0035, freq: 1.05, mode: 'tip' };
    if (PH.bark) { const v = G.ACG && G.ACG.on ? 1.2 : 0.35; PH.bark.repeat.set(1, v); PH.barkN.repeat.set(1, v); }
    MAT.bark = G.patch(std({ map: ph('bark', TEX.barkT.map), normalMap: ph('barkN', TEX.barkT.normal), normalScale: new THREE.Vector2(1.6, 1.6), vertexColors: true, roughness: 0.95 }), { wind: treeWind, key: 'bark' });
    // cortecce diverse per pino e betulla (texture ambientCG)
    const barkOf = (k) => { const a = G.ACG && G.ACG.on && G.ACG.tex[k]; if (!a) return MAT.bark; for (const t of [a.map, a.normal, a.rough]) if (t) t.repeat.set(1, 1.2); return G.patch(std({ map: a.map, normalMap: a.normal, roughnessMap: a.rough, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 1 }), { wind: treeWind, key: k }); };
    MAT.barkPine = barkOf('barkPine'); MAT.barkBirch = barkOf('barkBirch');
    MAT.barkFor = (leafTex) => (leafTex === 'frond' ? MAT.palmBark : leafTex === 'pine' ? MAT.barkPine : leafTex === 'leavesBirch' ? MAT.barkBirch : leafTex === 'secco' ? MAT.secco : MAT.bark);
    MAT.secco = G.patch(std({ map: ph('bark', TEX.barkT.map), normalMap: ph('barkN', TEX.barkT.normal), normalScale: new THREE.Vector2(1.8, 1.8), vertexColors: true, roughness: 0.96 }), { key: 'secco' });
    MAT.palmBark = G.patch(std({ map: TEX.palmBarkT.map, normalMap: TEX.palmBarkT.normal, vertexColors: true, roughness: 0.92 }), { wind: treeWind, key: 'pbark' });
    MAT.leaves = {};
    for (const k of ['leavesOak', 'leavesBirch', 'pine', 'frond']) {
      const photo = k === 'leavesOak' ? PH.leaves1 : k === 'leavesBirch' ? PH.leaves0 : null;
      const ab = k === 'pine' && !G.lowQ() && G.ACG && G.ACG.cards.abete ? G.ACG.cards.abete : null, map = ab ? ab.map : photo || TEX[k + 'T'];
      const m = G.patch(std({ map, normalMap: k === 'leavesOak' ? PH.leaves1N : k === 'leavesBirch' ? PH.leaves0N : k === 'pine' && !ab && G.ACG && G.ACG.cards.pine ? G.ACG.cards.pine.normal : null, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82 }), { wind: Object.assign({ flutter: k === 'frond' ? 0.004 : 0.008 }, treeWind), backShade: true, key: 'leaf' + k });
      m.userData.depth = leafDepth(map);
      MAT.leaves[k] = G.Alberi.leafMat(m);
    }
    const bushC = G.ACG && G.ACG.on && G.ACG.cards.bush;
    MAT.bushLeaves = G.patch(std({ map: bushC ? bushC.map : ph('leaves1', TEX.leavesOakT), normalMap: bushC ? bushC.normal : null, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 }), { wind: { amp: 0.05, freq: 1.4, mode: 'tip', flutter: 0.01 }, backShade: true, key: 'bush' });
    G.Alberi.leafMat(MAT.bushLeaves);
    MAT.bushLeaves.userData.depth = leafDepth(bushC ? bushC.map : ph('leaves1', TEX.leavesOakT));
    MAT.berries = G.patch(std({ vertexColors: true, roughness: 0.4 }), { wind: { amp: 0.05, freq: 1.4, mode: 'tip' }, key: 'berry' });
    MAT.grass = G.patch(std({ map: TEX.grassCardT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), { wind: { amp: 0.32, freq: 1.7, mode: 'tip' }, fadeDist: true, key: 'grass' });
    MAT.flowers = G.patch(std({ map: TEX.flowerCardT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), { wind: { amp: 0.3, freq: 1.5, mode: 'tip' }, fadeDist: true, key: 'flower' });
    MAT.seagrass = G.patch(std({ map: ph('seaweed', TEX.grassCardT), color: PH.seaweed ? 0xffffff : 0x6f9a50, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), { wind: { amp: 0.25, freq: 0.8, mode: 'tip' }, key: 'sgrass' });
    MAT.rock = G.patch(std({ map: TEX.rockT.map, normalMap: TEX.rockT.normal, vertexColors: true, roughness: 0.9 }), { key: 'rock', moss: { th: 0.6, amt: 0.75 } });
    MAT.oldWood = G.patch(std({ map: ph('bark', TEX.barkT.map), normalMap: ph('barkN', TEX.barkT.normal), normalScale: new THREE.Vector2(1.6, 1.6), vertexColors: true, roughness: 0.95 }), { key: 'oldwood', moss: { th: 0.55, amt: 0.7 } });
    MAT.drift = G.patch(std({ map: ph('bark', TEX.barkT.map), normalMap: ph('barkN', TEX.barkT.normal), vertexColors: true, roughness: 0.9, color: 0xd8d2c8 }), { key: 'drift' });
    const card = (map, wind, key, extra) => { const m = G.patch(std(Object.assign({ map, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 }, extra || {})), { wind, backShade: true, key }); m.userData.depth = leafDepth(map); return m; };
    MAT.fern = card(TEX.fernT, { amp: 0.06, freq: 1.3, mode: 'tip', flutter: 0.01 }, 'fern');
    MAT.fernC = card(TEX.fernT, { amp: 0.06, freq: 1.3, mode: 'tip', flutter: 0.01 }, 'fern'); // stessa felce, per i gruppi con un colore per pianta (three.js non mescola i due casi: diventavano nere)
    MAT.trop = card(TEX.tropLeafT, { amp: 0.05, freq: 1.0, mode: 'tip', flutter: 0.008 }, 'trop', { roughness: 0.6 });
    MAT.reed = G.patch(std({ map: TEX.reedT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), { wind: { amp: 0.12, freq: 1.2, mode: 'tip' }, key: 'reed' });
    MAT.pebble = G.patch(std({ map: TEX.rockT.map, vertexColors: true, roughness: 0.7 }), { key: 'pebble' });
    // materiali delle scansioni fotogrammetriche
    MAT.scan = {};
    if (G.SCAN) for (const [mat, t] of Object.entries(G.SCAN.tex)) {
      const alpha = /moss_01/.test(mat), tree = /quiver/.test(mat);
      const m = G.patch(std({ map: t.map, normalMap: t.normalMap || null, normalScale: new THREE.Vector2(1, 1), roughness: 0.92, alphaTest: alpha ? 0.4 : 0, side: THREE.DoubleSide }), // le scansioni di rocce e scogliere sono gusci aperti: si vedono da entrambi i lati
        { key: 'scan_' + mat, wind: alpha ? { amp: 0.25, freq: 1.4, mode: 'tip' } : tree ? { amp: 0.004, freq: 1.0, mode: 'tip' } : undefined, backShade: alpha || tree });
      if (alpha) m.userData.depth = leafDepth(t.map);
      MAT.scan[mat] = m;
    }
    MAT.cactus = G.patch(std({ map: TEX.cactusT.map, normalMap: TEX.cactusT.normal, vertexColors: true, roughness: 0.62 }), { key: 'cactus' });
    MAT.mush = G.patch(std({ vertexColors: true, roughness: 0.6 }), { key: 'mush' });
    MAT.solid = G.patch(std({ vertexColors: true, roughness: 0.65 }), { key: 'solid' });
    MAT.coral = G.patch(std({ map: TEX.coralT.map, normalMap: TEX.coralT.normal, vertexColors: true, roughness: 0.75 }), { key: 'coral' });
    MAT.fan = G.patch(std({ map: M.fanTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 }), { wind: { amp: 0.06, freq: 0.6, mode: 'kelp' }, key: 'fan' });
    MAT.kelp = G.patch(std({ map: TEX.kelpT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), { wind: { amp: 0.09, freq: 0.55, mode: 'kelp' }, key: 'kelp' });
    MAT.shell = G.patch(std({ map: TEX.shellT.map, normalMap: TEX.shellT.normal, vertexColors: true, roughness: 0.5 }), { key: 'shell' });
    MAT.planks = G.patch(std({ map: TEX.planksT.map, normalMap: TEX.planksT.normal, vertexColors: true, roughness: 0.82 }), { key: 'planks' });
    MAT.logs = G.patch(std({ map: TEX.barkT.map, normalMap: TEX.barkT.normal, vertexColors: true, roughness: 0.9 }), { key: 'logs' });
    MAT.cloth = G.patch(std({ map: TEX.clothT.map, normalMap: TEX.clothT.normal, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }), { key: 'cloth' });
    MAT.planksB = G.patch(std({ map: TEX.planksT.map, normalMap: TEX.planksT.normal, vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), { key: 'planksB', alphaTag: 0.85 });
    MAT.logsB = G.patch(std({ map: TEX.barkT.map, normalMap: TEX.barkT.normal, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { key: 'logsB', alphaTag: 0.85 });
    // alberi e pennoni delle navi: legno piallato (con le texture ambientCG), non corteccia
    { const a = G.ACG && G.ACG.on && G.ACG.tex.woodGrain;
      if (a) { const r = (t) => { const c = t.clone(); c.center.set(0.5, 0.5); c.rotation = Math.PI / 2; c.repeat.set(2.5, 1); c.needsUpdate = true; return c; }; const o = { map: r(a.map), normalMap: r(a.normal), roughnessMap: a.rough ? r(a.rough) : null, vertexColors: true, roughness: 1, color: 0x8e6e52 };
        MAT.spar = G.patch(std(o), { key: 'spar' }); MAT.sparB = G.patch(std(Object.assign({}, o, { side: THREE.DoubleSide })), { key: 'sparB', alphaTag: 0.85 }); }
      else { MAT.spar = MAT.logs; MAT.sparB = MAT.logsB; } }
    MAT.rope = G.patch(std({ color: 0xc8a46a, roughness: 0.9 }), { key: 'rope' });
    // vele delle navi: si gonfiano e sventolano col vento (le bandiere anche)
    MAT.clothB = G.patch(std({ map: TEX.clothT.map, normalMap: TEX.clothT.normal, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }), { key: 'clothB', wind: { amp: 0.09, freq: 2.2, mode: 'sail' } });
    MAT.lanternB = std({ color: 0x2a1e12, emissive: 0xffa040, emissiveIntensity: 1.4, roughness: 0.6 });
    MAT.cannon = std(G.ACG && G.ACG.on && G.ACG.tex.iron ? G.ACG.mat('iron', { color: 0x2a2b2e, roughness: 1, metalness: 0.55, envMapIntensity: 0.35 }, [2, 2]) : { color: 0x0e0e10, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.2 }); // ferro scuro (canna e affusto)
    TEX.woolT.map.repeat.set(3, 2); TEX.woolT.normal.repeat.set(3, 2);
    MAT.wool = G.patch(std({ map: TEX.woolT.map, normalMap: TEX.woolT.normal, color: 0xe8e2d6, roughness: 1 }), { key: 'wool' });
    MAT.cow = G.patch(std({ map: TEX.cowHideT.map, color: 0xd8d4cc, roughness: 0.85 }), { key: 'cow' });
    MAT.anim = G.patch(std({ vertexColors: true, roughness: 0.8 }), { key: 'anim' });
    MAT.turtle = G.patch(std({ map: TEX.shellT.map, normalMap: TEX.shellT.normal, roughness: 0.55 }), { key: 'turtle' });
    return MAT;
  };

  /* ---------------- TIPI ISTANZIATI ----------------
     Le istanze sono raggruppate per celle di 3×3 chunk: ogni cella ha la
     propria InstancedMesh con una sfera di contenimento, così la camera e la
     luce delle ombre scartano le celle che non vedono. */
  const CELLC = 2;
  // oltre questa distanza (m) dal giocatore una cella usa i modelli semplificati e non proietta ombre
  W.LOD_DIST = 110;
  W.cellOf = (cx, cz) => Math.floor(cx / CELLC) + ':' + Math.floor(cz / CELLC);
  function addKind(key, parts, opts) {
    const k = { key, parts, cells: new Map(), wraps: new Map(), opts: opts || {}, near: (opts && opts.near) || 0, count: 0 };
    k.hasLod = !k.near && parts.some((p) => p.lod || p.shadow);
    // "split": ogni oggetto sceglie il dettaglio in base alla propria distanza (vicino = pieno, poi medio, lontano = minimo)
    // opts.nd (LOD, js/lod.js): [fin dove il modello pieno, fin dove il medio] in metri; opts.nd1: il medio non ha un terzo livello
    k.split = (!!(opts && opts.split) && parts.some((p) => p.lod)) || !!(opts && opts.nearOnly);
    W.kinds[key] = k;
    return k;
  }
  // distanza dal giocatore al bordo della cella
  function cellDist(cellKey) {
    const [ix, iz] = cellKey.replace(/[nm]$/, '').split(':').map(Number), span = CELLC * G.CHUNK;
    const px = W.px || 0, pz = W.pz || 0;
    const dx = Math.max(ix * span - px, 0, px - (ix + 1) * span), dz = Math.max(iz * span - pz, 0, pz - (iz + 1) * span);
    return Math.hypot(dx, dz);
  }
  // livello di dettaglio della cella: 0 pieno, 1 semplificato, 2 minimo (solo i "split")
  // le rocce passano prima al modello minimo: hanno le normali in texture, da lontano la forma basta
  const wantLod = (k, cellKey) => k.split ? (cellDist(cellKey) > W.LOD_DIST * (k.opts.fade ? 0.42 : 1) ? 2 : 1) : (k.hasLod && cellDist(cellKey) > W.LOD_DIST ? 1 : 0);
  // distanze secondo la qualità grafica
  W.quality = function () {
    const S = G.settings || {}, p = S.preset === 'custom' ? S.basePreset : S.preset, low = G.lowQ && G.lowQ();
    W.NEAR_D = p === 'minima' ? 10 : low ? 15 : p === 'ultra' ? 42 : p === 'alta' ? 32 : 22;
    W.LOD_DIST = p === 'minima' ? 55 : low ? 75 : p === 'ultra' ? 170 : p === 'alta' ? 140 : 110;
    G.LOD.quality(); if (G.LOD.on()) { W.LOD_DIST *= 0.74; W.NEAR_D *= 0.72; }
  };
  function dropCell(k, cellKey) {
    const c = k.cells.get(cellKey); if (!c) return;
    for (const im of c.meshes) { W.scene.remove(im); im.dispose(); }
    k.cells.delete(cellKey);
  }
  function cellMeshes(k, cellKey, lod) {
    let c = k.cells.get(cellKey);
    if (c && c.lod === lod) return c;
    if (c) dropCell(k, cellKey);
    const [ix, iz] = cellKey.replace(/[nm]$/, '').split(':').map(Number);
    const span = CELLC * G.CHUNK;
    const center = new THREE.Vector3((ix + 0.5) * span, 0, (iz + 0.5) * span);
    c = { meshes: [], cap: 16, lod };
    for (const p of k.parts) {
      const lod1 = p.lodLow && G.lowQ() ? p.lodLow : p.lod;
      const src = lod === 2 ? (p.lod2 || lod1 || p.geo) : lod ? (lod1 || p.geo) : p.geo;
      // geometria "involucro" che condivide gli attributi ma ha la propria sfera
      // (non si fa dispose: gli attributi sono condivisi; il guscio si riusa al cambio di dettaglio)
      const wk = cellKey + '|' + (+lod || 0) + (src === p.lodLow ? 'b' : '') + '|' + k.parts.indexOf(p);
      const wrap = (src, wk) => { let g = k.wraps.get(wk);
      if (!g) {
        g = new THREE.BufferGeometry();
        for (const name in src.attributes) g.setAttribute(name, src.attributes[name]);
        if (src.index) g.setIndex(src.index);
        g.boundingSphere = new THREE.Sphere(center.clone(), span * 0.72 + 45);
        g.boundingBox = new THREE.Box3().setFromCenterAndSize(center, new THREE.Vector3(span + 30, 120, span + 30));
        k.wraps.set(wk, g);
      }
      return g; }, g = wrap(src, wk);
      const im = new THREE.InstancedMesh(g, (lod === 1 && p.mat1) || (lod === 2 && p.mat2) || p.mat, 16);
      im.count = 0; im.frustumCulled = true; im.matrixAutoUpdate = false; im.userData.ck = cellKey.replace(/[nm]$/, ''); // ferma: la posizione è nelle istanze
      im.castShadow = !!p.shadow && (k.split ? lod < 2 : !lod); im.receiveShadow = true;
      if (p.mat.userData.depth) im.customDepthMaterial = p.mat.userData.depth;
      if (p.sh && im.castShadow) im.userData.shG = wrap(p.sh, wk + 'o');
      if (k.opts.colors && !p.plain) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3);
      W.scene.add(im);
      c.meshes.push(im);
    }
    k.cells.set(cellKey, c);
    return c;
  }
  W.VAR = { oak: 6, birch: 4, pine: 5, palm: 6, rock: 8, drift: 3, stump: 2 };
  { const L = []; W.shadowSwap = () => { L.length = 0; for (const n in W.kinds) for (const c of W.kinds[n].cells.values()) for (const m of c.meshes) if (m.userData.shG) L.push(m); return L; }; }
  W.markDirty = (kind, cx, cz) => W.dirty.add(kind + '|' + W.cellOf(cx, cz));
  W.init = function (scene, settings) {
    W.scene = scene; W.settings = settings;
    const MAT = G.MAT;
    W.treeInfo = {};
    const tree = (key, model) => {
      const leafMat = MAT.leaves[model.leafTex];
      // ogni albero sceglie il dettaglio da solo: tronco pieno solo da vicino, chioma piena fino a LOD_DIST (nelle qualità basse prima)
      const parts = [{ geo: model.trunk, lod: model.trunkLod, mat: MAT.barkFor(model.leafTex), shadow: true, plain: model.leafTex !== 'secco' }]; if (model.leaves) parts.push({ geo: model.leaves, lod: model.leaves, lodLow: model.leavesLod, lod2: model.leavesLod || model.leaves, sh: model.leavesLod && model.leafTex !== 'pine' && M.decimateCards(model.leaves, 6, 2, 1.12), mat: leafMat, shadow: true });
      addKind(key, parts, { split: true, colors: true });
      W.treeInfo[key] = model;
    };
    for (let v = 0; v < W.VAR.oak; v++) tree('oak' + v, M.oak(100 + v));
    for (let v = 0; v < W.VAR.birch; v++) tree('birch' + v, M.oak(200 + v, true));
    G.Alberi.init(tree);
    for (let v = 0; v < W.VAR.palm; v++) tree('palm' + v, M.palm(400 + v));
    { const by = {}; for (const key in W.treeInfo) { const m = /^(\D+)(\d+)$/.exec(key); if (m) (by[m[1]] = by[m[1]] || []).push(+m[2]); } for (const b in by) for (const v of by[b]) { const o = W.kinds[b + v].opts; o.far = v < 2 ? by[b].filter((u) => u % 2 === v).map((u) => b + u) : []; o.sib = b + (v % 2); } }
    const thin = G.LOD.thin, weld = G.LOD.weld;
    for (let v = 0; v < 3; v++) { const b = M.bush(500 + v, false); addKind('bush' + v, [{ geo: b.leaves, mat: MAT.bushLeaves, shadow: true }], { near: 3, colors: true }); }
    for (let v = 0; v < 2; v++) { const b = M.bush(600 + v, true); addKind('berry' + v, [{ geo: b.leaves, mat: MAT.bushLeaves, shadow: true }, { geo: b.props, lod: weld(b.props, 0.05), lod2: thin(weld(b.props, 0.05), 3, 1.7), mat: MAT.berries, plain: true }], { near: 3, colors: true, split: true, nd: [12, 26] }); }
    const SC = G.SCAN;
    // modello scansionato normalizzato: lato orizzontale più lungo = "span" metri
    const scan = (name, span) => {
      const inf = SC.info[name], k = span / Math.max(inf.size[0], inf.size[2]);
      const geos = SC.geo[name].map((g) => G.TEX.scaledGeo(g, k));
      return { geo: geos[0], lod: geos[1] || null, lod2: geos[2] || null, mat: MAT.scan[inf.mat], size: inf.size.map((v) => v * k) };
    };
    W.scanned = !!SC;
    if (SC) {
      W.VAR.drift = 1; W.VAR.stump = 1;
      const br = scan('ramo', 3.2); addKind('drift0', [{ geo: br.geo, lod: br.lod, lod2: br.lod2, mat: br.mat, shadow: true }], { near: 3, split: true, nd: [13, 34], old: 1 });
      const st = scan('radici', 1.5); addKind('stump0', [{ geo: st.geo, lod: st.lod, lod2: st.lod2, mat: st.mat, shadow: true }], { near: 3, split: true, nd: [9, 26], old: 1 });
      const ms = scan('muschio', 1.4); const m1 = thin(ms.geo, 3, 1.5); addKind('moss0', [{ geo: ms.geo, lod: m1, lod2: thin(ms.geo, 9, 2.2), mat: ms.mat }], { near: 1, nearOnly: 26, nd: [6, 14] });
      const fq = scan('faretra', 2.6);
      addKind('faretra0', [{ geo: fq.geo, lod: fq.lod, lod2: fq.lod2, mat: fq.mat, shadow: true }], { split: true });
      W.treeInfo.faretra0 = { trunk: fq.geo, scanMat: fq.mat, height: fq.size[1], radius: 0.3 };
    }
    // rocce, massi, ghiaia e vene di minerale: js/rocce.js
    G.Rocce.init(addKind);
    for (let v = 0; v < 3; v++) { const g = M.fern(1000 + v); addKind('fern' + v, [{ geo: g, lod: thin(g, 2, 1.3), lod2: thin(g, 3, 1.6), mat: MAT.fern, shadow: true }], { near: 2, split: true, nd: [20, 48] }); }
    for (let v = 0; v < 3; v++) { const g = M.tropical(1100 + v); addKind('trop' + v, [{ geo: g, lod: thin(g, 2, 1.25), lod2: thin(g, 3, 1.5), mat: MAT.trop, shadow: true }], { near: 3, split: true, nd: [22, 55] }); }
    for (let v = 0; v < 4; v++) { const g = M.mushrooms(1200 + v); addKind('mush' + v, [{ geo: g, lod: weld(g, 0.022), lod2: weld(g, 0.045), mat: MAT.mush }], { near: 1, nearOnly: 38, nd: [7, 16] }); }
    W.logInfo = [];
    for (let v = 0; v < 3; v++) { const l = M.log(1300 + v); W.logInfo.push(l); addKind('log' + v, [{ geo: l.geo, mat: MAT.oldWood, shadow: true }], { near: 3 }); }
    for (let v = 0; v < 2 && !SC; v++) addKind('stump' + v, [{ geo: M.stump(1400 + v), mat: MAT.oldWood, shadow: true }], { near: 3 });
    for (let v = 0; v < 3 && !SC; v++) addKind('drift' + v, [{ geo: M.driftwood(1500 + v), mat: MAT.drift, shadow: true }], { near: 3 });
    for (let v = 0; v < 3; v++) addKind('cactus' + v, [{ geo: M.cactus(1700 + v), lod: M.cactus(1700 + v, true), mat: MAT.cactus, shadow: true }], { near: 4, split: true });
    addKind('reeds', [{ geo: M.cards(1.3, 1.9, 3, true), mat: MAT.reed }], { near: 2 });
    G.Alberi.initSmall(addKind);
    if (G.Prato) G.Prato.init();
    const UWN = G.lowQ() ? 1 : 2; // fondale: sulle schede integrate solo attorno al giocatore
    addKind('seagrass', [{ geo: M.cards(1.0, 0.9, 3, true), mat: MAT.seagrass }], { near: UWN, nearOnly: 62 });
    for (let v = 0; v < 3; v++) { const g = M.coralBranch(800 + v); addKind('cbranch' + v, [{ geo: g, lod: weld(g, 0.07), lod2: weld(g, 0.13), mat: MAT.coral }], { colors: true, near: UWN, nearOnly: 62, nd: [14, 34] }); }
    for (let v = 0; v < 2; v++) addKind('cbrain' + v, [{ geo: M.coralBrain(850 + v), mat: MAT.coral }], { colors: true, near: UWN, nearOnly: 62 });
    for (let v = 0; v < 2; v++) addKind('ctube' + v, [{ geo: M.coralTube(870 + v), mat: MAT.coral }], { colors: true, near: UWN, nearOnly: 62 });
    for (let v = 0; v < 2; v++) addKind('cfan' + v, [{ geo: M.coralFan(890 + v), mat: MAT.fan }], { colors: true, near: UWN, nearOnly: 62 });
    addKind('anemone', [{ geo: M.anemone(900), mat: MAT.coral }], { colors: true, near: UWN, nearOnly: 62 });
    addKind('kelp0', [{ geo: M.kelp(6), mat: MAT.kelp }], { near: UWN, nearOnly: 90 });
    addKind('kelp1', [{ geo: M.kelp(10), mat: MAT.kelp }], { near: UWN, nearOnly: 90 });
    addKind('starfish', [{ geo: M.starfish(), mat: MAT.solid }], { colors: true, near: UWN, nearOnly: 62 });
    addKind('seashell', [{ geo: M.seashell(), mat: MAT.shell, shadow: true }], { colors: true, near: 1, nearOnly: 34 });
    W.terrainGroup = new THREE.Group(); scene.add(W.terrainGroup);
  };

  /* ---------------- TERRENO ---------------- */
  W.res = function () { const S = W.settings, p = S.preset === 'custom' ? S.basePreset || 'media' : S.preset; return p === 'minima' || p === 'bassa' ? 32 : p === 'media' ? 48 : 64; };
  // altezza coerente con la mesh (interpolazione sui triangoli)
  W.groundAt = function (x, z) {
    const N = W.res(), step = G.CHUNK / N;
    const gx = x / step, gz = z / step;
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const h = (a, b) => G.heightAt(a * step, b * step);
    const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
    // triangoli (a,c,b) e (b,c,d)
    const g = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    // mare ghiacciato: si cammina sulla banchisa
    if (g < G.SEA - 0.2 && G.coldAt(x, z) > 0.55 && G.iceAt(x, z)) return G.SEA + G.ICE_Y;
    return g;
  };
  // indici dei triangoli, uguali per tutti i blocchi: 0 = pieno, 1 = un quarto dei triangoli (da lontano).
  // Nella versione semplice il bordo resta fitto, così tra un blocco e l'altro non si aprono fessure.
  const TIX = {};
  function terrainIndex(N, lod) {
    const key = N + ':' + lod; if (TIX[key]) return TIX[key];
    const V = N + 1, ix = [];
    if (!lod) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; ix.push(a, c, b, b, c, d); }
    else { const s = lod > 1 ? 4 : 2; for (let j = 0; j < N; j += s) for (let i = 0; i < N; i += s) {
      const a = j * V + i, b = a + s, c = a + s * V, d = c + s, L = !i, B = j + s >= N, R = i + s >= N, T = !j;
      if (!L && !B && !R && !T) { ix.push(a, c, b, b, c, d); continue; }
      // sul bordo del blocco i vertici restano tutti: un ventaglio dal centro
      const m = a + (s >> 1) * (V + 1), r = []; for (let q = 0; q < s; q++) if (!q || L) r.push(a + q * V); for (let q = 0; q < s; q++) if (!q || B) r.push(c + q); for (let q = 0; q < s; q++) if (!q || R) r.push(d - q * V); for (let q = 0; q < s; q++) if (!q || T) r.push(b - q);
      for (let q = 0; q < r.length; q++) ix.push(m, r[q], r[(q + 1) % r.length]);
    } }
    return (TIX[key] = new THREE.BufferAttribute(new Uint16Array(ix), 1));
  }
  // 0 pieno, 1 un quarto, 2 un sedicesimo dei triangoli
  const terrLod = (d) => (G.LOD.on() ? (d > W.LOD_DIST * 1.05 ? 2 : d > W.LOD_DIST * 0.5 ? 1 : 0) : d > W.LOD_DIST * 0.62 ? 1 : 0);
  const chDist = (ch, px, pz) => Math.hypot(Math.max(ch.cx * G.CHUNK - px, 0, px - (ch.cx + 1) * G.CHUNK), Math.max(ch.cz * G.CHUNK - pz, 0, pz - (ch.cz + 1) * G.CHUNK));
  function* buildTerrain(cx, cz) {
    const N = W.res(), step = G.CHUNK / N, x0 = cx * G.CHUNK, z0 = cz * G.CHUNK;
    const S = N + 3, H = new Float32Array(S * S);
    for (let j = 0; j < S; j++) { for (let i = 0; i < S; i++) H[j * S + i] = G.heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step); if (j % 2) yield; }
    const V = N + 1;
    const pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), bio = new Float32Array(V * V * 4), bio2 = new Float32Array(V * V * 4), bw = [0, 0, 0, 0], bw2 = [0, 0];
    for (let j = 0; j < V; j++) { if (j % 2) yield; for (let i = 0; i < V; i++) {
      const k = j * V + i, x = x0 + i * step, z = z0 + j * step, hh = H[(j + 1) * S + i + 1];
      pos[k * 3] = x; pos[k * 3 + 1] = hh; pos[k * 3 + 2] = z;
      const hl = H[(j + 1) * S + i], hr = H[(j + 1) * S + i + 2], hd = H[j * S + i + 1], hu = H[(j + 2) * S + i + 1];
      let nx = hl - hr, ny = 2 * step, nz = hd - hu; const l = Math.hypot(nx, ny, nz);
      nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      uv[k * 2] = x * 0.22; uv[k * 2 + 1] = z * 0.22;
      G.biomeW(x, z, bw); bio[k * 4] = bw[0]; bio[k * 4 + 1] = bw[1]; bio[k * 4 + 2] = bw[2]; bio[k * 4 + 3] = bw[3];
      G.biomeW2(x, z, bw2); bio2[k * 4] = bw2[0]; bio2[k * 4 + 1] = bw2[1];
      { const lk = G.bigLakeAt(x, z); if (lk) bio2[k * 4 + 3] = G.clamp(1 - lk.e / 3.0, 0, 1); }
      { const rv = G.riverAt(x, z); if (rv) bio2[k * 4 + 3] = rv.L < 0.3 && rv.e > 0 ? 0 : G.clamp(1 - rv.e / 3.4, 0, 1); }
      // chiome degli alberi (per il sottobosco di muschio e i boschi lontani)
      { const bf = [0.15, 1, 1, 0.75, 0, hh < 30 ? 0.65 : 0, hh < 26 ? 0.35 : 0, 0][G.biomeAt(x, z)] || 0; bio2[k * 4 + 2] = hh > 2.6 ? G.Alberi.canopy(x, z, G.biomeAt(x, z), G.smooth(0.25, 0.75, G.nD(x * 0.012 + 50, z * 0.012) * 0.5 + 0.5) * bf) : 0; }
    } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aBio', new THREE.BufferAttribute(bio, 4));
    g.setAttribute('aBio2', new THREE.BufferAttribute(bio2, 4));
    g.setIndex(terrainIndex(N, 0));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, G.MAT.terrain); m.matrixAutoUpdate = false;
    m.receiveShadow = true; m.castShadow = W.settings.shadows >= 2048;
    let minH = Infinity, maxH = -Infinity; for (const v of H) { if (v < minH) minH = v; if (v > maxH) maxH = v; }
    return { mesh: m, minH, maxH, H, N, bio, bio2 };
  }

  /* ---------------- POPOLAMENTO ---------------- */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();
  function matrix(x, y, z, ry, s, tilt) {
    _q.setFromEuler(_e.set(0, ry, 0));
    if (tilt) { const tq = new THREE.Quaternion().setFromUnitVectors(_up, tilt); _q.premultiply(tq); }
    _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
    return _m.toArray(new Float32Array(16));
  }
  const CORAL_COLS = [[1.0, 0.25, 0.42], [1.0, 0.45, 0.12], [0.55, 0.22, 0.95], [1.0, 0.8, 0.15], [0.15, 0.85, 0.75], [0.95, 0.15, 0.2], [0.3, 0.6, 1.0], [0.9, 0.85, 0.75], [1.0, 0.5, 0.75]];

  function* populate(ch) {
    const cx = ch.cx, cz = ch.cz, x0 = cx * G.CHUNK, z0 = cz * G.CHUNK, C = G.CHUNK;
    const removed = G.state.removed;
    const add = (kind, id, entry, res) => {
      if (removed.has(id)) return;
      let arr = ch.data[kind]; if (!arr) arr = ch.data[kind] = [];
      entry.id = id; entry.kind = kind;
      arr.push(entry);
      if (res) { res.id = id; res.kind = kind; res.entry = entry; res.chunk = ch; ch.resources.push(res); }
    };
    const grassD = W.settings.grass;
    // niente alberi e rocce dentro villaggi, fari e covi
    const poiNear = G.POI ? G.POI.near(x0 + C / 2, z0 + C / 2, C * 0.75 + 60).filter((p) => p.type !== 'relitto') : [];
    const clr = poiNear.length ? (x, z) => G.POI.clearAt(x, z) : () => 0;
    const hasRiv = G.riversNear(x0 + C / 2, z0 + C / 2, C * 0.5).length > 0, hasLake = G.bigLakes(x0 + C / 2, z0 + C / 2, C * 0.75 + 40).length + G.lakes(x0 + C / 2, z0 + C / 2, C + 30).length > 0;
    const riv = hasRiv || hasLake ? (x, z, m) => G.wetEdge(x, z) < m : () => false;
    if (ch.maxH > -1.5) {
      // alberi
      const TS = G.lowQ() ? 4.9 : 3.7; // vegetazione fitta: boschi e foreste molto più densi
      for (let gz = 0; gz < C / TS; gz++) { yield; for (let gx = 0; gx < C / TS; gx++) {
        const t = G.Alberi.at(cx, cz, gx, gz, TS); if (!t || clr(t.x, t.z) || riv(t.x, t.z, t.kind[0] === 'g' ? 1.8 : 1.1)) continue;
        const info = W.treeInfo[t.kind], sub = t.kind.replace(/\d/, '');
        add(t.kind, `${cx},${cz},t,${gx},${gz}`, { m: matrix(t.x, t.h - 0.05, t.z, t.ry, t.s), c: t.c, x: t.x, y: t.h, z: t.z, s: t.s, ry: t.ry }, { type: 'tree', sub, x: t.x, y: t.h, z: t.z, r: info.radius * t.s, hp: sub === 'gigante' ? 9 : sub === 'secco' ? 3 : sub === 'pine' ? 6 : 5, height: info.height * t.s, solid: true });
      } }
      // cespugli e rocce terrestri
      const BS = G.lowQ() ? 4.6 : 3.9;
      for (let gz = 0; gz < C / BS; gz++) for (let gx = 0; gx < C / BS; gx++) {
        const cellX = cx * 100 + gx + 50, cellZ = cz * 100 + gz + 50;
        const r0 = G.hash2(cellX, cellZ, 11);
        const x = x0 + (gx + G.hash2(cellX, cellZ, 12)) * BS, z = z0 + (gz + G.hash2(cellX, cellZ, 13)) * BS;
        if (clr(x, z)) continue;
        const h = G.heightAt(x, z);
        const ry = G.hash2(cellX, cellZ, 14) * 6.28;
        if (riv(x, z, 0.5)) continue; // i sassi del fiume si mettono a parte
        const bb = h > 0.5 ? G.biomeAt(x, z) : -1, BB = G.BIOME;
        const bushP = ([0.3, 0.22, 0.3, 0.32, 0, h < 22 ? 0.12 : 0, 0.04, 0][bb] || 0) * 1.6;
        if (bb === BB.DESERTO && h > 2.2 && r0 < 0.3) {
          // cactus: alti a candelabro o bassi a botte
          const v = (G.hash2(cellX, cellZ, 16) * 3) | 0;
          const s = 0.75 + G.hash2(cellX, cellZ, 17) * 0.5;
          add('cactus' + v, `${cx},${cz},b,${gx},${gz}`, { m: matrix(x, h - 0.08, z, ry, s) }, { type: 'plant', sub: 'cactus', x, y: h, z, r: (v === 2 ? 0.45 : 0.32) * s, hp: 1, height: (v === 2 ? 0.5 : 3.2) * s, solid: v !== 2 });
        } else if (h > 2.0 && r0 < bushP) {
          const berry = G.hash2(cellX, cellZ, 15) < 0.35;
          const kind = berry ? 'berry' + ((G.hash2(cellX, cellZ, 16) * 2) | 0) : 'bush' + ((G.hash2(cellX, cellZ, 16) * 3) | 0);
          const s = 0.8 + G.hash2(cellX, cellZ, 17) * 0.6;
          add(kind, `${cx},${cz},b,${gx},${gz}`, { m: matrix(x, h - 0.1, z, ry, s), c: G.Alberi.tint('bush', x, z, h, bb, G.hash2(cellX, cellZ, 75), G.hash2(cellX, cellZ, 76)) }, { type: 'bush', berry, x, y: h, z, r: 0.7 * s, hp: 1, height: 1.2 * s });
        }
      }
      G.Rocce.populate(ch, add);
      G.Alberi.small(ch, add, clr, riv);
      // erba e fiori da raccogliere: i fili li disegna prato.js, qui c'è solo il punto dove prendere la fibra
      if (grassD > 0 && G.Prato && ch.maxH > 2.3) {
        const n = G.Prato.cells, N = ch.N, step = C / N, S = N + 3, H = ch.H;
        for (let gz = 0; gz < n; gz++) for (let gx = 0; gx < n; gx++) {
          const cellX = cx * 1000 + gx, cellZ = cz * 1000 + gz;
          const [x, z] = G.Prato.cellPos(cx, cz, gx, gz);
          const h = H[(Math.round((z - z0) / step) + 1) * S + Math.round((x - x0) / step) + 1];
          if (h < 2.3 || h > 26) continue;
          const gb = G.biomeAt(x, z), GB = G.BIOME;
          if (gb === GB.DESERTO || gb === GB.VULCANO || gb === GB.NEVE || (gb !== GB.MONTAGNA && h > 22)) continue;
          if (G.hash2(cellX, cellZ, 23) > 0.75 || G.nB(x * 0.03, z * 0.03) < -0.5) continue;
          if (riv(x, z, 0.8) || (poiNear.length && clr(x, z) === 2)) continue;
          const id = `${cx},${cz},g,${gx},${gz}`; if (removed.has(id)) continue;
          const flower = G.hash2(cellX, cellZ, 24) < 0.1;
          ch.resources.push({ type: 'grass', x, y: h, z, r: 0.45, hp: 1, height: 0.5, flower, id, kind: 'grass', entry: null, chunk: ch });
        }
      }
      // rive e letto dei fiumi: sassi, ciottoli, canne e felci
      if (hasRiv) {
        const FS = 2.1, fn = Math.floor(C / FS);
        for (let gz = 0; gz < fn; gz++) for (let gx = 0; gx < fn; gx++) {
          const cellX = cx * 1000 + gx + 150, cellZ = cz * 1000 + gz + 150;
          const x = x0 + (gx + G.hash2(cellX, cellZ, 92)) * FS, z = z0 + (gz + G.hash2(cellX, cellZ, 93)) * FS;
          const q = G.riverAt(x, z); if (!q || q.e > 3.2 || (q.L < 0.3 && q.e > 0)) continue;
          const e = q.e, f = q.f, w = q.w, fallN = q.R.falls.some((F) => { const p = q.R.p[F.i]; return Math.hypot(p.x - x, p.z - z) < 7; });
          const h = G.heightAt(x, z), a = G.hash2(cellX, cellZ, 94), v = G.hash2(cellX, cellZ, 95), ry = G.hash2(cellX, cellZ, 96) * 6.28, id = `${cx},${cz},f,${gx},${gz}`;
          if (h < -1.2) continue;
          // massi: ai lati, attorno alle cascate, qualcuno in mezzo alla corrente
          const mass = fallN ? 0.55 : e > -0.9 && e < 0.7 ? 0.24 : e <= -0.9 ? 0.07 : 0.05;
          if (a < mass && !(fallN && e < -w * 0.35)) {
            const s2 = (fallN ? 0.55 + v * 1.0 : 0.28 + v * v * 0.75), k = G.Rocce.entry(v < 0.6 ? 0 : 1, (G.hash2(cellX, cellZ, 97) * 6) | 0, x, z, s2, ry, { h, r: a / mass, wet: 1, sink: 0.12 }); add(k.kind, id, k.e, G.Rocce.res(k.kind, x, k.y, z, s2, ry, k.e.m));
          } else if (a > 0.62 && e < 1.4) add('pebbles' + ((v * 6) | 0), id, G.Rocce.pebble(x, z, v, 0.8 + v * 0.9, ry, 1));
          else if (G.coldAt(x, z) > 0.5) continue;
          else if (e > -0.35 && e < 0.8 && f < 0.2 && a > 0.3 && a < 0.52 && G.nB(x * 0.08 + 9, z * 0.08) > -0.05) add('reeds', id, { m: matrix(x, h - 0.05, z, ry, 0.55 + v * 0.45) }, { type: 'plant', sub: 'reed', x, y: h, z, r: 0.4, hp: 1, height: 1.2 });
          else if (e > 0.7 && a > 0.24 && a < 0.42 && h > 2) add('fern' + ((v * 3) | 0), id, { m: matrix(x, h - 0.05, z, ry, 0.7 + v * 0.6) }, { type: 'plant', sub: 'fern', x, y: h, z, r: 0.6, hp: 1, height: 0.7 });
        }
      }
      // sottobosco: felci, piante tropicali, funghi, canne, ciottoli
      const US = G.lowQ() ? 2.6 : 2.2; // sottobosco ricco
      const un = Math.floor(C / US);
      for (let gz = 0; gz < un; gz++) for (let gx = 0; gx < un; gx++) {
        const cellX = cx * 1000 + gx + 300, cellZ = cz * 1000 + gz + 300;
        const r = G.hash2(cellX, cellZ, 51);
        if (r > 0.5) continue;
        const x = x0 + (gx + G.hash2(cellX, cellZ, 52)) * US, z = z0 + (gz + G.hash2(cellX, cellZ, 53)) * US;
        if (clr(x, z) || riv(x, z, 0.6)) continue;
        const h = G.heightAt(x, z);
        if (h < 0.4 || h > 22) continue;
        const nrm = G.normalAt(x, z);
        const ry = G.hash2(cellX, cellZ, 54) * 6.28, v = G.hash2(cellX, cellZ, 55);
        const b0 = G.biomeAt(x, z), UB = G.BIOME;
        // per il sottobosco: 0 = tropicale (giungla/pluviale), 1 = temperato, 4 = deserto
        const b = b0 === UB.GIUNGLA || b0 === UB.PLUVIALE ? 0 : b0 === UB.DESERTO || b0 === UB.NEVE || b0 === UB.VULCANO ? 4 : 1;
        if (b0 === UB.MONTAGNA && h > 20) continue;
        const forest = Math.min(1, (G.nD(x * 0.012 + 50, z * 0.012) * 0.5 + 0.5) * (b0 === UB.PIANURA ? 0.55 : 1) + (b0 === UB.PLUVIALE ? 0.45 : 0));
        const id = `${cx},${cz},u,${gx},${gz}`;
        if (b === 4) { if (r < 0.05 && nrm[1] > 0.85) add('pebbles' + ((v * 6) | 0), id, G.Rocce.pebble(x, z, v, 0.7 + v * 0.7, ry)); continue; }
        if (h < 2.3 && h > 0.7 && b !== 0 && nrm[1] > 0.9 && G.nB(x * 0.05 + 9, z * 0.05) > 0.05 && r < 0.3) {
          add('reeds', id, { m: matrix(x, h - 0.05, z, ry, 0.8 + v * 0.5) }, { type: 'plant', sub: 'reed', x, y: h, z, r: 0.4, hp: 1, height: 1.5 });
        } else if (h < 2.2 && h > -0.4 && nrm[1] > 0.85 && r < 0.05) {
          add('pebbles' + ((v * 6) | 0), id, G.Rocce.pebble(x, z, v, 0.7 + v * 0.7, ry));
        } else if (h > 2.6 && nrm[1] > 0.82) {
          if (b === 0 && r < (b0 === UB.PLUVIALE ? 0.3 : 0.22)) add('trop' + ((v * 3) | 0), id, { m: matrix(x, h - 0.05, z, ry, 0.7 + G.hash2(cellX, cellZ, 56) * 0.6) }, { type: 'plant', sub: 'trop', x, y: h, z, r: 0.6, hp: 1, height: 1.2 });
          else if ((b !== 0 || b0 === UB.PLUVIALE) && forest > 0.3 && r < 0.3 * forest) add('fern' + ((v * 3) | 0), id, { m: matrix(x, h - 0.05, z, ry, 0.8 + G.hash2(cellX, cellZ, 56) * 0.7) }, { type: 'plant', sub: 'fern', x, y: h, z, r: 0.5, hp: 1, height: 0.7 });
          else if (W.scanned && !G.lowQ() && (b !== 0 || b0 === UB.PLUVIALE) && forest > 0.3 && r > 0.26 && r < 0.36) add('moss0', id, { m: matrix(x, h - 0.03, z, ry, 0.8 + G.hash2(cellX, cellZ, 56) * 0.6) });
          else if ((b !== 0 || b0 === UB.PLUVIALE) && forest > 0.45 && r > 0.44) add('mush' + ((v * 4) | 0), id, { m: matrix(x, h - 0.02, z, ry, 0.9 + G.hash2(cellX, cellZ, 56) * 0.6) }, { type: 'plant', sub: 'mush', x, y: h, z, r: 0.35, hp: 1, height: 0.25 });
        }
      }
      // legno: tronchi caduti e ceppi nei boschi, legni bianchi sulle spiagge
      const LS = 8.5; // più tronchi caduti, ceppi e legni
      for (let gz = 0; gz < C / LS; gz++) for (let gx = 0; gx < C / LS; gx++) {
        const cellX = cx * 100 + gx + 60, cellZ = cz * 100 + gz + 60;
        const r = G.hash2(cellX, cellZ, 61);
        const x = x0 + (gx + 0.2 + G.hash2(cellX, cellZ, 62) * 0.6) * LS, z = z0 + (gz + 0.2 + G.hash2(cellX, cellZ, 63) * 0.6) * LS;
        if (Math.hypot(x - 4, z - 6) < 9 || clr(x, z) || riv(x, z, 2)) continue;
        const h = G.heightAt(x, z), nrm = G.normalAt(x, z);
        if (nrm[1] < 0.9) continue;
        const ry = G.hash2(cellX, cellZ, 64) * 6.28, v = G.hash2(cellX, cellZ, 65);
        const id = `${cx},${cz},w,${gx},${gz}`;
        if (h > 0.3 && h < 1.8 && r < 0.22) {
          const k = (v * W.VAR.drift) | 0;
          add('drift' + k, id, { m: matrix(x, h - 0.06, z, ry, 0.9 + G.hash2(cellX, cellZ, 66) * 0.4) }, { type: 'wood', sub: 'drift', x, y: h, z, r: 0.9, hp: 1, height: 0.3 });
        } else if (W.scanned && G.biomeAt(x, z) === G.BIOME.DESERTO && h > 2 && r < 0.12) {
          add('drift0', id, { m: matrix(x, h - 0.05, z, ry, 0.8 + G.hash2(cellX, cellZ, 66) * 0.5) }, { type: 'wood', sub: 'drift', x, y: h, z, r: 0.9, hp: 1, height: 0.3 });
        } else if (h > 3 && h < 18 && [G.BIOME.FORESTA, G.BIOME.PLUVIALE, G.BIOME.MONTAGNA, G.BIOME.PIANURA].includes(G.biomeAt(x, z))) {
          const forest = G.nD(x * 0.012 + 50, z * 0.012) * 0.5 + 0.5;
          if (r > 0.45 * forest + 0.05) continue;
          if (W.scanned && v > 0.8) add('drift0', id, { m: matrix(x, h - 0.05, z, ry, 0.8 + G.hash2(cellX, cellZ, 66) * 0.5) }, { type: 'wood', sub: 'drift', x, y: h, z, r: 0.9, hp: 1, height: 0.3 });
          else if (v < 0.55) {
            const k = (G.hash2(cellX, cellZ, 67) * 3) | 0, L = W.logInfo[k];
            // controlla che il tronco poggi su terreno quasi piano
            const ex = Math.cos(ry) * L.L * 0.5, ez = -Math.sin(ry) * L.L * 0.5;
            const h1 = G.heightAt(x + ex, z + ez), h2 = G.heightAt(x - ex, z - ez);
            if (Math.abs(h1 - h2) > 0.7) continue;
            add('log' + k, id, { m: matrix(x, Math.min(h1, h2, h) - 0.12, z, ry, 1) }, { type: 'wood', sub: 'log', x, y: h, z, r: 0.9, hp: 4, height: 0.7 });
          } else add('stump' + ((G.hash2(cellX, cellZ, 67) * W.VAR.stump) | 0), id, { m: matrix(x, h - 0.05, z, ry, 0.9 + G.hash2(cellX, cellZ, 68) * 0.4) }, { type: 'wood', sub: 'stump', x, y: h, z, r: 0.5, hp: 3, height: 0.7 });
        }
      }
      // spiaggia: conchiglie e stelle marine
      const SS = 4;
      for (let gz = 0; gz < C / SS; gz++) for (let gx = 0; gx < C / SS; gx++) {
        const cellX = cx * 100 + gx + 77, cellZ = cz * 100 + gz + 77;
        if (G.hash2(cellX, cellZ, 31) > 0.1) continue;
        const x = x0 + (gx + G.hash2(cellX, cellZ, 32)) * SS, z = z0 + (gz + G.hash2(cellX, cellZ, 33)) * SS;
        const h = G.heightAt(x, z);
        if (h < -0.6 || h > 2.0 || riv(x, z, 1.5)) continue;
        const star = G.hash2(cellX, cellZ, 34) < 0.4;
        const col = star ? [[1, 0.45, 0.2], [0.95, 0.3, 0.35], [0.9, 0.6, 0.25]][(G.hash2(cellX, cellZ, 35) * 3) | 0] : [1, 0.85 + G.hash2(cellX, cellZ, 36) * 0.15, 0.8];
        add(star ? 'starfish' : 'seashell', `${cx},${cz},s,${gx},${gz}`, { m: matrix(x, h, z, G.hash2(cellX, cellZ, 37) * 6.28, 0.8 + G.hash2(cellX, cellZ, 38) * 0.5), c: col }, { type: 'shell', x, y: h, z, r: 0.35, hp: 1, height: 0.2 });
      }
    }
    // fondale: coralli, alghe, posidonia
    if (ch.minH < -1) {
      const CS = 1.9;
      const n = Math.floor(C / CS);
      for (let gz = 0; gz < n; gz++) for (let gx = 0; gx < n; gx++) {
        const cellX = cx * 1000 + gx + 500, cellZ = cz * 1000 + gz + 500;
        const x = x0 + (gx + G.hash2(cellX, cellZ, 41)) * CS, z = z0 + (gz + G.hash2(cellX, cellZ, 42)) * CS;
        const h = G.heightAt(x, z);
        if (h > -1.0) continue;
        const r = G.hash2(cellX, cellZ, 43);
        const ry = G.hash2(cellX, cellZ, 44) * 6.28;
        const reef = G.reefAt(x, z);
        if (h > -16 && h < -1.3 && r < reef * 0.75) {
          const t = G.hash2(cellX, cellZ, 45);
          const kind = t < 0.3 ? 'cbranch' + ((t * 10) | 0) % 3 : t < 0.5 ? 'cbrain' + ((t * 10) | 0) % 2 : t < 0.68 ? 'ctube' + ((t * 10) | 0) % 2 : t < 0.88 ? 'cfan' + ((t * 10) | 0) % 2 : 'anemone';
          const col = CORAL_COLS[(G.hash2(cellX, cellZ, 46) * CORAL_COLS.length) | 0];
          let s = 0.6 + G.hash2(cellX, cellZ, 47) * 1.1; if (kind.startsWith('cbrain')) s *= 0.9;
          const nrm = G.normalAt(x, z);
          add(kind, `${cx},${cz},c,${gx},${gz}`, { m: matrix(x, h - 0.05, z, ry, s, kind.startsWith('cfan') ? null : _n.set(nrm[0], nrm[1] + 1, nrm[2]).normalize()), c: col });
        } else if (h < -5 && h > -32 && r > 0.96 - G.smooth(-8, -20, h) * 0.06) {
          const tall = h < -11;
          const kh = tall ? 10 : 6, ks = Math.min(0.8 + G.hash2(cellX, cellZ, 48) * 0.5, (-h - 1.8) / kh);
          if (ks > 0.3) add(tall ? 'kelp1' : 'kelp0', `${cx},${cz},k,${gx},${gz}`, { m: matrix(x, h - 0.1, z, ry, ks) });
        } else if (h > -9 && r > 0.55 && r < 0.55 + (1 - reef) * 0.25) {
          add('seagrass', `${cx},${cz},q,${gx},${gz}`, { m: matrix(x, h - 0.05, z, ry, 0.7 + G.hash2(cellX, cellZ, 49) * 0.6) });
        }
      }
    }
  }

  /* ---------------- GESTIONE CHUNK ---------------- */
  W.key = (cx, cz) => cx + ',' + cz;
  // generazione a tappe: W.update ne fa un pezzo per fotogramma (niente scatti quando ci si sposta)
  function* genSteps(cx, cz) {
    const t = yield* buildTerrain(cx, cz);
    const ch = { cx, cz, key: W.key(cx, cz), mesh: t.mesh, minH: t.minH, maxH: t.maxH, H: t.H, N: t.N, bio: t.bio, bio2: t.bio2, data: {}, resources: [], entities: [] };
    yield* populate(ch); yield;
    t.mesh.userData.box = new THREE.Box3(new THREE.Vector3(cx * G.CHUNK, t.minH - 1, cz * G.CHUNK), new THREE.Vector3((cx + 1) * G.CHUNK, t.maxH + 1, (cz + 1) * G.CHUNK)); W.terrainGroup.add(t.mesh);
    if (G.Features) G.Features.chunk(ch);
    for (const k in ch.data) W.markDirty(k, cx, cz);
    W.chunks.set(ch.key, ch); W._teN = -1;
    if (G.Entities) G.Entities.spawnForChunk(ch);
    return ch;
  }
  W.generate = function (cx, cz) { const it = genSteps(cx, cz); let q; do q = it.next(); while (!q.done); return q.value; };
  let genJob = null; // blocco in preparazione
  W.unload = function (ch) {
    W.terrainGroup.remove(ch.mesh); ch.mesh.geometry.setIndex(null); ch.mesh.geometry.dispose(); // l'indice è condiviso: non va buttato
    if (G.Features) G.Features.unchunk(ch);
    for (const k in ch.data) W.markDirty(k, ch.cx, ch.cz);
    if (G.Entities) G.Entities.despawnChunk(ch);
    W.chunks.delete(ch.key);
  };
  // riempie le istanze di una cella (lista di voci)
  function fillCell(k, cellKey, list, level) {
    const n = list.length;
    let c = k.cells.get(cellKey);
    if (!n) { if (c) dropCell(k, cellKey); return; }
    c = cellMeshes(k, cellKey, level);
    if (n > c.cap) {
      c.cap = Math.ceil(n * 1.4) + 16;
      for (const im of c.meshes) {
        im.dispose();
        im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(c.cap * 16), 16);
        if (im.instanceColor) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c.cap * 3), 3);
      }
    }
    // sfera stretta attorno agli oggetti veri della cella: se sono dietro di te non si disegnano
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, sm = 0; for (let i = 0; i < n; i++) { const m = list[i].m, s = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6])); if (m[12] < x0) x0 = m[12]; if (m[12] > x1) x1 = m[12]; if (m[13] < y0) y0 = m[13]; if (m[13] > y1) y1 = m[13]; if (m[14] < z0) z0 = m[14]; if (m[14] > z1) z1 = m[14]; if (s > sm) sm = s; }
    const rr = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + sm * (k.raggio || (k.raggio = Math.max(...k.parts.flatMap((p) => [p.geo, p.lod, p.lodLow, p.lod2, p.sh]).filter(Boolean).map((g) => { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.center.length() + g.boundingSphere.radius; })))) + 1;
    for (const im of c.meshes) for (const g of [im.geometry, im.userData.shG]) if (g) { g.boundingSphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.boundingSphere.radius = rr; }
    { const r = rr - Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; for (const im of c.meshes) { const b = im.userData.box || (im.userData.box = new THREE.Box3()); b.min.set(x0 - r, y0 - r, z0 - r); b.max.set(x1 + r, y1 + r, z1 + r); } }
    for (const im of c.meshes) {
      const arr = im.instanceMatrix.array, carr = im.instanceColor ? im.instanceColor.array : null;
      for (let i = 0; i < n; i++) { const e = list[i]; arr.set(e.m, i * 16); if (carr) { const cc = e.c || [1, 1, 1]; carr[i * 3] = cc[0]; carr[i * 3 + 1] = cc[1]; carr[i * 3 + 2] = cc[2]; } }
      im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
  const RK = (e) => (20 + e.s * 26) * G.LOD.k; // da qui una roccia di grandezza s usa il modello minimo
  // oggetti vicini al giocatore in pieno dettaglio, gli altri semplificati
  function rebuildSplit(k, cellKey, chunks) {
    const near = [], far = [], px = W.px || 0, pz = W.pz || 0, nd = k.opts.nearOnly || W.NEAR_D, nd2 = nd * nd;
    // nearOnly: oltre quella distanza l'oggetto non si disegna affatto (muschio: migliaia di triangoli l'uno)
    const farLevel = k.opts.nearOnly ? 1 : wantLod(k, cellKey);
    const on = G.LOD.on();
    if (k.opts.nd) { // tre livelli scelti da ogni oggetto secondo distanza e grandezza
      const mid = [], K = G.LOD.k, a = k.opts.nd[0] * K, b = (k.opts.nd[1] || 1e9) * K, mx = k.opts.nearOnly || 1e9;
      for (const ch of chunks) for (const e of ch.data[k.key]) { const d = Math.hypot(e.m[12] - px, e.m[14] - pz); if (d > mx && (on || k.opts.nearOnly)) continue; if (!on) { (k.opts.old && d > nd ? mid : near).push(e); continue; } const q = e.s || 1; (d < a * q ? near : d < b * q ? mid : far).push(e); }
      fillCell(k, cellKey + 'n', near, 0); fillCell(k, cellKey + 'm', mid, 1); fillCell(k, cellKey, far, 2); return;
    }
    const FR = on && k.opts.far1 ? k.opts.far1 : k.opts.far;
    if (k.opts.fade) { // rocce: attorno alla distanza di cambio si disegnano entrambi i modelli e lo shader li sfuma
      if (farLevel === 2) { for (const key of FR) for (const ch of cellChunks(W.kinds[key], cellKey)) for (const e of ch.data[key]) if (e.s > 0.75) far.push(e); }
      else for (const ch of chunks) for (const e of ch.data[k.key]) { // più è piccola, più da vicino passa al modello semplice; i sassolini lontani non si disegnano
        const d = Math.hypot(e.m[12] - px, e.m[14] - pz), q = nd * 0.8 * Math.min(1.25, 0.22 + e.s * 0.55); if (d < q + 6) near.push(e); if (d > q - 6 && (e.s > 0.45 || d < 60) && !(on && d > RK(e))) far.push(e); }
      // LOD: le rocce piccole passano al modello minimo già da vicino, unite in due sagome per famiglia
      { const mini = []; if (on && farLevel !== 2) for (const key of FR) for (const ch of cellChunks(W.kinds[key], cellKey)) for (const e of ch.data[key]) { const d = Math.hypot(e.m[12] - px, e.m[14] - pz); if (d > RK(e) && (e.s > 0.45 || d < 60)) mini.push(e); } fillCell(k, cellKey + 'm', mini, 2); }
      fillCell(k, cellKey + 'n', near, 0); fillCell(k, cellKey, far, farLevel); return;
    }
    if (k.opts.far && on) { // alberi lontani: due sagome per specie invece di quattro, sei (meno chiamate alla scheda video)
      if (farLevel === 2) { for (const key of k.opts.far) for (const ch of cellChunks(W.kinds[key], cellKey)) for (const e of ch.data[key]) far.push(e); fillCell(k, cellKey + 'n', near, 0); fillCell(k, cellKey, far, 2); return; }
    }
    for (const ch of chunks) for (const e of ch.data[k.key]) {
      const dx = e.m[12] - px, dz = e.m[14] - pz;
      if (farLevel === 1 && dx * dx + dz * dz < nd2) near.push(e); else far.push(e);
    }
    fillCell(k, cellKey + 'n', near, 0);
    fillCell(k, cellKey, k.opts.nearOnly ? [] : far, farLevel);
  }
  function cellChunks(k, cellKey) {
    const [ix, iz] = cellKey.split(':').map(Number), l = [];
    for (let dz = 0; dz < CELLC; dz++) for (let dx = 0; dx < CELLC; dx++) { const ch = W.chunks.get(W.key(ix * CELLC + dx, iz * CELLC + dz)); if (ch && ch.data[k.key] && ch.data[k.key].length && (!k.near || (Math.abs(ch.cx - W.pcx) <= k.near && Math.abs(ch.cz - W.pcz) <= k.near))) l.push(ch); }
    return l;
  }
  W.rebuild = function () {
    for (const dk of [...W.dirty]) { const i = dk.indexOf('|'), k = W.kinds[dk.slice(0, i)]; if (k && k.opts.sib) W.dirty.add(k.opts.sib + dk.slice(i)); if (k && k.opts.sib1) W.dirty.add(k.opts.sib1 + dk.slice(i)); }
    for (const dk of W.dirty) {
      const [key, cellKey] = dk.split('|');
      const k = W.kinds[key]; if (!k) continue;
      const [ix, iz] = cellKey.split(':').map(Number);
      const inR = (ch) => !k.near || (Math.abs(ch.cx - W.pcx) <= k.near && Math.abs(ch.cz - W.pcz) <= k.near);
      const chunks = [];
      for (let dz = 0; dz < CELLC; dz++) for (let dx = 0; dx < CELLC; dx++) {
        const ch = W.chunks.get(W.key(ix * CELLC + dx, iz * CELLC + dz));
        if (ch && ch.data[key] && ch.data[key].length && inR(ch)) chunks.push(ch);
      }
      if (k.split) { rebuildSplit(k, cellKey, chunks); continue; }
      const list = []; for (const ch of chunks) for (const e of ch.data[key]) list.push(e);
      fillCell(k, cellKey, list, wantLod(k, cellKey));
    }
    W.dirty.clear();
  };
  // svuota tutte le istanze (cambio mondo)
  W.clearAll = function () {
    genJob = null;
    for (const k of Object.values(W.kinds)) for (const ck of [...k.cells.keys()]) dropCell(k, ck);
  };
  W.update = function (px, pz, budgetMs) {
    const R = W.settings.view;
    const pcx = Math.floor(px / G.CHUNK), pcz = Math.floor(pz / G.CHUNK);
    W.px = px; W.pz = pz;
    // ogni ~16 m ricontrolla quali celle devono passare al modello semplificato (o tornare dettagliate)
    const lx = Math.round(px / 16), lz = Math.round(pz / 16);
    if (lx !== W._lodX || lz !== W._lodZ) {
      W._lodX = lx; W._lodZ = lz;
      for (const k of Object.values(W.kinds)) if ((k.hasLod || k.split) && !k.opts.nd) for (const [ck, c] of k.cells) if (!/[nm]$/.test(ck) && c.lod !== wantLod(k, ck)) { W.dirty.add(k.key + '|' + ck); if (k.opts.far) for (const o of k.opts.far) W.dirty.add(o + '|' + ck); }
    }
    // gli oggetti "split" vicini si riassegnano ogni pochi metri
    if (W.NEAR_D === undefined) W.quality();
    const sx = Math.round(px / 5), sz = Math.round(pz / 5);
    if (sx !== W._spX || sz !== W._spZ) {
      W._spX = sx; W._spZ = sz;
      for (const k of Object.values(W.kinds)) if (k.split) for (const ck of k.cells.keys()) { const base = ck.replace(/[nm]$/, ''); if (ck.endsWith('n') || cellDist(base) < (k.opts.nd && G.LOD.on() ? Math.min(k.opts.nearOnly || 1e9, k.opts.nd[1] * G.LOD.k * 1.3) : k.opts.nearOnly || W.NEAR_D * (k.opts.fade && G.LOD.on() ? 2.6 : 1)) + 12) W.dirty.add(k.key + '|' + base); }
      for (const ch of W.chunks.values()) { const d = Math.hypot(Math.max(ch.cx * G.CHUNK - px, 0, px - (ch.cx + 1) * G.CHUNK), Math.max(ch.cz * G.CHUNK - pz, 0, pz - (ch.cz + 1) * G.CHUNK)); if (d < 100) for (const key in ch.data) { const k = W.kinds[key]; if (k && k.opts.nearOnly && d < k.opts.nearOnly + 8) W.markDirty(key, ch.cx, ch.cz); } }
    }
    if (pcx !== W.pcx || pcz !== W.pcz) {
      W.pcx = pcx; W.pcz = pcz;
      for (const ch of W.chunks.values()) for (const key in ch.data) if (W.kinds[key] && W.kinds[key].near && Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz)) <= W.kinds[key].near + 2) W.markDirty(key, ch.cx, ch.cz);
    }
    // terreno lontano con meno triangoli
    if (lx !== W._teX || lz !== W._teZ || W._teN !== W.chunks.size) { W._teX = lx; W._teZ = lz; W._teN = W.chunks.size; for (const ch of W.chunks.values()) { const w = terrainIndex(ch.N, terrLod(chDist(ch, px, pz))); if (ch.mesh.geometry.index !== w) ch.mesh.geometry.setIndex(w); } }
    // scarica i lontani
    for (const ch of [...W.chunks.values()]) if (Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz)) > R + 1) W.unload(ch);
    // genera i mancanti più vicini
    const need = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const k = W.key(pcx + dx, pcz + dz);
      if (!W.chunks.has(k)) need.push([dx * dx + dz * dz, pcx + dx, pcz + dz]);
    }
    need.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now();
    let made = 0;
    if (genJob && (genJob.seed !== G.seed || W.chunks.has(genJob.k) || Math.max(Math.abs(genJob.x - pcx), Math.abs(genJob.z - pcz)) > R || genJob.N !== W.res())) genJob = null;
    if (genJob && need.length && need[0][0] < 3 && need[0][1] + ',' + need[0][2] !== genJob.k) genJob = null; // serve prima quello sotto i piedi
    const B = need.length && need[0][0] < 3 ? Math.max(budgetMs, 12) : budgetMs;
    for (const n of need) {
      const j = genJob || { k: W.key(n[1], n[2]), x: n[1], z: n[2], seed: G.seed, N: W.res(), it: genSteps(n[1], n[2]) }; genJob = null;
      if (W.chunks.has(W.key(n[1], n[2])) ) continue;
      let q; do q = j.it.next(); while (!q.done && performance.now() - t0 < B);
      if (!q.done) { genJob = j; break; }
      made++; if (performance.now() - t0 > B) break;
    }
    if (W.dirty.size) W.rebuild();
    return need.length - made;
  };

  /* ---------------- QUERY ---------------- */
  W.nearby = function (x, z, r, fn) {
    const c0x = Math.floor((x - r) / G.CHUNK), c1x = Math.floor((x + r) / G.CHUNK), c0z = Math.floor((z - r) / G.CHUNK), c1z = Math.floor((z + r) / G.CHUNK);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      const ch = W.chunks.get(W.key(cx, cz)); if (!ch) continue;
      for (const res of ch.resources) { const dx = res.x - x, dz = res.z - z; if (dx * dx + dz * dz < (r + res.r) * (r + res.r)) fn(res); }
    }
  };
  // raggio contro cilindri delle risorse
  W.raycastResources = function (o, d, maxDist, pad) {
    let best = null, bestT = maxDist; pad = pad || 0;
    W.nearby(o.x, o.z, maxDist + 1, (res) => {
      const ox = o.x - res.x, oz = o.z - res.z, rr = res.r + pad;
      const a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - rr * rr;
      let t;
      if (c < 0) t = 0; else { if (a < 1e-6) return; const disc = b * b - 4 * a * c; if (disc < 0) return; t = (-b - Math.sqrt(disc)) / (2 * a); }
      if (t < 0 || t > bestT) return;
      const y = o.y + d.y * t;
      if (y < res.y - 0.4 - pad || y > res.y + res.height + pad) return;
      bestT = t; best = res;
    });
    return best ? { res: best, t: bestT } : null;
  };
  W.removeResource = function (res, remote) {
    G.state.removed.add(res.id);
    if (!remote && G.Net && G.Net.on) G.Net.send({ t: 'rm', id: res.id });
    const ch = res.chunk, arr = ch.data[res.kind];
    const i = arr ? arr.indexOf(res.entry) : -1; if (i >= 0) arr.splice(i, 1);
    const j = ch.resources.indexOf(res); if (j >= 0) ch.resources.splice(j, 1);
    if (res.kind === 'grass') { if (G.Prato) G.Prato.mow(ch, res.id); return; }
    W.markDirty(res.kind, ch.cx, ch.cz);
  };
  // collisione orizzontale col giocatore (cerchi)
  W.collideCircle = function (p, rad) {
    W.nearby(p.x, p.z, rad + 1, (res) => {
      if (!res.solid) return;
      if (res.rk) { G.Rocce.collide(res, p, rad); return; } // le rocce hanno la loro forma vera
      if (p.y > res.y + res.height || p.y + 1.8 < res.y - 0.5) return;
      const dx = p.x - res.x, dz = p.z - res.z, d = Math.hypot(dx, dz), min = rad + res.r;
      if (d < min && d > 1e-4) { p.x = res.x + (dx / d) * min; p.z = res.z + (dz / d) * min; }
    });
  };
})();
