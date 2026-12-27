import numpy as np,subprocess,sys
SR=48000; A='/home/claude/deriva/assets/audio/'
C={}
def rd(f):
    if f not in C: C[f]=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-ar',str(SR),'-ac','2','-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(np.float64)
    return C[f]
db=lambda x:10**(x/20)
class T:
    def __init__(s,d): s.n=int(d*SR); s.x=np.zeros((s.n,2))
    def put(s,f,t,g,a=0,d=None,fi=.01,fo=.05,pan=0,peak=None):
        y=rd(f)[int(a*SR):]; y=y[:int(d*SR)] if d else y; y=y.copy()
        if peak is not None: y*=db(peak)/max(1e-6,np.abs(y).max())
        y*=db(g); m=len(y); i=min(m,int(fi*SR)); o=min(m,int(fo*SR))
        if i: y[:i]*=np.linspace(0,1,i)[:,None]
        if o: y[-o:]*=np.linspace(1,0,o)[:,None]
        y*=np.array([min(1,1-pan),min(1,1+pan)]); k=int(t*SR); e=min(s.n,k+m); 
        if k<s.n: s.x[k:e]+=y[:e-k]
def one(tr,sec,t,g,d=.9,pan=0): tr.put('sfx/colpi.wav',t,g,a=sec+LAT,d=d,fo=.15,pan=pan,peak=-6)
def save(f,x): subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_f32le' if f.startswith('tmp') else 'pcm_s24le',f],input=x.astype(np.float32).tobytes())
def lufs(f):
    e=subprocess.run(['ffmpeg','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; import re
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1]),float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',e)[-1])
# latenza della registrazione: primo colpo atteso a 1 s
x=np.abs(rd('sfx/colpi.wav')).max(1); LAT=np.argmax(x>.05*x.max())/SR-1.02
MU=A+'musica/'; K=A+'kraken/'; PI=A+'pirati/'; AN=A+'animali/'
def ambienti(tr,P): # P: (nome, inizio, fine)
    for n,t0,t1,g in P: tr.put(f'sfx/{n}.wav',max(0,t0-.12),g,a=1.75 if n=='tempesta' else .3,d=t1-t0+.24,fi=.2,fo=.25,peak=-12)
def orizz():
    m,e=T(90),T(90)
    m.put(MU+'menu_1.mp3',0,2,d=38.25,fi=.02,fo=.4); m.put(MU+'relax_1.mp3',38,-9,a=8.27-.012,d=27.1,fi=.03,fo=.18); m.put(MU+'castello_1.mp3',65,3.5,a=16.0,d=11.5,fi=.01,fo=.06); m.put(MU+'castello_1.mp3',77.7,2.5,a=28.5,d=3.6,fi=.02,fo=1.0); m.put(MU+'menu_1.mp3',80.3,3,a=63.6,d=9.7,fi=.5,fo=.9)
    ambienti(e,[('sub',0,2.04,2),('mare',2.04,10,3),('bosco',9.9,16,4),('bosco',19.2,22,2),('tempesta',21.97,25.2,3),('bosco',25.2,33.1,4),('mare',33.1,38,2),('bosco',38,44.9,2),('cascata',44.95,48.2,3),('bosco',51.4,57,2),('mare',57,65,1),('mare',65,73,1),('tempesta',73,76.45,6),('mare',76.9,90,-3)])
    for t in (10.5,11.35,12.2): one(e,1+(t>11)+(t>12),t,-1,pan=-.15)
    for t in (13.6,14.4,15.2): one(e,4+(t>14)+(t>15),t,-3,pan=-.2)
    for i in range(7): one(e,10+[0,.3,.7,1.1,1.5][i%5],16.1+i*.43,0,d=.28)
    for i in range(7): one(e,10+[0,.3,.7,1.1,1.5][i%5],48.35+i*.43,-4,d=.28)
    e.put(AN+'lupo_ulula_1.mp3',17,-20,d=2.6,fo=.8,pan=.4)
    e.put(A+'combattimento/arco_tende_1.mp3',19.5,-9,peak=0,d=1.2); e.put(A+'combattimento/arco_scocca_1.mp3',21.0,-7,peak=0)
    for i,t in enumerate((25.7,26.5,27.3)): one(e,7+i,t,-3,pan=.1)
    e.put(AN+'mucca_1.mp3',30.6,-15,peak=0,d=1.7,fo=.4,pan=-.4); e.put(AN+'maiale_1.mp3',32.0,-20,peak=0,d=.9,fo=.3,pan=.2)
    one(e,7,33.5,-3); one(e,8,34.3,-3); one(e,13,35.0,-9,d=1.1); one(e,19.5,36,-10,d=1.2); one(e,24,37,-16,d=1.5,pan=.5)
    e.put(A+'abitanti/abitante_saluto_2.mp3',55.5,-9,peak=0); one(e,12,56.4,-8,d=.6)
    one(e,19.5,58,-10,d=1.2); one(e,24,60,-17,d=1.5,pan=-.5); one(e,21,63.4,-10,d=1.2)
    e.put(PI+'pirata_1.mp3',66,-14,peak=0,pan=.2); one(e,14.5,68.05,4,d=2.4); one(e,17,68.5,1,d=2.2,pan=-.3); one(e,14.5,69.2,1,d=2.2,pan=.3)
    e.put(PI+'pirata_attacco_1.mp3',70.5,-8,peak=0); 
    for i,t in enumerate((70.9,71.7,72.3)): one(e,22.5+(i%2)*.8,t,-6,d=.7)
    e.put(PI+'pirata_dolore_2.mp3',72.2,-11,peak=0)
    e.put(K+'splash_1.mp3',77.3,-7,peak=0); e.put(K+'kraken_1.mp3',77.55,-4,peak=0,d=3.4,fo=.8); e.put(K+'kraken_movimento_1.mp3',79,-12,peak=0,d=1.6,fo=.5)
    one(e,24,84.5,-18,d=1.5,pan=.5); return m,e,90
