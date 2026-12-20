// Panel en vivo: la línea de la hora avanza sola, cambio de día a medianoche,
// y al volver a la pantalla se traen de nuevo reservas y atenciones.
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
 const writes=[]; const gets={};
 await p.clock.install({time:new Date('2026-12-19T13:00:00-03:00')});
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage|functions)\//, async r=>{
   const req=r.request(); const u=req.url(); const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)) return json([]);
   if(req.method()!=='GET'){ writes.push({t,u:decodeURIComponent(u),b:JSON.parse(req.postData()||'null')}); return json([],204); }
   gets[t]=(gets[t]||0)+1; const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length});
 });

 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000}).catch(()=>res.push('FALLO no cargó el panel'));
 await p.evaluate(()=>{ nav('agenda'); document.getElementById('ag-fecha').value=ahoraEnChile().fecha; renderAgenda(); window.__renders=0; const o=window.renderAgenda; window.renderAgenda=function(){ window.__renders++; return o.apply(this,arguments); }; });
 const top=()=>p.evaluate(()=>{ const l=document.querySelector('#agenda-container .cal-now'); return l?Math.round(parseFloat(l.style.top)):null; });
 const px=await p.evaluate(()=>AG_PX_MIN), ini=await p.evaluate(()=>AG_START_HOUR);
 const t0=await top();
 ok('La línea parte en las 13:00',t0===Math.round((13*60-ini*60)*px),{t0});
 await p.clock.runFor(5*60*1000); await p.waitForTimeout(300);
 const t1=await top(), r1=await p.evaluate(()=>window.__renders);
 ok('5 minutos después la línea avanzó sola, sin redibujar la agenda',t1===Math.round((13*60+5-ini*60)*px)&&r1===0,{t1,r1});
 // Las reservas se revisan cada 2 minutos
 ok('Cada 2 minutos se revisan las reservas',(gets.reservas||0)>=3,gets);
 // Volver a la pantalla trae también las atenciones
 const vAntes=gets.visitas||0;
 T.visitas.push({id:'v9',barberia_id:BID,fecha:'2026-12-19',hora:'13:30',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte',valor:12000,propina:0,metodo_pago:'Efectivo',estado:'Atendida'});
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(400);
 const vis=await p.evaluate(()=>[...document.querySelectorAll('.cal-col[data-barbero="Mario"] .cb-t')].map(x=>x.textContent).join('/'));
 ok('Al volver a la pantalla se trae la atención cobrada en otro equipo',(gets.visitas||0)>vAntes&&/13:30/.test(vis),{v:gets.visitas,vis});
 // Antes de las 8:00 no hay línea; al llegar las 8 aparece sola
 await p.clock.setSystemTime(new Date('2026-12-20T07:59:00-03:00'));
 await p.clock.runFor(20000); await p.waitForTimeout(200);
 const d=await p.evaluate(()=>({f:document.getElementById('ag-fecha').value,l:document.querySelectorAll('.cal-now').length}));
 ok('Pasada la medianoche la agenda que mostraba hoy pasa sola al día nuevo',d.f==='2026-12-20',d);
 ok('Fuera del horario visible no hay línea',d.l===0,d);
 await p.clock.runFor(70000); await p.waitForTimeout(200);
 ok('A las 8:00 la línea aparece sola',(await top())===0,await top());
 // Si el usuario mira otro día, el cambio de día no se lo cambia
 await p.evaluate(()=>{ document.getElementById('ag-fecha').value='2026-12-24'; renderAgenda(); });
 await p.clock.setSystemTime(new Date('2026-12-21T09:00:00-03:00')); await p.clock.runFor(20000); await p.waitForTimeout(100);
 ok('Si estaba mirando otro día, se respeta',await p.evaluate(()=>document.getElementById('ag-fecha').value)==='2026-12-24');
 const src=fs.readFileSync('app.html','utf8');
 ok('Escucha en vivo las atenciones (visitas)',/table:'visitas',filter:'barberia_id=eq\.'/.test(src));
 ok('Sin errores de JavaScript',errs.length===0,errs);
 console.log(res.join('\n')); await b.close(); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
