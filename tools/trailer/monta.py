import cv2,numpy as np,subprocess,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D='trfinale/'; W,H,FPS=1920,1080,24
b=.4635; g=lambda t,o=.19,p=b:o+round((t-o)/p)*p
# (immagine, inizio, zoom da->a, spostamento x da->a, y da->a) frazioni della larghezza
S=[]
def scena(t0,t1,names,grid):
    ts=[t0]+[grid(t0+(t1-t0)*i/len(names)) for i in range(1,len(names))]
    for n,t in zip(names,ts): S.append([n,t])
gm=lambda t:g(t); gr=lambda t:38+round((t-38)/b)*b; gc=lambda t:65+round((t-65)/.5)*.5
scena(0,10,['11','12','13','14','15'],gm); T2=gm(10)
scena(T2,25,['21','22','23','24','25'],gm); T3=gm(25)
scena(T3,38,['31','32','33','34','35'],gm)
scena(38,55,['41','42','43','44','45'],gr); T5=gr(55)
scena(T5,65,['51','52','53','54','55'],gr)
for n,t in [('61',65),('62',68),('63',70.5),('64s',73),('65s',76.5)]: S.append([n,t])
for n,t in [('73',80.5),('71',82.2),('72',83.8),('74',85.2),('75',86.6)]: S.append([n,t])
M={'11':(1.02,1.14,0,0,.02,-.01),'12':(1.16,1.04,-.02,0,.02,0),'13':(1.02,1.12,0,.02,0,0),'14':(1.10,1.10,.035,-.03,0,0),'15':(1.12,1.02,0,0,.02,-.01),
'21':(1.04,1.14,0,-.01,0,0),'22':(1.12,1.04,-.02,.01,.01,0),'23':(1.03,1.16,0,0,0,.02),'24':(1.04,1.15,-.01,.03,0,0),'25':(1.12,1.12,-.035,.02,0,0),
'31':(1.12,1.03,.01,0,.01,0),'32':(1.03,1.12,0,0,.01,-.01),'33':(1.05,1.17,-.01,-.01,.01,.01),'34':(1.12,1.12,-.02,.03,0,0),'35':(1.03,1.12,.02,0,0,0),
'41':(1.14,1.02,0,0,.03,0),'42':(1.12,1.12,-.04,.03,0,0),'43':(1.12,1.04,0,0,.035,-.01),'44':(1.02,1.14,0,-.01,0,.01),'45':(1.03,1.13,0,0,.01,-.02),
'51':(1.08,1.15,0,0,0,0),'52':(1.12,1.12,-.035,.03,0,0),'53':(1.02,1.12,0,0,0,0),'54':(1.05,1.16,-.01,-.01,0,.01),'55':(1.14,1.03,.01,0,.01,0),
'61':(1.0,1.16,0,0,0,0),'62':(1.12,1.04,.03,-.01,0,0),'63':(1.04,1.16,0,-.01,0,0),'64s':(1.12,1.12,-.025,.03,.01,-.01),'65s':(1.0,1.13,0,-.01,0,0),
'73':(1.02,1.09,0,0,0,0),'71':(1.10,1.03,.02,0,0,0),'72':(1.03,1.10,0,0,0,0),'74':(1.08,1.02,0,0,0,0),'75':(1.02,1.08,0,0,0,0)}
ROT={'64s':(-1.6,1.4)}
END=90.0; IM={}
def img(n):
    if n not in IM: IM.clear(); IM[n]=cv2.imread(D+n+'.jpg')
    return IM[n]
def frame(n,k):
    im=img(n); h,w=im.shape[:2]; z0,z1,x0,x1,y0,y1=M[n]; z=z0+(z1-z0)*k; r0,r1=ROT.get(n,(0,0)); r=np.deg2rad(r0+(r1-r0)*k)
    mz=(z-1)/2/z if z>1 else 0; cx=.5+np.clip(x0+(x1-x0)*k,-mz,mz); cy=.5+np.clip(y0+(y1-y0)*k,-mz,mz)
    s=W/w*z; c,q=np.cos(r)*s,np.sin(r)*s
    A=np.array([[c,-q,W/2-c*cx*w+q*cy*h],[q,c,H/2-q*cx*w-c*cy*h]])
    return cv2.warpAffine(im,A,(W,H),flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
def testo(righe,y,px,W=W,H=H):
    a=Image.new('L',(W,H),0); d=ImageDraw.Draw(a)
    for i,(t,s) in enumerate(righe):
        f=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',s); d.text((W/2,y+i*px),t,font=f,fill=255,anchor='mm')
    sh=np.asarray(a.filter(ImageFilter.GaussianBlur(14)),np.float32)/255; return np.asarray(a,np.float32)/255,np.clip(sh*2.6,0,.62)
TX=[(testo([('Il mare ti ha lasciato qui.',62)],890,0),4.0,7.6),(testo([('Sopravvivi.',62)],890,0),T2+.5,T2+3.1),(testo([('Costruisci.',62)],890,0),T3+.4,T3+3.0),(testo([('Esplora.',62)],890,0),38.6,41.4),(testo([('Da solo o con gli amici.',62)],890,0),[t for n,t in S if n=='54'][0]-1.6,[t for n,t in S if n=='54'][0]+1.8),(testo([('Non sei solo.',62)],890,0),77.7,80.3)]
LG=Image.open('/home/claude/deriva/assets/ui/logo.png').convert('RGBA'); LG=LG.crop(LG.getbbox()); lw=1080; LG=LG.resize((lw,int(LG.height*lw/LG.width)),1)
fin=testo([('Disponibile per Windows e nel browser',48),('danielemazze.github.io/Deriva',38)],830,70)
def over(f,m,a):
    al,sh=m; f=f*(1-(sh*a)[...,None]); return f+(255-f)*(al*a)[...,None]
def logo(f,a,cy):
    L=np.asarray(LG,np.float32); h,w=L.shape[:2]; x=(f.shape[1]-w)//2; y=cy-h//2; al=L[...,3:]/255*a; f[y:y+h,x:x+w]=f[y:y+h,x:x+w]*(1-al)+L[...,2::-1]*al; return f
if __name__=='__main__':
    for i,s in enumerate(S): s.append(S[i+1][1] if i+1<len(S) else END)
    if len(sys.argv)>1 and sys.argv[1]=='lista': print([(n,round(a,2),round(b_-a,2)) for n,a,b_ in S]); sys.exit()
    pr=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','trailer_muto.mp4'],stdin=subprocess.PIPE)
    for i in range(int(END*FPS)):
        t=i/FPS; n,a,e=[s for s in S if s[1]<=t+1e-6][-1]; f=frame(n,(t-a)/(e-a)).astype(np.float32)
        for m,x,y in TX:
            q=min((t-x)/.5,(y-t)/.5,1)
            if q>0: f=over(f,m,q)
        q=min(1,max(0,(t-87.0)/.7))
        if q>0: f=logo(f,q,470)
        q=min(1,max(0,(t-87.5)/.6))
        if q>0: f=over(f,fin,q)
        k=min(1,t/.9,(END-t)/.7)
        if 76.5<=t<77.0: k*=(t-76.5)/.5   # un attimo di buio prima del Kraken
        if k<1: f*=max(k,0)
        pr.stdin.write(np.clip(f,0,255).astype(np.uint8).tobytes())
    pr.stdin.close(); pr.wait()
