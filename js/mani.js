'use strict';
/* ==========================================================
   Mani in prima persona: mano vera con le ossa (modello WebXR generic-hand,
   licenza MIT), pelle disegnata dallo shader, avambraccio con la manica.
   Le muove js/gesti.js insieme all'attrezzo; il polso resta dritto e la
   presa è ferma sul manico.
   ========================================================== */
(()=>{ const G=globalThis.G, MN=(G.Mani={pronte:false}); const V=THREE.Vector3,Q=THREE.Quaternion,M4=THREE.Matrix4,TA=Math.PI*2;
const F=['thumb','index-finger','middle-finger','ring-finger','pinky-finger'];
const J={thumb:['thumb-metacarpal','thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip']}; for(const f of F.slice(1)) J[f]=['metacarpal','phalanx-proximal','phalanx-intermediate','phalanx-distal','tip'].map(s=>f+'-'+s);
const NOISE=`float hN(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float nN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hN(i),hN(i+vec3(1,0,0)),f.x),mix(hN(i+vec3(0,1,0)),hN(i+vec3(1,1,0)),f.x),f.y),mix(mix(hN(i+vec3(0,0,1)),hN(i+vec3(1,0,1)),f.x),mix(hN(i+vec3(0,1,1)),hN(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// pelle: colore a chiazze, nocche e polpastrelli più rossi, pieghe sulle giunture, vene, unghie, luce che filtra un poco
MN.skin=(tone,poco)=>{ const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.56,side:THREE.DoubleSide}); m.onBeforeCompile=sh=>{ sh.uniforms.uTone={value:new THREE.Color(...tone)};
 sh.vertexShader='attribute vec3 aB,aL,aI,aK; attribute vec2 aF; varying vec3 vB,vL,vI,vK; varying vec2 vF;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vB=aB; vL=aL; vI=aI; vK=aK; vF=aF;');
 sh.fragmentShader='uniform vec3 uTone; varying vec3 vB,vL,vI,vK; varying vec2 vF;\n'+NOISE+`
 float nailM(vec3 l){ vec2 q=vec2(l.x/.0062,(l.z+.0125)/.0078); float d=pow(abs(q.x),2.6)+pow(abs(q.y),2.6); return (1.-smoothstep(.80,1.0,d))*smoothstep(.0015,.0035,l.y); }
 float hgt(){ float fi=step(.5,vF.x); float px=length(fwidth(vB)),f1=1.-smoothstep(.0003,.0009,px); float h=((nN(vB*900.)-.5)*.00005+(nN(vB*2400.)-.5)*.00003)*f1; h+=(nN(vB*vec3(260.,700.,260.))-.5)*.00010;
  float dI=smoothstep(-.001,.006,vI.y)*exp(-pow(vI.z/.0062,2.))*fi, dD=smoothstep(-.001,.005,vL.y)*exp(-pow(vL.z/.0042,2.))*fi, dK=smoothstep(.0,.008,vK.y)*exp(-pow(vK.z/.009,2.))*fi;
  h-=dI*(.5+.5*sin(vI.z*2600.+sin(vI.x*500.)*1.2))*.00042; h-=dD*(.5+.5*sin(vL.z*3000.+sin(vL.x*600.)))*.00028; h-=dK*nN(vK*vec3(500.,300.,1400.))*.0003;
  float pI=(1.-smoothstep(-.004,.001,vI.y))*exp(-pow(vI.z/.0016,2.))*fi; h-=pI*.0006; 
  float n=nailM(vL)*fi; h*=mix(.35,1.,f1); h=mix(h,.00035,n); vec2 q=vec2(vL.x/.0062,(vL.z+.0125)/.0078); float rim=pow(abs(q.x),2.6)+pow(abs(q.y),2.6); h-=fi*exp(-pow((rim-1.02)/.14,2.))*.00055*smoothstep(.0,.003,vL.y); 
  float vv=nN(vB*vec3(48.,20.,48.)+3.); h+=(1.-smoothstep(.0,.05,abs(vv-.5)))*.00016*vF.y; return h; }
 `+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float fi0=step(.5,vF.x), nl=nailM(vL)*fi0; vec3 sk=uTone; float mo=nN(vB*70.)*.6+nN(vB*210.)*.4; sk*=.93+mo*.14; sk=mix(sk,sk*vec3(1.05,.84,.80),smoothstep(.2,.9,nN(vB*38.+9.))*.45);
 float red=max(exp(-pow(vI.z/.008,2.))*smoothstep(0.,.006,vI.y),max(exp(-pow(vK.z/.011,2.))*smoothstep(0.,.008,vK.y)*.9,smoothstep(-.006,-.020,vL.z)*.8))*fi0; sk=mix(sk,sk*vec3(1.08,.78,.72),red*.6);
 float vv0=nN(vB*vec3(48.,20.,48.)+3.); sk=mix(sk,sk*vec3(.86,.93,1.0),(1.-smoothstep(.0,.06,abs(vv0-.5)))*.16*vF.y);
 vec3 nc=mix(uTone*vec3(1.22,1.02,1.02),vec3(.72,.56,.47),smoothstep(-.0178,-.0192,vL.z)); nc=mix(nc,vec3(.80,.66,.60)*1.0,smoothstep(-.0080,-.0062,vL.z)*.6); sk=mix(sk,nc,nl);
 float dirt=smoothstep(.55,.8,nN(vB*120.+20.))*.22; sk*=1.-dirt*(1.-nl*.6); diffuseColor.rgb=sk;`)
 .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.50+.22*nN(vB*300.),.26,nl);')
 .replace('#include <normal_fragment_maps>',poco?'#include <normal_fragment_maps>':`#include <normal_fragment_maps>
 { float h=hgt(); vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(det)*normal-g*1.15); }`)
 .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 #if NUM_DIR_LIGHTS>0
 { float w=dot(geometry.normal,directionalLights[0].direction); float s=smoothstep(-.35,.25,w)*(1.-smoothstep(.0,.55,w)); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(.24,.09,.05)*s*.22; }
 #endif`); }; m.customProgramCacheKey=()=>'pelle'+(poco?0:1); return m; };
