// Agenda: tocar un profesional abre su semana completa (lunes a domingo).
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const T={
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol:'dueno'}],
 barberias:[{id:BID,slug:'essentials-studio',nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Felipe',slug:'felipe',activo:true,comision_pct:50},{id:'b2',barberia_id:BID,nombre:'Mario',slug:'mario',activo:true,comision_pct:50}],
 horario_negocio:[], bloqueos_profesional:[],
 visitas:[{id:'v1',barberia_id:BID,fecha:'2026-12-15',hora:'11:00',cliente_id:'c1',barbero_nombre:'Felipe',servicio:'Corte',valor:12000,propina:0,metodo_pago:'Efectivo',estado:'Atendida'}],
 reservas:[
  {id:'r1',barberia_id:BID,fecha:'2026-12-19',hora:'15:00',nombre_cliente:'Luis',barbero_nombre:'Felipe',servicio:'Corte',estado:'Pendiente',procesado:false,fuente:'Web propia'},
  {id:'r2',barberia_id:BID,fecha:'2026-12-14',hora:'10:00',nombre_cliente:'Ana',barbero_nombre:'Felipe',servicio:'Corte',estado:'Confirmada',procesado:false},
  {id:'r3',barberia_id:BID,fecha:'2026-12-16',hora:'12:00',nombre_cliente:'Otro',barbero_nombre:'Mario',servicio:'Corte',estado:'Pendiente',procesado:false},
  {id:'r4',barberia_id:BID,fecha:'2026-12-21',hora:'12:00',nombre_cliente:'Próxima',barbero_nombre:'Felipe',servicio:'Corte',estado:'Pendiente',procesado:false}]
};
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1360,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const writes=[];
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage|functions)\//, async r=>{
   const req=r.request(); const u=req.url(); const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)) return json([]);
   if(req.method()!=='GET'){ writes.push({t,u:decodeURIComponent(u),b:JSON.parse(req.postData()||'null')}); return json([],204); }
   const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length});
 });
 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000}).catch(()=>res.push('FALLO no cargó el panel'));
 await p.evaluate(()=>{ nav('agenda'); document.getElementById('ag-fecha').value='2026-12-19'; renderAgenda(); }); await p.waitForTimeout(300);
 const dia=await p.evaluate(()=>[...document.querySelectorAll('#agenda-container .cal-col')].map(c=>c.dataset.barbero));
 ok('Vista día: una columna por profesional',dia.join()==='Felipe,Mario',dia);
 await p.click('.cal-hcell.ag-hprof[data-prof="Felipe"]'); await p.waitForTimeout(300);
 const sem=await p.evaluate(()=>({cols:[...document.querySelectorAll('#agenda-container .cal-col')].map(c=>c.dataset.fecha+'|'+c.dataset.barbero+'|'+[...c.querySelectorAll('.cal-block .cb-t')].map(x=>x.textContent.trim()).join('/')),
   head:[...document.querySelectorAll('.ag-hdia .cal-hnom')].map(x=>x.textContent),bar:document.querySelector('.ag-sem-bar')?.innerText||'',sel:document.getElementById('ag-profesional').value}));
 ok('Al tocar a Felipe se abre su semana: 7 días de lunes 14 a domingo 20',sem.cols.length===7&&sem.cols[0].startsWith('2026-12-14|Felipe')&&sem.cols[6].startsWith('2026-12-20|Felipe'),sem.cols);
 ok('Encabezados con día y fecha',sem.head[0]==='Lun 14 dic'&&sem.head[5]==='Sáb 19 dic',sem.head);
 ok('Cada día muestra sus citas de Felipe (reservas y atenciones)',/Ana/.test(sem.cols[0])&&/Juan/.test(sem.cols[1])&&/Luis/.test(sem.cols[4]||'')===false&&/Luis/.test(sem.cols[5]),sem.cols);
 ok('No muestra citas de otro profesional ni de otra semana',!sem.cols.some(c=>/Otro|Próxima/.test(c)),sem.cols);
 ok('Barra "Semana de Felipe" con botón para volver',/Semana de Felipe/.test(sem.bar)&&/Ver todos/.test(sem.bar),sem.bar);
 // Tocar una hora vacía del miércoles agenda ese día
 await p.evaluate(()=>{ const c=document.querySelector('.cal-col[data-fecha="2026-12-16"]'); const r=c.getBoundingClientRect(); agendaColClick({target:c,currentTarget:c,clientY:r.top+(14-8)*60*AG_PX_MIN}); }); await p.waitForTimeout(200);
 const m=await p.evaluate(()=>({f:document.getElementById('r-fecha').value,h:document.getElementById('r-hora').value,p:document.getElementById('r-profesional').value}));
 ok('Tocar una hora libre del miércoles abre la reserva de ese día con Felipe',m.f==='2026-12-16'&&m.h==='14:00'&&m.p==='Felipe',m);
 await p.evaluate(()=>closeM('m-reserva'));
 // Flechas avanzan una semana
 await p.evaluate(()=>agendaDia(1)); await p.waitForTimeout(200);
 const sig=await p.evaluate(()=>[...document.querySelectorAll('#agenda-container .cal-col')].map(c=>c.dataset.fecha+'|'+[...c.querySelectorAll('.cb-t')].map(x=>x.textContent).join('/')));
 ok('La flecha pasa a la semana siguiente',sig[0].startsWith('2026-12-21')&&/Próxima/.test(sig[0]),sig);
 // Mover reserva a otro día
 await p.evaluate(()=>agendaDia(-1)); await p.waitForTimeout(200);
 await p.evaluate(()=>moverCita('reserva','r1','16:00','Felipe','2026-12-20')); await p.waitForTimeout(300);
 const w=writes.find(x=>x.t==='reservas');
 ok('Arrastrar una reserva a otro día cambia fecha y hora',w&&w.b.fecha==='2026-12-20'&&w.b.hora==='16:00',w);
 writes.length=0;
 await p.evaluate(()=>moverCita('visita','v1','12:00','Felipe','2026-12-18')); await p.waitForTimeout(300);
 ok('Una atención cobrada no se pasa a otro día',!writes.some(x=>x.t==='visitas'),writes);
 // Tocar un día vuelve a la vista de ese día con todos
 await p.click('.ag-hdia:has-text("Mié 16")',{timeout:3000}); await p.waitForTimeout(300);
 const v=await p.evaluate(()=>({f:document.getElementById('ag-fecha').value,sel:document.getElementById('ag-profesional').value,cols:[...document.querySelectorAll('#agenda-container .cal-col')].map(c=>c.dataset.barbero)}));
 ok('Tocar un día abre ese día con todos los profesionales',v.f==='2026-12-16'&&v.sel===''&&v.cols.join()==='Felipe,Mario',v);
 await p.click('.cal-hcell.ag-hprof[data-prof="Felipe"]'); await p.waitForTimeout(300);
 await p.screenshot({path:'/tmp/agenda-semana.png'});
 // Mobile: un día a la vez, parte en el día elegido
 await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>{ agVerSemana(''); document.getElementById('ag-fecha').value='2026-12-19'; agVerSemana('Felipe'); }); await p.waitForTimeout(300);
 const mob=await p.evaluate(()=>({n:document.getElementById('ag-mobile-name').textContent,vis:[...document.querySelectorAll('.cal-col')].filter(c=>getComputedStyle(c).display!=='none').map(c=>c.dataset.fecha)}));
 ok('En el celular se ve un día a la vez, partiendo por el elegido',mob.n==='Sáb 19 dic'&&mob.vis.join()==='2026-12-19',mob);
 await p.screenshot({path:'/tmp/agenda-semana-movil.png'});
 ok('Sin errores de JavaScript',errs.length===0,errs);
 console.log(res.join('\n')); await b.close(); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
