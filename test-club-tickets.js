// Club: tickets timbrados hacia el próximo nivel (orden por visitas, no por "orden").
const { chromium } = require('playwright'); const fs = require('fs');
const BID='b0000000-0000-0000-0000-000000000001', CID='c0000000-0000-0000-0000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT=process.env.SHOT_DIR||null;
// Niveles de Essentials, con el "orden" desordenado tal como están en la base.
const NIV=[{id:'n1',orden:1,nombre:'Plata',visitas_minimas:5,beneficio:'Perfilado de Cejas'},{id:'n2',orden:2,nombre:'Oro',visitas_minimas:10,beneficio:'Skin care 4 pasos'},{id:'n3',orden:5,nombre:'Bronce',visitas_minimas:3,beneficio:null},{id:'n4',orden:4,nombre:'Miembro',visitas_minimas:1,beneficio:'Ya perteneces a nuestro club Vip'},{id:'n5',orden:3,nombre:'Diamante',visitas_minimas:20,beneficio:'Corte de cabello Gratis'}];
async function abrir(visitas,tema){
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900},deviceScaleFactor:SHOT?2:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message)); let ordenPedido='';
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
 await p.route(/supabase\.co\/rest\//, async r=>{
  const u=r.request().url(); const json=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
  const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
  if(t==='get_club_vip_publico') return json([{cliente_id:CID,barberia_id:BID,nombre:'Luis',total_visitas:visitas,nivel:visitas>=3?'Bronce':visitas>=1?'Miembro':'Sin nivel'}]);
  if(t==='get_club_visitas_fechas') return json(Array.from({length:visitas},(_,i)=>({fecha:`2026-1${i%2}-0${i+1}`,servicio:'Corte'})));
  if(t==='niveles_vip'){ ordenPedido=u; const ordenados=NIV.slice().sort((a,b)=>/order=visitas_minimas/.test(u)?a.visitas_minimas-b.visitas_minimas:a.orden-b.orden); return json(ordenados); }
  if(t==='barberias') return json([{id:BID,nombre:'Essentials Studio',rubro:'Barbería / Peluquería / Centro de estética',modo_tema:tema||'claro',color_marca:'#7B8D76'}]);
  return json([]); });
 await p.goto('http://localhost:8765/club.html?id='+BID+'&cliente='+CID); await p.waitForTimeout(1300);
 return {p,b,errs,orden:()=>ordenPedido};
}
(async()=>{
 let {p,b,errs,orden}=await abrir(2);
 let r=await p.evaluate(()=>({tit:[...document.querySelectorAll('.tk-tit')].map(x=>x.textContent),tk:document.querySelectorAll('.tk').length,ok:document.querySelectorAll('.tk.ok').length,falta:document.querySelector('.tk-falta')?.textContent,premio:document.querySelector('.tk-premio')?.textContent,txt:document.getElementById('contenido').textContent}));
 ok('Pide los niveles por visitas mínimas',/order=visitas_minimas/.test(orden()),orden());
 ok('Con 2 cortes el próximo es Bronce (no Plata)',r.tit[0]==='Rumbo a Bronce',r.tit);
 ok('Tickets: 2 de 3 timbrados (desde Miembro)',r.tk===2&&r.ok===1||r.tk===3&&r.ok===2,r);
 ok('Dice cuánto falta',/Te falta 1 corte/.test(r.falta),r.falta);
 ok('Siguiente: Plata con su premio',r.tit[1]==='Después: Plata'&&/3 cortes/.test(r.premio)&&/Perfilado de Cejas/.test(r.premio),r);
 ok('Lo que viene: Oro y Diamante',/Lo que viene/.test(r.txt)&&/Oro/.test(r.txt)&&/Diamante/.test(r.txt)&&/Corte de cabello Gratis/.test(r.txt));
 if(SHOT) await p.screenshot({path:SHOT+'/club-tickets.png',fullPage:true});
 ok('sin errores',errs.length===0,errs); await b.close();
 ({p,b,errs}=await abrir(12));
 r=await p.evaluate(()=>({tit:[...document.querySelectorAll('.tk-tit')].map(x=>x.textContent),tk:document.querySelectorAll('.tk').length,ok:document.querySelectorAll('.tk.ok').length}));
 ok('Con 12 cortes: rumbo a Diamante, 2 de 10 timbrados',r.tit[0]==='Rumbo a Diamante'&&r.tk===10&&r.ok===2,r);
 ok('sin errores (12)',errs.length===0,errs); await b.close();
 ({p,b,errs}=await abrir(25));
 r=await p.evaluate(()=>({tk:document.querySelectorAll('.tk-card').length,txt:document.getElementById('contenido').textContent}));
 ok('Nivel máximo: sin tickets y lo celebra',r.tk===0&&/nivel máximo/.test(r.txt),r.tk);
 await b.close();
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