MN.load=async(bin)=>{ const g=await new Promise((r,e)=>new THREE.GLTFLoader().parse(bin,'',r,e)); const sc=g.scene; sc.updateMatrixWorld(true); let sm=null; const B={}; sc.traverse(o=>{ if(o.isSkinnedMesh) sm=o; B[o.name]=o; });
 const H=new THREE.Group(); // il polso è l'origine
 const wr=B.wrist, inv=wr.matrixWorld.clone().invert(); const bones={}; const mk=(n,par)=>{ const src=B[n]; const b=sm.skeleton.bones.find(x=>x.name===n)||src; bones[n]=b; return b; };
 // geometria: tutto portato nel sistema del polso
 let geo=MN.subdiv(sm.geometry); const toW=new M4().multiplyMatrices(inv,sm.matrixWorld); geo.applyMatrix4(toW);
 const binds={}; for(const b of sm.skeleton.bones){ binds[b.name]=new M4().multiplyMatrices(inv,b.matrixWorld); }
 // gerarchia vera
 const root=new THREE.Bone(); root.name='wrist'; H.add(root); const N={wrist:root}, W={wrist:new M4()}; for(const f of F){ let par='wrist'; for(const j of J[f]){ const b=new THREE.Bone(); b.name=j; const l=new M4().multiplyMatrices(W[par].clone().invert(),binds[j]||new M4().multiplyMatrices(inv,B[j].matrixWorld)); l.decompose(b.position,b.quaternion,b.scale); b.scale.set(1,1,1); b.userData.q0=b.quaternion.clone(); N[par].add(b); N[j]=b; W[j]=binds[j]||new M4().multiplyMatrices(inv,B[j].matrixWorld); par=j; } }
 const list=sm.skeleton.bones.map(b=>N[b.name]); const bi=sm.skeleton.bones.map(b=>(b.name==='wrist'?new M4():W[b.name].clone()).invert()); const fa=new THREE.Bone(); fa.name='avambraccio'; H.add(fa); list.push(fa); bi.push(new M4()); const FI=list.length-1; const sk=new THREE.Skeleton(list,bi);
 // attributi: posizione a riposo e coordinate nelle falangi del dito più vicino
 const P=geo.attributes.position,SI=geo.attributes.skinIndex,SW=geo.attributes.skinWeight,n=P.count,aB=new Float32Array(n*3),aL=new Float32Array(n*3),aI=new Float32Array(n*3),aK=new Float32Array(n*3),aF=new Float32Array(n*2),v=new V(),iv={}; for(const k in W) iv[k]=W[k].clone().invert();
 for(let i=0;i<n;i++){ v.fromBufferAttribute(P,i); aB.set([v.x,v.y,v.z],i*3); let bf=null,bw=0; const acc={}; for(let k=0;k<4;k++){ const nm=sm.skeleton.bones[SI.array[i*4+k]].name,w=SW.array[i*4+k],f=F.find(f=>nm.startsWith(f)); if(f){ acc[f]=(acc[f]||0)+w; if(acc[f]>bw){ bw=acc[f]; bf=f; } } } bf=bf||'middle-finger'; const j=J[bf],th=bf==='thumb'; const a=v.clone().applyMatrix4(iv[j[th?2:3]]),b=v.clone().applyMatrix4(iv[j[th?1:2]]),c=v.clone().applyMatrix4(iv[j[th?0:1]]); aL.set(a.toArray(),i*3); aI.set((th?a:b).toArray(),i*3); aK.set((th?b:c).toArray(),i*3); const isF=(th?b:c).z<.012; aF[i*2]=isF?1:0; aF[i*2+1]=(v.z>-.075&&v.y>.004)?1:0; { const w=G.smooth(-.034,.010,v.z); if(w>0){ let m=0; for(let k=0;k<4;k++){ SW.array[i*4+k]*=1-w; if(SW.array[i*4+k]<SW.array[i*4+m]) m=k; } const old=SW.array[i*4+m]; let S=0; for(let k=0;k<4;k++) if(k!==m) S+=SW.array[i*4+k]; const f=S>0?(1-w)/S:0; for(let k=0;k<4;k++) if(k!==m) SW.array[i*4+k]*=f; SI.array[i*4+m]=FI; SW.array[i*4+m]=S>0?w:1; } } geo.userData.f=geo.userData.f||[]; }
 for(const [k,a,s] of [['aB',aB,3],['aL',aL,3],['aI',aI,3],['aK',aK,3],['aF',aF,2]]) geo.setAttribute(k,new THREE.BufferAttribute(a,s));
 geo.computeBoundingSphere(); const mesh=new THREE.SkinnedMesh(geo,null); mesh.frustumCulled=false; H.add(mesh); H.updateMatrixWorld(true); mesh.bind(sk,new M4()); geo.setAttribute('aN',geo.attributes.normal.clone()); H.userData={fa,N,mesh,geo,sk,side:Math.sign(W['thumb-tip'].elements[12])}; return H; };
