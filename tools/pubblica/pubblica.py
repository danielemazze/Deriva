#!/usr/bin/env python3
"""Prepara una versione di Deriva. Uso: python3 tools/pubblica/pubblica.py [cartella del sito]
Legge novita.json (testi e foto della versione) e G.VERSION / G.ROADMAP da js/core.js, poi:
  - tools/rilascio/package.json, version.json, roadmap.json, manifest.json
  - sito (repository DerivaWeb): scheda in evoluzione.html, numeri di versione, foto di copertina
  - PDF del diario: copertina ed elenco rifatti, pagina nuova davanti alle vecchie
Dopo: commit e push su main (version.json fa partire la release per Windows)."""
import json, re, os, sys, hashlib, shutil, html, base64, subprocess
Q = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(os.path.dirname(Q)); os.chdir(R)
N = json.load(open(Q + '/novita.json')); V = N['v']; E = html.escape
core = open('js/core.js').read()
assert "G.VERSION = '%s'" % V in core and "G.NEWS = { v: '%s'" % V in core, 'core.js non ha la versione ' + V
p = json.load(open('tools/rilascio/package.json')); p['version'] = V if V.count('.') == 2 else V + '.0'
json.dump(p, open('tools/rilascio/package.json', 'w'), indent=2, ensure_ascii=False); open('tools/rilascio/package.json', 'a').write('\n')
news = json.loads(subprocess.check_output(['node', '-e', "globalThis.window=globalThis;try{require('./js/core.js')}catch(e){};process.stdout.write(JSON.stringify({n:G.NEWS.items.map(i=>i[1]),r:G.ROADMAP}))"]))
json.dump({'v': V, 'name': N['name'], 'exe': N['exe'], 'items': news['n']}, open('version.json', 'w'))
json.dump(news['r'], open('roadmap.json', 'w'), indent=1, ensure_ascii=False)

# ogni versione carica i suoi file js con un indirizzo nuovo: altrimenti dopo «Aggiorna adesso» (e nel browser) restano in memoria quelli vecchi
ih = open('index.html').read(); open('index.html', 'w').write(re.sub(r'(<script src="js/[^"?]+)(\?v=[^"]*)?"', r'\1?v=%s"' % V, ih))

# manifest: tutti i file del gioco (il pulsante "Controlla aggiornamento" scarica solo quelli cambiati)
fuori = {'manifest.json', 'version.json', 'README.md', '.nojekyll'}; F = []
for d, dn, fn in os.walk('.'):
    if d == '.': dn[:] = [x for x in dn if x not in ('.git', '.github', 'tools', 'node_modules')]
    for f in fn:
        q = os.path.relpath(os.path.join(d, f), '.')
        if q in fuori: continue
        b = open(q, 'rb').read(); F.append([q, len(b), hashlib.sha1(b).hexdigest()])
json.dump({'v': V, 'files': sorted(F)}, open('manifest.json', 'w'))
print('manifest', len(F), 'file')

# sito
W = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/derivaweb'
ev = open(W + '/evoluzione.html').read(); ix = open(W + '/index.html').read()
for f in [N['hero']] + N['foto']: shutil.copy(os.path.join(Q, f), W + '/img/')
hero = os.path.basename(N['hero'])
if 'id="v%s"' % V not in ev:
    art = '<article class="ver" id="v%s"><div class="vhead"><span class="vnum">%s</span><div><h3>%s</h3><p class="date">%s</p></div></div>\n <p class="vs">%s</p><ul>%s</ul><div class="vimg">%s</div></article>' % (V, V, E(N['name']), N['date'], E(N['sum']), ''.join('<li>%s</li>' % E(i) for i in N['items']), ''.join('<img src="img/%s" alt="Deriva %s" loading="lazy">' % (os.path.basename(f), V) for f in [N['hero']] + N['foto']))
    ev = ev.replace('<div class="timeline">', '<div class="timeline">' + art, 1)
    ev = re.sub(r'(\d+) tappe', lambda m: '%d tappe' % (int(m[1]) + 1), ev)
piede = lambda s: re.sub(r'· versione [\d.]+</p>', '· versione %s</p>' % V, s)
ix = re.sub(r'Versione [\d.]+ · «[^»]*»', 'Versione %s · «%s»' % (V, N['name']), ix); ix = re.sub(r'(rgba\(6,18,28,\.92\)\),url\(img/)[^)]+', r'\g<1>' + hero, ix)
gal = re.search(r'<div class="gal">(.*?)</div>', ix, re.S); G = re.findall(r'<img [^>]+>', gal[1])
for f in reversed(N['foto'][:2]):
    if os.path.basename(f) not in gal[1]: G = ['<img src="img/%s" alt="Scena dal gioco" loading="lazy">' % os.path.basename(f)] + G[:-1]
