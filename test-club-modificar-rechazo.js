// Prueba e2e del Club: modificar una reserva (sin poder cancelarla) y del
// correo a los profesionales. Corre con: node test-club-modificar.js
// (requiere un servidor estático en :8765 y playwright).
const { chromium } = require('playwright'); const fs = require('fs');
const BID='b0000000-0000-0000-0000-000000000001', CID='c0000000-0000-0000-0000-000000000001', RID='11111111-1111-1111-1111-111111111111';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:420,height:900}});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const rpcs=[], posts=[];
 const manana=new Date(Date.now()+864e5*3).toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route('**/api/avisar-modificacion-reserva',r=>{posts.push(JSON.parse(r.request().postData()));r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});});
 await p.route('**/api/enviar-confirmacion',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}));
 await p.route(/supabase\.co\/rest\//, async r=>{
  const req=r.request(), u=req.url(); const json=(o,st=200)=>r.fulfill({status:st,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
  const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
  if(/\/rest\/v1\/rpc\//.test(u)){ const body=req.postData()?JSON.parse(req.postData()):{}; rpcs.push({n:t,body});
   if(t==='get_club_vip_publico') return json([{ok:true,cliente_id:CID,nombre:'Matías',visitas:3,nivel:null,barberia:{id:BID,nombre:'Essentials',whatsapp:'+56912345678'}}]);
   if(t==='get_proximas_reservas_club') return json([{id:RID,fecha:globalThis.__F||manana,hora:globalThis.__H||'10:00:00',servicio:'Corte',profesional:'MARIO'}]);
   if(t==='modificar_reserva_club') return json({message:'Las reservas solo se pueden modificar hasta 2 horas antes de la hora agendada. Escríbele al negocio por WhatsApp'},400);
   return json([]); }
  const T={servicios:[{id:'s1',barberia_id:BID,nombre:'Corte',precio:10000,duracion_min:30,activo:true},{id:'s2',barberia_id:BID,nombre:'Barba',precio:8000,duracion_min:30,activo:true}],
   barberos:[{id:'p1',barberia_id:BID,nombre:'MARIO',activo:true},{id:'p2',barberia_id:BID,nombre:'FELIPE',activo:true}],
   barberias:{id:BID,nombre:'Essentials',whatsapp:'+56912345678'},horario_negocio:[],bloqueos_profesional:[],reservas_disponibilidad:[{hora:'10:00:00',barbero_nombre:'MARIO',duracion_min:30},{hora:'11:00:00',barbero_nombre:'MARIO',duracion_min:30}]};
  json(T[t]||[]); });
  const ahora=new Date(new Date().toLocaleString('en-US',{timeZone:'America/Santiago'})); const en1=new Date(ahora.getTime()+3600e3); globalThis.__F=en1.toLocaleDateString('en-CA'); globalThis.__H=String(en1.getHours()).padStart(2,'0')+':'+String(en1.getMinutes()).padStart(2,'0')+':00';
 await p.goto('http://localhost:8765/club.html?id='+BID+'&cliente='+CID);
 await p.waitForTimeout(1200);
 await p.evaluate(()=>cambiarTabTop('mis')); await p.waitForTimeout(500);
 const txt=await p.innerText('#mis-reservas');
 ok('a menos de 2 horas no ofrece modificar',!/Modificar día/.test(txt),txt);
 ok('ofrece escribirle al negocio con el profesional',/disponibilidad con Mario/.test(txt)&&/Escribir a Essentials/.test(txt),txt);
 const abiertos=[]; await p.exposeFunction('__wa',u=>abiertos.push(u)); await p.evaluate(()=>{ window.open=(u)=>{ window.__wa(u); return null; }; });
 await p.click('#mis-reservas button:has-text("Escribir a Essentials")'); await p.waitForTimeout(200);
 const msg=decodeURIComponent((abiertos[0]||'').split('text=')[1]||'');
 ok('el WhatsApp va al negocio con la hora, el servicio y el profesional',/wa\.me\/56912345678/.test(abiertos[0]||'')&&/Matías/.test(msg)&&/Corte con Mario/.test(msg)&&/disponibilidad con Mario/.test(msg),[abiertos[0],msg]);
 await p.evaluate(id=>iniciarModificacion(id),RID); await p.waitForTimeout(400);
 ok('si igual intenta modificar, se rechaza sin abrir el calendario',/No pudimos modificar/.test(await p.textContent('#r-success-title'))&&!(await p.isVisible('#r-sc-3')));
 ok('la pantalla dice que la hora sigue igual y a quién escribir',/sigue igual/.test(await p.innerText('#r-success-msg'))&&/Comunícate con Essentials/.test(await p.innerText('#r-success-msg')));
 ok('el botón es para escribir al negocio',/Escribir a Essentials/.test(await p.textContent('#r-btn-wa-confirmar')));
 await p.screenshot({path:'/home/claude/reservia/_rechazo.png'});
 // El servidor rechaza aunque la pantalla lo haya dejado pasar
 await p.evaluate(()=>{ rNuevaReserva(); }); globalThis.__F=manana; globalThis.__H='10:00:00';
 ok('al volver, el botón vuelve a ser confirmar por WhatsApp',/Confirmar por WhatsApp/.test(await p.textContent('#r-btn-wa-confirmar')));
 await p.evaluate(()=>cargarMisReservas&&cargarMisReservas()).catch(()=>{});
 await p.evaluate(async id=>{ MIS_RESERVAS=[{id,fecha:new Date(Date.now()+864e5*3).toLocaleDateString('en-CA',{timeZone:'America/Santiago'}),hora:'10:00:00',servicio:'Corte',profesional:'MARIO'}]; await iniciarModificacion(id); },RID); await p.waitForTimeout(600);
 await p.click('#r-lista-horarios .horario-btn:text-is("12:00")'); await p.click('#r-btn-s3'); await p.waitForTimeout(200);
 await p.click('#r-btn-confirmar'); await p.waitForTimeout(700);
 ok('si el servidor rechaza por las 2 horas, muestra el rechazo en vez de un error',/No pudimos modificar/.test(await p.textContent('#r-success-title')),await p.textContent('#r-success-title'));
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
 await b.close();
})();
