/* Foto degli utensili e dei raccolti per l'inventario: da eseguire nella pagina del gioco avviato
   (qualità Alta o Ultra). Restituisce { id: dataURL PNG 160×160 trasparente } per tutti gli id di G.FOTO;
   i file vanno in assets/icone/<id>.png. Da rifare se cambiano i modelli in js/tools.js o js/campi.js. */
(() => {
  const S = 160, K = 3, W = S * K, R = G.renderer, out = {}, ac = R.autoClear, rt = new THREE.WebGLRenderTarget(W, W, { samples: 4, encoding: THREE.sRGBEncoding });
  const col = new THREE.Color(), al = R.getClearAlpha(); R.getClearColor(col); const cv = document.createElement('canvas'), big = document.createElement('canvas'); cv.width = cv.height = S; big.width = big.height = W;
  for (const id of G.FOTO) {
    const sc = new THREE.Scene(), d = new THREE.DirectionalLight(0xfff1de, 2.7), f = new THREE.DirectionalLight(0xbfd8ff, 0.8); d.position.set(-2, 3, 3); f.position.set(3, 0.5, 1); sc.add(d, f, new THREE.HemisphereLight(0xcfe0f0, 0x77664e, 0.95));
    const crop = G.Campi.has(id), g = crop ? G.Campi.mesh(id) : G.Tools.build(id), h = new THREE.Group(), q = new THREE.Group(); G.Tools.shiny.forEach((m) => { m.envMapIntensity = m.userData.env; });
    if (crop) { d.intensity = 1.9; f.intensity = 0.5; } h.add(g); if (crop) h.rotation.set(id === 'zuppa' || /^semi/.test(id) ? 0.75 : 0.3, 0.4, 0); else h.rotation.set(0.1, /^(spada|sciabola)/.test(id) ? 0.35 : /^pala/.test(id) ? -0.35 : /coltello/.test(id) ? -0.4 : /^lancia/.test(id) ? -0.3 : /^zappa/.test(id) ? -1.45 : -1.9, 0);
    q.add(h); q.rotation.z = crop ? (/^(grano|mais|carota)/.test(id) ? -0.6 : 0) : /coltello/.test(id) ? -0.95 : -0.72; sc.add(q); sc.updateMatrixWorld(true);
    const b = new THREE.Box3(), v = new THREE.Vector3(); g.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); } });
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y) * 0.53, cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, 10); cam.position.set(c.x, c.y, c.z + 4);
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.autoClear = true; R.clear(); R.render(sc, cam);
    const px = new Uint8Array(W * W * 4); R.readRenderTargetPixels(rt, 0, 0, W, W, px); const x = big.getContext('2d'), im = x.createImageData(W, W);
    for (let y = 0; y < W; y++) im.data.set(px.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4); for (let i = 0; i < im.data.length; i += 4) { const a = im.data[i + 3]; if (a && a < 255) for (let e = 0; e < 3; e++) im.data[i + e] = Math.min(255, im.data[i + e] * 255 / a); }
    x.putImageData(im, 0, 0); const y = cv.getContext('2d'); y.clearRect(0, 0, S, S); y.shadowColor = 'rgba(0,0,0,.45)'; y.shadowBlur = 5; y.shadowOffsetY = 3; y.imageSmoothingQuality = 'high'; y.drawImage(big, 0, 0, S, S); out[id] = cv.toDataURL('image/png');
  }
  R.setRenderTarget(null); R.setClearColor(col, al); R.autoClear = ac; rt.dispose(); return out;
})()