ix = ix.replace(gal[0], '<div class="gal">' + ''.join(G) + '</div>')
open(W + '/evoluzione.html', 'w').write(piede(ev)); open(W + '/index.html', 'w').write(piede(ix)); print('sito', V)

# diario
from pypdf import PdfReader, PdfWriter
from playwright.sync_api import sync_playwright
PDF = 'tools/rilascio/Deriva - Diario delle versioni.pdf'
T = [(m[1], html.unescape(m[2]), m[3], html.unescape(m[4])) for m in re.finditer(r'<span class="vnum">([^<]+)</span><div><h3>([^<]*)</h3><p class="date">([^<]*)</p></div></div>\s*<p class="vs">(.*?)</p>', ev, re.S)]
img = lambda f: 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(Q, f), 'rb').read()).decode()
def punta(a, r, w, c1, c2):
    from math import sin, cos, radians as k
    P = lambda an, d: '%.1f,%.1f' % (100 + d * sin(k(an)), 100 - d * cos(k(an)))
    return '<polygon points="100,100 %s %s" fill="%s"/><polygon points="100,100 %s %s" fill="%s"/>' % (P(a - 45, w), P(a, r), c1, P(a, r), P(a + 45, w), c2)
rosa = '<svg class="rosa" viewBox="-10 -10 220 220"><g fill="none" stroke="#c9a35a"><circle cx="100" cy="100" r="96" stroke-width="1.6"/><circle cx="100" cy="100" r="88" stroke-width=".8"/><circle cx="100" cy="100" r="42" stroke-width=".8"/></g>' + ''.join(punta(a, 66, 9, '#8d713f', '#6d5830') for a in (45, 135, 225, 315)) + ''.join(punta(a, 88, 14, '#d9b66e', '#a8853f') for a in (0, 90, 180, 270)) + ''.join('<text x="%d" y="%d" text-anchor="middle" font-size="12" fill="#ecd9a8" font-family="Caladea">%s</text>' % t for t in ((100, 1, 'N'), (201, 104, 'E'), (100, 208, 'S'), (-1, 104, 'O'))) + '</svg>'
# nell'elenco ogni versione sta su una riga: titolo e riassunto fino a circa 100 caratteri. I riassunti più lunghi hanno qui la forma corta (le pagine delle versioni tengono quella intera)
CORTI = {
    '1.27.1': 'Il vento cambia da solo e con lui le onde. Alberi e villaggi stanno fermi.',
    '1.27': 'Ogni tanto arriva una vera tempesta, e dopo le spiagge hanno qualcosa di nuovo.',
    '1.26': 'La grafica Ultra pesa molto meno, quasi senza differenze a vedersi.',
    '1.25': 'Montagne vere, laghi a specchio e una vegetazione diversa in ogni bioma.',
    '1.24': 'Rocce fotorealistiche diverse in ogni zona e cascate con pareti di roccia.',
    '1.22': 'Gli abitanti salgono sulla tua nave; castelli e villaggi si smontano a blocchi.',
    '1.21': 'Cassero e cabine sulle grandi navi, il cannone da terra e la terza persona.',
    '1.20': 'Si cavalca, si scassina, si suona; texture fotografiche e modalità Shaders.',
    '1.19': 'Ai cannoni del galeone, rubare senza farsi vedere e otto abilità.',
}
righe = ''.join('<div class="r"><b>%s</b><p><em>%s</em> %s</p><i>%s</i></div>' % (v, E(t), E(CORTI.get(v, s)), d) for v, t, d, s in T)
css = '''@page{size:A4;margin:0}*{box-sizing:border-box;margin:0}body{font-family:Inter;color:#1c1a16;-webkit-print-color-adjust:exact}
.pg{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always}.pg:last-child{page-break-after:auto}
.cop{background:#081926;color:#dfe8ec}.cop .f{position:absolute;inset:0 0 auto 0;height:158mm;background-size:cover;background-position:center}.cop .f:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,25,38,.12) 45%,#081926)}
.cop .t{position:absolute;left:19mm;right:19mm;top:149mm}.cop h1{font:700 66px Caladea;color:#f0dcae;letter-spacing:1px}.cop h2{font:400 23px Caladea;color:#c9a35a;margin-top:3mm}.cop p{font-size:12.5px;line-height:1.6;width:108mm;margin-top:9mm;letter-spacing:.2px}
.cop .v{display:inline-block;border:1px solid #c9a35a;border-radius:20px;padding:6px 16px;font-size:11.5px;letter-spacing:1px;color:#f0dcae;margin-top:9mm}.cop .rosa{position:absolute;right:16mm;top:140mm;width:54mm}
.cop .b{position:absolute;left:19mm;right:19mm;bottom:18mm;border-top:1px solid #6d5830;padding-top:4mm;display:flex;justify-content:space-between;font-size:11px}
.c{background:radial-gradient(circle at 50% 20%,#f7efdc,#efe4c8 75%,#e9dcbd);padding:17mm 18mm}.c:before{content:"";position:absolute;inset:8mm;border:1px solid #cdb98a}
.k{font-size:10px;letter-spacing:2px;color:#8a5a14}h3.g{font:700 34px Caladea;color:#1d3446;margin:1mm 0 3mm}.in{font-size:11.5px;line-height:1.55;margin-bottom:4mm}
.r{display:flex;gap:4mm;border-bottom:1px dotted #b9a067;padding:1.6px 0;align-items:baseline}.r b{font:700 14px Caladea;color:#8a5a14;width:19mm;flex:none}.r p{flex:1;font-size:9.6px;line-height:1.35;color:#5a4a2c}.r em{font-style:normal;font-weight:600;font-size:11px;color:#1c1a16;margin-right:4px}.r i{font-style:normal;font-size:9.6px;color:#5a4a2c;white-space:nowrap}
.h{display:flex;align-items:flex-end;gap:6mm;border-bottom:2px solid #1d3446;padding-bottom:3mm;margin-bottom:5mm}.h b{font:700 44px/1 Caladea;color:#8a5a14}.h div{flex:1}.h h4{font:700 23px Caladea;color:#1d3446}.h small{font-size:11px;color:#5a4a2c;line-height:1.5}.h i{font-style:normal;font-size:10px;letter-spacing:1.5px;color:#8a5a14;text-transform:uppercase}
li{list-style:none;font-size:12.3px;line-height:1.5;padding-left:5mm;position:relative;margin-bottom:2.4mm}li:before{content:"";position:absolute;left:0;top:6px;width:7px;height:7px;background:#c9a35a;transform:rotate(45deg)}
.im{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-top:5mm}.im img{width:100%;border:4px solid #fffaf0;border-radius:4px;box-shadow:0 1px 5px rgba(60,40,10,.35);aspect-ratio:16/9;object-fit:cover}'''
pag = '<div class="pg cop"><div class="f" style="background-image:url(%s)"></div>%s<div class="t"><h1>DERIVA</h1><h2>Diario di bordo delle versioni</h2><p>Tutto quello che è cambiato, versione dopo versione: dal primo naufragio su un’isola deserta fino all’ultima novità. Note per i giocatori, con le immagini del gioco.</p><span class="v">VERSIONE ATTUALE %s</span></div><div class="b"><span>Sopravvivenza ed esplorazione in mare · prima persona</span><span>Aggiornato al %s</span></div></div>' % (img(N['hero']), rosa, V, N['date'])
pag += '<div class="pg c"><div class="k">ROTTA SEGUITA</div><h3 class="g">Le versioni</h3><p class="in">Ogni versione è un tratto di rotta. Qui sotto l’elenco dalla più recente alla prima; nelle pagine seguenti, per ognuna, cosa cambia per chi gioca e com’è nel gioco.</p>%s</div>' % righe
pag += '<div class="pg c"><div class="h"><b>%s</b><div><h4>%s</h4><small>%s</small></div><i>%s</i></div><ul style="padding:0">%s</ul><div class="im">%s</div></div>' % (V, E(N['name']), E(N['sum']), N['date'], ''.join('<li>%s</li>' % E(i) for i in N['items']), ''.join('<img src="%s">' % img(f) for f in [N['hero']] + N['foto']))
tmp = '/tmp/diario_nuovo.pdf'
with sync_playwright() as pw:
    b = pw.chromium.launch(); g = b.new_page(); g.set_content('<meta charset=utf-8><style>' + css + '</style>' + pag); g.wait_for_timeout(600)
    print('elenco, spazio libero in px:', g.evaluate("()=>{const c=document.querySelectorAll('.pg')[1],l=c.querySelector('.r:last-child');return Math.round(c.getBoundingClientRect().bottom-30-l.getBoundingClientRect().bottom)}"))
    g.pdf(path=tmp, prefer_css_page_size=True, print_background=True); b.close()
# le pagine vecchie si prendono dal PDF dell'ultima versione pubblicata: copertina ed elenco (le prime 2) si buttano
old = PdfReader(PDF); new = PdfReader(tmp); assert len(new.pages) == 3, len(new.pages)
gia = V in (old.pages[2].extract_text() or '')[:60]; w = PdfWriter()
for x in list(new.pages) + list(old.pages)[3 if gia else 2:]: w.add_page(x)
w.compress_identical_objects(); w.write(PDF); print('diario', len(w.pages), 'pagine')
