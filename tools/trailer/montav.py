import cv2,numpy as np,subprocess,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
D='trv/'; W,H,FPS=1080,1920,24
b=.4635; g=lambda t,o=.19,p=b:o+round((t-o)/p)*p
# (immagine, inizio, zoom da->a, spostamento x da->a, y da->a) frazioni della larghezza
S=[]; tt=0
for n,d in [('11',4),('13',4),('21',3),('23',4),('31',3),('32',3),('41',4),('42',3),('43',4),('53',3),('54',4)]: S.append([n,round(tt*b,3)]); tt+=d
C0=tt*b
for n,t in [('61',C0),('62',C0+1.5),('64',C0+3),('65',C0+4.75),('72',C0+7.3),('75',C0+8.4)]: S.append([n,round(t,3)])
M={'11':(1.02,1.14,0,0,.02,-.01),'12':(1.16,1.04,-.02,0,.02,0),'13':(1.02,1.12,0,.02,0,0),'14':(1.10,1.10,.035,-.03,0,0),'15':(1.12,1.02,0,0,.02,-.01),
'21':(1.04,1.14,0,-.01,0,0),'22':(1.12,1.04,-.02,.01,.01,0),'23':(1.03,1.16,0,0,0,.02),'24':(1.04,1.15,-.01,.03,0,0),'25':(1.12,1.12,-.035,.02,0,0),
'31':(1.12,1.03,.01,0,.01,0),'32':(1.03,1.12,0,0,.01,-.01),'33':(1.05,1.17,-.01,-.01,.01,.01),'34':(1.12,1.12,-.02,.03,0,0),'35':(1.03,1.12,.02,0,0,0),
'41':(1.14,1.02,0,0,.03,0),'42':(1.12,1.12,-.04,.03,0,0),'43':(1.12,1.04,0,0,.035,-.01),'44':(1.02,1.14,0,-.01,0,.01),'45':(1.03,1.13,0,0,.01,-.02),
'51':(1.08,1.15,0,0,0,0),'52':(1.12,1.12,-.035,.03,0,0),'53':(1.02,1.12,0,0,0,0),'54':(1.05,1.16,-.01,-.01,0,.01),'55':(1.14,1.03,.01,0,.01,0),
'61':(1.0,1.16,0,0,0,0),'62':(1.12,1.04,.03,-.01,0,0),'63':(1.04,1.16,0,-.01,0,0),'64s':(1.12,1.12,-.025,.03,.01,-.01),'65s':(1.0,1.13,0,-.01,0,0),
'73':(1.02,1.09,0,0,0,0),'71':(1.10,1.03,.02,0,0,0),'72':(1.03,1.10,0,0,0,0),'74':(1.08,1.02,0,0,0,0),'75':(1.02,1.08,0,0,0,0)}
ROT={'64':(-1.6,1.4)}
M.update({'64':(1.12,1.12,-.02,.02,.01,-.01),'65':(1.03,1.13,-.01,0,0,0),'42':(1.12,1.12,-.03,.03,0,0),'54':(1.05,1.13,-.01,.01,0,.01)}); END=30.0; IM={}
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
Z=dict(S); Y=1230
TX=[(testo([('Il mare ti ha',62),('lasciato qui.',62)],Y,76),.5,3.6),(testo([('Sopravvivi.',66)],Y,0),Z['21']+.2,Z['21']+3.0),(testo([('Costruisci.',66)],Y,0),Z['31']+.15,Z['31']+2.6),(testo([('Esplora.',66)],Y,0),Z['41']+.2,Z['41']+3.2),(testo([('Da solo o',62),('con gli amici.',62)],Y,76),Z['53']+.2,Z['54']+1.75),(testo([('Non sei solo.',66)],Y,0),Z['65']+.8,Z['65']+2.5)]
LG=Image.open('/home/claude/deriva/assets/ui/logo.png').convert('RGBA'); LG=LG.crop(LG.getbbox()); lw=640; LG=LG.resize((lw,int(LG.height*lw/LG.width)),1)
fin=testo([('Disponibile per Windows',46),('e nel browser',46),('danielemazze.github.io/Deriva',36)],1090,64)
def over(f,m,a):
    al,sh=m; f=f*(1-(sh*a)[...,None]); return f+(255-f)*(al*a)[...,None]
def logo(f,a,cy):
    L=np.asarray(LG,np.float32); h,w=L.shape[:2]; x=(f.shape[1]-w)//2; y=cy-h//2; al=L[...,3:]/255*a; f[y:y+h,x:x+w]=f[y:y+h,x:x+w]*(1-al)+L[...,2::-1]*al; return f
if __name__=='__main__':
    for i,s in enumerate(S): s.append(S[i+1][1] if i+1<len(S) else END)
    if len(sys.argv)>1 and sys.argv[1]=='lista': print([(n,round(a,2),round(b_-a,2)) for n,a,b_ in S]); sys.exit()
    pr=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','17','-preset','medium','-pix_fmt','yuv420p','verticale_muto.mp4'],stdin=subprocess.PIPE)
    for i in range(int(END*FPS)):
        t=i/FPS; n,a,e=[s for s in S if s[1]<=t+1e-6][-1]; f=frame(n,(t-a)/(e-a)).astype(np.float32)
        for m,x,y in TX:
            q=min((t-x)/.5,(y-t)/.5,1)
            if q>0: f=over(f,m,q)
        q=min(1,max(0,(t-(Z['75']+.5))/.6))
        if q>0: f=logo(f,q,830)
        q=min(1,max(0,(t-(Z['75']+.9))/.5))
        if q>0: f=over(f,fin,q)
        k=min(1,(t+.25)/.5,(END-t)/.6)
        if Z['65']<=t<Z['65']+.4: k*=(t-Z['65'])/.4   # un attimo di buio prima del Kraken
        if k<1: f*=max(k,0)
        pr.stdin.write(np.clip(f,0,255).astype(np.uint8).tobytes())
    pr.stdin.close(); pr.wait()