// posa delle dita: per ogni dito [nocca, media, punta, apertura], pollice [flessione, apertura, giro, punta]
const ax=new V(1,0,0),ay=new V(0,1,0),az=new V(0,0,1),q1=new Q();
MN.pose=(H,p)=>{ const N=H.userData.N,s=H.userData.side; F.slice(1).forEach((f,i)=>{ const c=p.f[i],j=J[f]; const set=(b,a,sp)=>{ b.quaternion.copy(b.userData.q0).multiply(q1.setFromAxisAngle(ax,-a)); if(sp) b.quaternion.multiply(q1.setFromAxisAngle(ay,sp)); }; set(N[j[0]],(c[4]||0)); set(N[j[1]],c[0],(c[3]||0)*s); set(N[j[2]],c[1]); set(N[j[3]],c[2]); });
 const t=p.t,j=J.thumb,b=N[j[0]]; b.quaternion.copy(b.userData.q0).premultiply(q1.setFromAxisAngle(ay,t[1]*s)).premultiply(q1.setFromAxisAngle(az,t[2]*s)); b.quaternion.multiply(q1.setFromAxisAngle(ax,-t[0]*.4)); N[j[1]].quaternion.copy(N[j[1]].userData.q0).multiply(q1.setFromAxisAngle(ax,-t[0])); N[j[2]].quaternion.copy(N[j[2]].userData.q0).multiply(q1.setFromAxisAngle(ax,-t[3])); };
