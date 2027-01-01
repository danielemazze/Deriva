'use strict';
/* ==========================================================
   Prova delle prestazioni (Impostazioni, Grafica, oppure /confronto).
   Fotogrammi fatti di fila, senza il limite dello schermo:
   1) FPS di adesso e dell'ultima prova fatta con un'altra versione;
   2) quanto lavora il processore e quanto la scheda video, passo per passo;
   3) quanto tempo si guadagna togliendo una cosa alla volta.
   Il risultato si copia con un tasto.
   ========================================================== */
(function () {
  const G = globalThis.G, PV = (G.Prova = {});
  const med = (a) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; }, next = (t) => new Promise((r) => setTimeout(r, t || 0));
  const TIT = () => `Prova delle prestazioni · Deriva ${G.VERSION}${window.deriva ? ' per Windows' : ' nel browser'}`;
  const NOMI = { ombre: 'ombre', scene: 'scena', water: 'acqua', luce: 'luce', post: 'colore', fxaa: 'bordi', mosso: 'movimento', fsr: 'nitidezza' };
  // cronometro della scheda video: un tempo per ogni passo
  function crono() {
    const gl = G.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null;
    const pend = [], sum = {}; let cur = null, n = 0;
    const fine = (k) => { if (!cur) return; gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push([k, cur]); cur = null; }, via = () => { cur = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, cur); };
    G.gpuT = (k) => { if (k === null) { fine('x'); n++; via(); } else { fine(k); via(); } };
    return { stop() { fine('x'); G.gpuT = null; }, async read() {
      for (let t = 0; t < 60 && pend.length; t++) { while (pend.length && gl.getQueryParameter(pend[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [k, q] = pend.shift(); sum[k] = (sum[k] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } if (pend.length) await next(16); }
      if (pend.length || gl.getParameter(ext.GPU_DISJOINT_EXT)) return null; delete sum.x; for (const k in sum) sum[k] /= n; return sum; } };
  }
  PV.run = async function (rounds, per) {
    rounds = rounds || 3; per = per || 30; const S = G.settings, L = G.LOD, P = G.Player, pos = P.pos.clone(), yaw = P.yaw, pit = P.pitch, dyn = S.dynres, px = S.pixel, keep = () => { P.pos.copy(pos); if (P.vel) P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pit; };
    let hid = [], lista = null; const back = () => { for (const o of hid) o.visible = true; hid = []; }, hide = (o) => { if (o && o.visible) { o.visible = false; hid.push(o); } };
    const senza = (f) => ({ su() { lista = f; }, giu() { lista = null; } });
    G.preRender = () => { if (lista) lista(); };
    const celle = (f) => { for (const k in G.World.kinds) for (const c of G.World.kinds[k].cells.values()) for (const m of c.meshes) hide(m); };
    const C = [
      { k: 'ora', su() {}, giu() {} },
      { k: 'pixel', su() { S.pixel = px * 0.7071; G.resize(); }, giu() { S.pixel = px; G.resize(); } },
      Object.assign({ k: 'prato' }, senza(() => { for (const m of G.Prato.meshes()) hide(m); })),
      Object.assign({ k: 'piante' }, senza(celle)),
      Object.assign({ k: 'terreno' }, senza(() => hide(G.World.terrainGroup))),
      Object.assign({ k: 'vivi' }, senza(() => { for (const a of G.Entities.list) hide(a.root); })),
    ];
    const T = C.map(() => []), fr = (n) => { const t0 = performance.now(); for (let i = 0; i < n; i++) { G.frame(performance.now(), 1 / 60); back(); } L.wait(); return performance.now() - t0; };
    S.dynres = false; L.busy = true; G.resize(); let cpu = [], logica = [], gpu = null, conta = null;
    try {
      for (let r = 0; r < rounds; r++) for (let q = 0; q < C.length; q++) { const i = (q * 5 + r * 2) % C.length; C[i].su(); try { keep(); fr(13); await next(); for (let b = 0; b < per; b += 10) { keep(); T[i].push(fr(10) / 10); await next(); } } finally { C[i].giu(); } }
      keep(); fr(13); conta = L.count();
      for (let i = 0; i < 24; i++) { keep(); L.wait(); const t0 = performance.now(); let t1 = t0; G.preRender = () => { t1 = performance.now(); }; G.frame(performance.now(), 1 / 60); cpu.push(performance.now() - t0); logica.push(t1 - t0); if (i % 6 === 5) await next(); } G.preRender = null;
      const q = crono(); if (q) { for (let i = 0; i < 24; i++) { keep(); G.frame(performance.now(), 1 / 60); if (i % 6 === 5) await next(8); } q.stop(); L.wait(); gpu = await q.read(); }
    } finally { G.gpuT = null; G.preRender = null; back(); S.pixel = px; S.dynres = dyn; G.resize(); keep(); L.busy = false; }
    const ms = {}; C.forEach((c, i) => (ms[c.k] = med(T[i]))); const mid = (l) => l.reduce((a, b) => a + b, 0) / l.length; cpu = mid(cpu); logica = mid(logica);
    return { ms, cpu, logica, gpu, tri: conta[0], calls: conta[1], w: G.rtSize[0], h: G.rtSize[1] };
  };
  PV.righe = function (r) {
    const d = (v, n) => v.toFixed(n === undefined ? 1 : n).replace('.', ','), S = G.settings, lab = (G.PRESETS[S.preset] || { label: 'personalizzata' }).label, f = (k) => Math.round(1000 / r.ms[k]), g = (k) => `${d(Math.max(0, r.ms.ora - r.ms[k]))} ms`;
    const L = [`Adesso: ${f('ora')} FPS (${d(r.ms.ora)} ms)`, `Processore: ${d(r.cpu)} ms (gioco ${d(r.logica)}, disegno ${d(Math.max(0, r.cpu - r.logica))})`];
    { const u = G.store.get('deriva_prova'); if (u && u.v !== G.VERSION && u.p === S.preset) L[0] += ` · ultima prova con la ${u.v}: ${Math.round(1000 / u.ms)} FPS`; if (r.salva) G.store.set('deriva_prova', { v: G.VERSION, ms: r.ms.ora, p: S.preset }); };
    if (r.gpu) { const t = Object.values(r.gpu).reduce((a, b) => a + b, 0); L[1] += ` · scheda video: ${d(t)} ms`; L.push('Scheda video: ' + Object.entries(r.gpu).filter((e) => e[1] >= 0.05).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${NOMI[k] || k} ${d(v)}`).join(', ')); } else L[1] += ' · tempi della scheda video non disponibili';
    L.push(`Quanto si risparmia: metà dei pixel ${g('pixel')}, senza piante e rocce ${g('piante')}, senza prato ${g('prato')}, senza terreno ${g('terreno')}, senza animali ${g('vivi')}`, `${d(r.tri / 1e6, 2)} milioni di triangoli · ${Math.round(r.calls)} disegni · qualità ${lab}, ${r.w}×${r.h}, ${G.gpuName || 'scheda sconosciuta'}`);
    return L;
  };
  PV.test = async function () {
    if (G.LOD.busy || !G.started) return; G.UI.hideMenu(); const was = G.pauseLoop; G.pauseLoop = true; let el = document.getElementById('lodres'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'lodres'; el.style.cssText = 'position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:80;box-sizing:border-box;width:min(92vw,520px);max-height:76vh;overflow:auto;padding:18px 22px;border-radius:14px;background:rgba(10,20,24,.92);color:#f2ead8;font:500 16px/1.5 Signika,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)'; el.textContent = 'Deriva ' + G.VERSION + ' · prova in corso, circa 20 secondi: non muoverti. Alcune cose spariscono per un momento, è normale.'; document.body.appendChild(el);
    await next(120); let r = null; try { r = await PV.run(); } catch (e) { console.error(e); } G.pauseLoop = was;
    if (!r) { el.remove(); G.UI.toast('La prova non è riuscita: riprova da un altro punto', 'warn'); return; }
    r.salva = true; const righe = PV.righe(r); el.innerHTML = `<b style="font-size:19px">${TIT()}</b>`; for (const t of righe) { const p = document.createElement('div'); p.style.marginTop = '7px'; p.textContent = t; el.appendChild(p); }
    const note = document.createElement('small'); note.style.cssText = 'display:block;margin:10px 0 12px;opacity:.75'; note.textContent = 'FPS possibili del computer, senza il limite dello schermo: nel gioco il contatore può fermarsi a 60.'; el.appendChild(note);
    const b = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.style.cssText = 'margin-right:10px;padding:8px 16px;border:0;border-radius:9px;background:#3da3a1;color:#08181a;font:600 15px Signika,sans-serif;cursor:pointer'; x.onclick = f; el.appendChild(x); return x; };
    const c = b('Copia', () => { navigator.clipboard.writeText(TIT() + '\n' + righe.join('\n')).then(() => (c.textContent = 'Copiato')).catch(() => {}); }); b('Chiudi', () => { el.remove(); if (G.requestLock && !G.isTouch) G.requestLock(); }); if (document.exitPointerLock) document.exitPointerLock();
    return r;
  };
})();
