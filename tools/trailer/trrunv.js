await p.evaluate(fs.readFileSync('trlib.js','utf8'));
await p.evaluate(()=>{ const c=F.cam; F.cam=(a,b,f,r)=>c(a,b,Math.min(86,f*1.22),r); });
const M=(f,a)=>p.evaluate(f,a); const ONLY=(process.env.ONLY||'').split(',').filter(Boolean), OUT=process.env.OUT||'tr/b_'; let cur=null;
const S=async(name,seed,fn)=>{ if(ONLY.length&&!ONLY.some(o=>name===o||(o.endsWith('*')&&name.startsWith(o.slice(0,-1))))) return; try{ if(cur!==seed){ await M((s)=>{ CAM=null; PUP.length=0; F.bp=[];F.an=[];F.ob=[]; T.start(s,.40); T.fr(5); },seed); cur=seed; }
 await M(()=>{ F.clean(); F.wx('sereno'); }); const r=await M(fn); if(r===null){ lg(name,'NIENTE'); return; } const u=await M(()=>{ G.UI.hideMenu(); F.hide(); for(const n of G.Structures.npcs||[]) n.tag&&(n.tag.visible=false); G.noRender=false; G.frame(performance.now(),.02); G.frame(performance.now(),.02); return G.renderer.domElement.toDataURL('image/jpeg',.95); }); fs.writeFileSync(OUT+name+'.jpg',Buffer.from(u.split(',')[1],'base64')); lg(name,JSON.stringify(r)||''); }catch(e){ lg(name,'ERRORE',e.message.slice(0,500)); } };
await eval('(async()=>{'+fs.readFileSync('trshots.js','utf8')+'})()');