def vert():
    b=.4635; C0=39*b; m,e=T(30),T(30); Z=[0,4,8,11,15,18,21,25,28,32,35,39]; Z=[q*b for q in Z]
    m.put(MU+'relax_1.mp3',0,-9,a=8.27-.012,d=C0+.05,fi=.02,fo=.12); m.put(MU+'castello_1.mp3',C0,3.5,a=16,d=4.75,fo=.06); m.put(MU+'castello_1.mp3',C0+5.4,2.5,a=28.5,d=2.3,fo=.5); m.put(MU+'menu_1.mp3',C0+7.2,3,a=69.6,d=30-C0-7.2,fi=.3,fo=.7)
    ambienti(e,[('sub',0,Z[1],3),('mare',Z[1],Z[2],3),('bosco',Z[4],Z[7],3),('cascata',Z[8],Z[9],3),('mare',Z[9],C0+3,1),('tempesta',C0+3,C0+4.7,6),('mare',C0+5,30,-3)])
    one(e,1,Z[2]+.3,-1); one(e,2,Z[2]+.95,-1)
    for i in range(4): one(e,10+[0,.3,.7,1.1][i],Z[3]+.1+i*.42,0,d=.28)
    one(e,7,Z[4]+.3,-3); one(e,8,Z[4]+.95,-3); one(e,14.5,C0+1.55,4,d=2.2); one(e,17,C0+2.0,1,d=2)
    e.put(K+'splash_1.mp3',C0+5.1,-7,peak=0); e.put(K+'kraken_1.mp3',C0+5.3,-4,peak=0,d=2.3,fo=.6); return m,e,30
for nome,(m,e,d) in (('trailer',orizz()),('verticale',vert())):
    x=m.x+e.x; save('tmp_a.wav',x); L,P=lufs('tmp_a.wav'); g=-14.5-L; print(nome,'LUFS',L,'picco',P,'guadagno',round(g,1),'lat',round(LAT,2))
    pk=max(np.abs(m.x).max(),np.abs(e.x).max()); gs=min(db(g),.89/pk); save(nome+'_musica.wav',m.x*gs); save(nome+'_effetti.wav',e.x*gs); r=lambda x:[int(round(20*np.log10(np.sqrt((x[i*SR:(i+1)*SR]**2).mean())+1e-6))) for i in range(d)]; print('mus',r(m.x*db(g))); print('eff',r(e.x*db(g))); save('tmp_b.wav',x*db(g))
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i','tmp_b.wav','-af','aresample=192000,alimiter=limit=0.82:attack=3:release=80:level=false,aresample=48000','-c:a','pcm_s24le',nome+'_mix.wav']); print(' mix',lufs(nome+'_mix.wav'),' stem',[lufs(nome+s) for s in ('_musica.wav','_effetti.wav')])