MN.P={ aperta:{f:[[.18,.22,.12,.06],[.15,.22,.12,0],[.2,.26,.14,-.05],[.28,.3,.16,-.12]],t:[.1,0,0,.1]},
 pugno:{f:[[1.45,1.6,.9],[1.5,1.65,.95],[1.5,1.65,.95],[1.45,1.6,.9]],t:[.75,-.25,-.9,.75]},
 manico:{f:[[1.02,1.36,.62,.02],[1.12,1.38,.66,0],[1.18,1.40,.70,-.02],[1.22,1.38,.72,-.05]],t:[.42,-.30,-.95,.50]},
 pinza:{f:[[.85,.75,.35,.04],[.95,.85,.4,0],[.8,.9,.45,-.04],[.6,.8,.4,-.1]],t:[.35,-.28,-.95,.30]},
 frutto:{f:[[.55,.62,.35,.10],[.55,.66,.38,.02],[.60,.70,.40,-.06],[.62,.70,.40,-.16]],t:[.22,-.05,-.75,.30]},
 sotto:{f:[[.10,.24,.12,.08],[.10,.26,.12,.02],[.12,.28,.14,-.04],[.16,.3,.16,-.12]],t:[.12,.15,-.25,.2]},
 ciotola:{f:[[.42,.42,.25,.10],[.40,.42,.25,.03],[.44,.46,.28,-.05],[.50,.5,.3,-.14]],t:[.15,.1,-.45,.25]} };
MN.mix=(a,b,t)=>({f:a.f.map((x,i)=>[0,1,2,3].map(k=>(x[k]||0)+((b.f[i][k]||0)-(x[k]||0))*t)),t:a.t.map((x,i)=>x+(b.t[i]-x)*t)});
// avambraccio nel sistema del polso: va verso +z
MN.arm=(style,mats)=>{ const g=new THREE.Group(),T=G.Tools,L=.62,sec=[]; const R=[[.004,.0235,.0150],[.016,.0268,.0182],[.034,.0272,.0202],[.07,.0300,.0245],[.12,.0355,.0305],[.18,.0410,.0365],[.24,.0430,.0400],[.30,.0440,.0420],[L,.0450,.0430]]; for(const [z,a,b] of R) sec.push({p:[0,-.001-z*.02,z],u:[a,0,0],v:[0,b,0],e:2.1});
 const sg=T.loft(sec,{n:30,steps:5}); const n=sg.attributes.position.count; sg.setAttribute('aB',sg.attributes.position.clone()); for(const k of ['aL','aI','aK']) sg.setAttribute(k,new THREE.BufferAttribute(new Float32Array(n*3).fill(.5),3)); const f=new Float32Array(n*2); for(let i=0;i<n;i++) f[i*2+1]=sg.attributes.position.getY(i)<.01?.8:.3; sg.setAttribute('aF',new THREE.BufferAttribute(f,2)); const s=new THREE.Mesh(sg,mats.skin); s.frustumCulled=false; g.add(s);
 const at=(z)=>{ for(let i=0;i<R.length-1;i++) if(z<=R[i+1][0]){ const t=(z-R[i][0])/(R[i+1][0]-R[i][0]); return [R[i][1]+(R[i+1][1]-R[i][1])*t,R[i][2]+(R[i+1][2]-R[i][2])*t]; } return [R[8][1],R[8][2]]; };
 const tube=(z0,z1,add,mat,o)=>{ o=o||{}; const S=[],k=o.k||9; for(let i=0;i<=k;i++){ const t=i/k,z=z0+(z1-z0)*t,[a,b]=at(z),w=add+(o.w?o.w(t):0); S.push({p:[0,-.001-z*.02,z],u:[a+w,0,0],v:[0,b+w,0],e:2.1,c:o.c||[1,1,1]}); } const m=new THREE.Mesh(T.loft(S,{n:36,steps:3,uv:o.uv||[5,5],rough:o.rough||0,rf:o.rf||60}),mat); m.frustumCulled=false; g.add(m); return m; };
 const strap=(z,w,add,mat)=>{ const m=tube(z-w/2,z+w/2,add,mat,{k:4,uv:[7,7],w:t=>-.0009*Math.abs(t*2-1)**4}); return m; };
 const buckle=(z,add)=>{ const [a,b]=at(z); const m=new THREE.Mesh(new THREE.TorusGeometry(.0085,.0014,6,4),mats.brass); m.rotation.set(-Math.PI/2,0,Math.PI/4); m.position.set(.004,b+add-z*.02-.0002,z); m.scale.set(1,1,1); g.add(m); };
 if(style==='naufrago'){ tube(.105,.62,.005,mats.linen,{rough:.0045,rf:42,uv:[4,4],k:14,w:t=>.0025+.004*Math.sin(t*3)+(t<.08?.0025*(1-t/.08):0)}); // manica di lino arrotolata
  tube(.098,.128,.0085,mats.linen,{rough:.0030,rf:55,uv:[4,4],w:t=>.004*Math.sin(t*Math.PI)}); for(let i=0;i<4;i++) strap(.018+i*.0058,.0064,.0022+(i%2)*.0006,mats.rope2); }
 return g; };
