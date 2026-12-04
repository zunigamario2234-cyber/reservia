// Servicios destacados: "Más pedido" automático y etiqueta del dueño, en reservar y Club.
const { chromium } = require('playwright'); const fs=require('fs');
const BID='b0000000-0000-4000-8000-000000000001', CID='c0000000-0000-0000-0000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT='/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad';
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
const SERV=[{id:'s1',barberia_id:BID,nombre:'Corte Essentials',precio:15000,duracion_min:45,activo:true,orden:1,descripcion:'Corte con lavado'},
 {id:'s2',barberia_id:BID,nombre:'Essentials Plus',precio:26000,duracion_min:60,activo:true,orden:2},
 {id:'s3',barberia_id:BID,nombre:'Essential Black',precio:35000,duracion_min:90,activo:true,orden:3,etiqueta:'El más top'},
 {id:'s4',barberia_id:BID,nombre:'Essential Kids',precio:13000,duracion_min:30,activo:true,orden:4}];
const BARB=[{id:'p1',barberia_id:BID,nombre:'FELIPE',slug:'felipe',activo:true},{id:'p2',barberia_id:BID,nombre:'VICENTE',slug:'vicente',activo:true}];
async function pub(url,mp){
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900},deviceScaleFactor:2}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const rpcs=[];
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
  await p.route('**/api/**', r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await p.route(/supabase\.co\/(rest|auth)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
    if(/\/rpc\//.test(u)){ const body=JSON.parse(r.request().postData()||'{}'); rpcs.push({n:t,b:body}); if(t==='servicio_mas_pedido') return j(mp(body)); return j(null); }
    if(t==='barberias') return j({id:BID,nombre:'Essentials Studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#1F4A3A',intervalo_min:30});
    if(t==='servicios') return j(SERV); if(t==='barberos') return j(BARB);
    if(t==='barbero_servicios') return j(BARB.flatMap(x=>SERV.map(s=>({barbero_id:x.id,servicio_id:s.id,activo:true}))));
    j([]); });
  await p.goto(url); await p.waitForTimeout(1300);
  return {b,p,errs,rpcs};
}
(async()=>{
 // General
 { const {b,p,errs,rpcs}=await pub('http://localhost:8765/reservar.html?id='+BID,body=>body.p_barbero_nombre?'s2':'s1');
   const c=rpcs.find(x=>x.n==='servicio_mas_pedido');
   ok('general: pide el más pedido del negocio',c&&c.b.p_barbero_nombre==null,c);
   const tags=await p.evaluate(()=>[...document.querySelectorAll('#lista-servicios .servicio-card')].map(c=>[c.querySelector('.servicio-nombre').textContent,[...c.querySelectorAll('.sv-tag')].map(t=>t.textContent).join('|')]));
   ok('Corte Essentials con "Más pedido"',tags.find(t=>t[0]==='Corte Essentials')[1]==='Más pedido',tags);
   ok('Black con la etiqueta del dueño',tags.find(t=>t[0]==='Essential Black')[1]==='El más top',tags);
   const orden=tags.map(t=>t[0]);
   ok('los destacados van primero: Más pedido, después los con etiqueta',orden[0]==='Corte Essentials'&&orden[1]==='Essential Black'&&orden[2]==='Essentials Plus'&&orden[3]==='Essential Kids',orden);
 ok('los demás sin etiqueta',tags.find(t=>t[0]==='Essential Kids')[1]==='',tags);
   ok('franja visible con el destacado',await p.isVisible('#sv-dest')&&/Más pedido/.test(await p.innerText('#sv-dest')));
   await p.screenshot({path:SHOT+'/dest-general.png'});
   await p.waitForTimeout(3700);
   ok('la franja va mostrando el siguiente',/El más top/.test(await p.innerText('#sv-dest'))&&/Essential Black/.test(await p.innerText('#sv-dest')),await p.innerText('#sv-dest'));
   await p.click('#sv-dest'); await p.waitForTimeout(300);
   ok('tocar la franja elige ese servicio',await p.evaluate(()=>SEL.servicio&&SEL.servicio.id==='s3'));
   ok('general sin errores',errs.length===0,errs); await b.close(); }
 // Link de profesional
 { const {b,p,errs,rpcs}=await pub('http://localhost:8765/reservar.html?id='+BID+'&profesional=p1',body=>body.p_barbero_nombre==='FELIPE'?'s2':'s1');
   const c=rpcs.find(x=>x.n==='servicio_mas_pedido');
   ok('link de Felipe: pide su más pedido',c&&c.b.p_barbero_nombre==='FELIPE',c);
   const t=await p.evaluate(()=>document.querySelector('#sv-s2 .sv-tag')?.textContent);
   ok('dice "Más pedido con Felipe"',t==='Más pedido con Felipe',t);
   ok('en el link del profesional su más pedido va primero',await p.evaluate(()=>document.querySelector('#lista-servicios .servicio-card').id==='sv-s2'));
   await p.screenshot({path:SHOT+'/dest-felipe.png'});
   ok('link profesional sin errores',errs.length===0,errs); await b.close(); }
 // Sin más pedido (apagado o pocas reservas): solo la etiqueta del dueño
 { const {b,p,errs}=await pub('http://localhost:8765/reservar.html?id='+BID,()=>null);
   ok('sin más pedido: solo la etiqueta del dueño',await p.evaluate(()=>document.querySelectorAll('#lista-servicios .sv-tag').length===1)&&/El más top/.test(await p.innerText('#sv-dest')));
   ok('sin errores',errs.length===0,errs); await b.close(); }
 // Club
 { const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
   await p.route(/supabase\.co\/rest\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
     if(t==='servicio_mas_pedido') return j('s1');
     if(t==='get_club_vip_publico') return j([{cliente_id:CID,barberia_id:BID,nombre:'Luis',total_visitas:2,nivel:'Miembro'}]);
     if(t==='servicios') return j(SERV); if(t==='barberos') return j(BARB);
     if(t==='barberias') return j([{id:BID,nombre:'Essentials Studio',rubro:'Barbería',modo_tema:'claro'}]);
     j([]); });
   await p.goto('http://localhost:8765/club.html?id='+BID+'&cliente='+CID); await p.waitForTimeout(1300);
   await p.evaluate(()=>{ if(typeof cambiarTabTop==='function') cambiarTabTop('reservar'); }); await p.waitForTimeout(500);
   const tags=await p.evaluate(()=>[...document.querySelectorAll('#r-lista-servicios .sv-tag')].map(t=>t.textContent));
   ok('Club: muestra Más pedido y la etiqueta del dueño',tags.includes('Más pedido')&&tags.includes('El más top'),tags);
   ok('Club: franja de destacados',await p.evaluate(()=>!document.getElementById('r-sv-dest').hidden));
   ok('Club sin errores',errs.length===0,errs); await b.close(); }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
