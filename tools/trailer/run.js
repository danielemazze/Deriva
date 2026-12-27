// uso: node run.js prova.js [cartella] [preset] [porta]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [,, test, dir = '/home/claude/deriva', preset = 'media', port = '8801'] = process.argv;
const MT = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let p = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MT[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(+port);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
  const p = await b.newPage({ viewport: { width: +(process.env.W||1280), height: +(process.env.H||720) } }); p.setDefaultTimeout(1500000);
  const errs = []; p.on('pageerror', (e) => { errs.push(e.message); console.log('ERR', (e.stack || e.message).slice(0, 600)); });
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall|404|Failed to load/.test(m.text())) console.log('CON', m.text().slice(0, 1500)); });
  const t0 = Date.now(); const lg = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
  await p.addInitScript(`localStorage.setItem('deriva_settings', JSON.stringify(Object.assign({ gpuChecked: true, preset: '${preset}', basePreset: '${preset}', dynres: false, hints: false, volume: 0, shaders: ${process.env.SH === '1'}, newsSeen: 'x' }, ${JSON.stringify(process.env.SET || '{}')} ? JSON.parse(${JSON.stringify(process.env.SET || '{}')}) : {})));`);
  await p.goto(`http://localhost:${port}/`); 
  await p.waitForFunction(() => window.G && G.ready, null, { timeout: 900000, polling: 1000 }); lg('pronto');
  await p.evaluate((pr) => { G.pauseLoop = true; Object.assign(G.settings, G.PRESETS[pr], { preset: pr, basePreset: pr }); }, preset);
  await p.evaluate(fs.readFileSync(path.join(__dirname, 'help.js'), 'utf8'));
  const shot = async (n) => { const u = await p.evaluate(() => { G.UI.hideMenu(); G.noRender = false; G.frame(performance.now(), 0.02); G.frame(performance.now(), 0.02); return G.renderer.domElement.toDataURL('image/jpeg', 0.92); }); fs.writeFileSync(path.join(__dirname, n + '.jpg'), Buffer.from(u.split(',')[1], 'base64')); lg('foto', n); };
  try { await eval('(async()=>{' + fs.readFileSync(test, 'utf8') + '})()'); } catch (e) { console.log('FALLITO', e.message.slice(0, 1500)); }
  lg('fine', errs.length, 'errori'); await b.close(); process.exit(0);
})();