// superficie più fitta e tonda (tassellazione di Phong)
MN.subdiv=(g)=>{ const P=g.attributes.position,N=g.attributes.normal,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight,I=g.index.array,p=[...P.array],n=[...N.array],si=[...SI.array],sw=[...SW.array],mp={},ix=[]; const a=new V(),b=new V(),na=new V(),nb=new V(),m=new V(),t1=new V(); const mid=(i,j)=>{ const k=i<j?i+'_'+j:j+'_'+i; if(mp[k]!==undefined) return mp[k]; a.set(p[i*3],p[i*3+1],p[i*3+2]); b.set(p[j*3],p[j*3+1],p[j*3+2]); na.set(n[i*3],n[i*3+1],n[i*3+2]).normalize(); nb.set(n[j*3],n[j*3+1],n[j*3+2]).normalize(); m.addVectors(a,b).multiplyScalar(.5); const d1=t1.subVectors(m,a).dot(na),d2=t1.subVectors(m,b).dot(nb); m.addScaledVector(na,-d1*.36).addScaledVector(nb,-d2*.36); p.push(m.x,m.y,m.z); na.add(nb).normalize(); n.push(na.x,na.y,na.z); const w={}; for(const q of [i,j]) for(let e=0;e<4;e++){ const x=sw[q*4+e]; if(x) w[si[q*4+e]]=(w[si[q*4+e]]||0)+x/2; } const L=Object.entries(w).sort((x,y)=>y[1]-x[1]).slice(0,4),T=L.reduce((s,x)=>s+x[1],0); for(let e=0;e<4;e++){ si.push(L[e]?+L[e][0]:0); sw.push(L[e]?L[e][1]/T:0); } return (mp[k]=p.length/3-1); }; for(let i=0;i<I.length;i+=3){ const A=I[i],B=I[i+1],C=I[i+2],x=mid(A,B),y=mid(B,C),z=mid(C,A); ix.push(A,x,z,x,B,y,z,y,C,x,y,z); } const o=new THREE.BufferGeometry(); o.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); o.setAttribute('normal',new THREE.Float32BufferAttribute(n,3)); o.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4)); o.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4)); o.setIndex(ix); return o; };
MN.mats=()=>{ const A=G.ACG&&G.ACG.on?G.ACG.tex:{}; const std=(k,c,x,liscio)=>{ const a=A[k],cl=t=>{ if(!t) return null; const q=t.clone(); q.needsUpdate=true; q.wrapS=q.wrapT=THREE.RepeatWrapping; q.repeat.set(x,x); return q; }; return new THREE.MeshStandardMaterial({map:a?cl(a.map):null,normalMap:a?cl(a.normal):null,roughnessMap:a?cl(a.rough):null,color:new THREE.Color(...(a?c:liscio)),roughness:1,vertexColors:true}); }; const S=G.settings,pr=S.preset==='custom'?S.basePreset:S.preset; return {skin:MN.skin([.40,.235,.150],G.lowQ()||pr==='patata'),linen:std('fabric',[1.30,1.06,.74],1.2,[.155,.120,.080]),rope2:std('rope',[.75,.65,.5],2,[.19,.115,.045])}; };
// braccio completo: mano + avambraccio che punta al gomito
MN.make=async(b64,style,mats)=>{ const H=await MN.load(b64); H.userData.mesh.material=mats.skin; const R=new THREE.Group(); R.add(H); const a=MN.arm(style,mats); R.add(a); R.userData={H,arm:a,elbow:new V()}; return R; };
// p,q = polso (spazio camera); e = gomito
MN.place=(R,p,q,e)=>{ const {H,arm}=R.userData; H.position.copy(p); H.quaternion.copy(q); arm.position.copy(p); const z=e.clone().sub(p).normalize(); const y=ay.clone().applyQuaternion(q); const zH=az.clone().applyQuaternion(q); y.addScaledVector(z,-y.dot(z)).normalize(); const x=y.clone().cross(z); const m=new M4().makeBasis(x,y,z); arm.quaternion.setFromRotationMatrix(m); H.userData.fa.quaternion.copy(q).invert().multiply(arm.quaternion); };

// direzione dell'avambraccio: quella della mano, con al massimo una piega piccola del polso
MN.straight=(hz,p,elbow,mx)=>{ const d=elbow.clone().sub(p).normalize(),a=hz.angleTo(d); if(a<1e-4) return p.clone().add(hz); const k=Math.min(1,(mx===undefined?.14:mx)/a),x=hz.clone().cross(d).normalize(); return p.clone().add(hz.clone().applyAxisAngle(x,a*k)); };
MN.G0=new V(0,-.0335,-.080);
MN.grip=(R,toolP,toolQ,along,elbow,o)=>{ o=o||{}; const side=R.userData.H.userData.side,Y=ay.clone().applyQuaternion(toolQ),gp=Y.clone().multiplyScalar(along).add(toolP); if(o.off) gp.add(o.off); const z=elbow.clone().sub(gp).normalize(),b=Math.asin(z.dot(Y)),le=Math.max(o.lo===undefined?-.55:o.lo,Math.min(o.hi===undefined?.55:o.hi,b)); const zp=z.addScaledVector(Y,-z.dot(Y)).normalize(); if(o.fix){ // presa ferma: la mano segue il manico e gira attorno ad esso solo di poco rispetto a quando è a riposo
  if(!MN.rest) MN.last={Y:Y.clone(),z:zp.clone()}; else { const zt=MN.rest.z.clone().applyQuaternion(new Q().setFromUnitVectors(MN.rest.Y,Y)); const ph=Math.atan2(zt.clone().cross(zp).dot(Y),zt.dot(zp)); zp.copy(zt).applyAxisAngle(Y,o.fix*Math.tanh(ph/o.fix)); } }
 if(o.roll) zp.applyAxisAngle(Y,o.roll); const hz=zp.clone().multiplyScalar(Math.cos(le)).addScaledVector(Y,Math.sin(le)),th=Y.clone().multiplyScalar(Math.cos(le)).addScaledVector(zp,-Math.sin(le)); const hx=th.multiplyScalar(side),hy=hz.clone().cross(hx); const q=new Q().setFromRotationMatrix(new M4().makeBasis(hx,hy,hz)); const g=(o.g||MN.G0).clone().applyQuaternion(q); gp.sub(g); MN.place(R,gp,q,MN.straight(hz,gp,elbow,o.mx)); };
// mano libera: punto tenuto (nel palmo), direzione delle dita e del palmo
MN.free=(R,pt,f,n,elbow,g,k)=>{ k=k===undefined?.8:k; const hz=elbow.clone().sub(pt).normalize().multiplyScalar(k).addScaledVector(f.clone().normalize(),k-1).normalize(),hy=n.clone().negate(); hy.addScaledVector(hz,-hy.dot(hz)).normalize(); const hx=hy.clone().cross(hz); const q=new Q().setFromRotationMatrix(new M4().makeBasis(hx,hy,hz)); const w=pt.clone().sub((g||new V(0,-.045,-.085)).applyQuaternion(q)); MN.place(R,w,q,MN.straight(hz,w,elbow,k<.5?.5:.14)); };
/* ---------------- nel gioco ---------------- */
const FIX={fix:.5,lo:-.85,hi:.55,mx:.30},eR=new V(.40,-.50,.02),eL=new V(-.34,-.52,.02),_e=new V(); let caldo=0,file=null;
// i modelli si scaricano all'avvio, in sottofondo; le mani si montano prima di preparare gli shader, così il primo colpo non fa scatti
MN.scarica=()=>file||(file=Promise.all(['destra','sinistra'].map(async n=>{ const r=await fetch('assets/models/mani/'+n+'.glb'); if(!r.ok) throw new Error(n+' '+r.status); return r.arrayBuffer(); })).catch(e=>{ console.warn('mani non caricate',e); return null; }));
MN.init=async(P)=>{ if(MN.va) return; MN.va=true; try { const fs=await MN.scarica(); if(!fs) return; const [d,s]=fs,m=MN.mats(); const R=await MN.make(d,'naufrago',m),L=await MN.make(s,'naufrago',m); MN.g=new THREE.Group(); MN.g.visible=false; MN.g.add(R,L); MN.g.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=false; } }); MN.pose(R.userData.H,MN.P.manico); MN.R=R; MN.L=L; P.vm.add(MN.g); MN.pronte=true; G.Mosso.extra.push(()=>MN.g.visible&&caldo>3?[R,L].filter(x=>x.visible).flatMap(x=>[[x.userData.H,BM],[x.userData.arm,BA]]):[]); } catch(e){ console.warn('mani non caricate',e); } };
const BM={lo:new V(-.07,-.08,-.20),hi:new V(.07,.06,.02)},BA={lo:new V(-.07,-.08,0),hi:new V(.07,.07,.62)};
const gomito=(b,T,f,s)=>{ const x=T.x/f,y=T.y/Math.sqrt(f); return _e.set((b.x+x*(s?.45:.10))*f,b.y+y*.35+.1,b.z+(T.z+.45)*.4).clone(); };
// T: dove si impugna, q: come è girato il manico, m: quanto più su sta la destra, w: 0 sinistra giù, 1 sul manico; una = coltello
MN.tieni=(T,q,m,w,una,f,nuovo)=>{ if(!MN.pronte) return; if(caldo<4){ caldo++; } MN.g.visible=true; MN.g.scale.setScalar(1);
 if(nuovo) MN.rest=MN.last=null; MN.grip(MN.R,T,q,m,una?_e.set(.40*f+(T.x/f-.25)*.5,-.50+(T.y+.25)*.4,.02+(T.z+.45)*.4).clone():gomito(eR,T,f),FIX); if(nuovo){ MN.rest=MN.last; }
 const L=MN.L; L.visible=!una&&w>.02; if(!L.visible) return; if(MN.wl!==w){ MN.wl=w; MN.pose(L.userData.H,MN.mix(MN.P.aperta,MN.P.manico,Math.max(0,w*2-1))); } MN.grip(L,T,q,-.045,gomito(eL,T,f,1),{lo:-1.15,hi:1.15,mx:.35}); if(w<1){ const u=1-w; for(const c of L.children){ c.position.x-=.30*u; c.position.y-=.42*u; c.position.z+=.06*u; } } };
// senza attrezzo adatto: nascoste (i primi fotogrammi le disegna minuscole, per preparare i materiali senza scatti)
MN.via=()=>{ if(!MN.pronte) return; if(caldo<4){ caldo++; MN.g.visible=true; MN.g.scale.setScalar(1e-4); MN.g.position.set(0,0,-1); MN.R.visible=MN.L.visible=true; return; } MN.g.position.set(0,0,0); MN.g.visible=false; };
})();
