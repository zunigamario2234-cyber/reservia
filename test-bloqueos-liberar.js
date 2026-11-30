// Liberar un día u horario dentro de un bloqueo (panel): ventana, validación, guardado y agenda.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte clásico',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true},{id:'b2',barberia_id:BID,nombre:'Felipe',activo:true}],
 horario_negocio:[], bloqueos_profesional:[{id:'k1',barberia_id:BID,profesional_id:'b1',tipo:'recurrente',fecha:null,dia_semana:1,hora_inicio:'11:00:00',hora_fin:'20:00:00',motivo:'Clases',activo:true,liberaciones:[],created_at:'2026-11-01T10:00:00Z'}],
 visitas:[
  {id:'v1',barberia_id:BID,fecha:hoy,hora:'10:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:12000,propina:1000,metodo_pago:'Efectivo',estado:'Atendida'},
  {id:'v2',barberia_id:BID,fecha:hoy,hora:'11:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:18000,propina:0,metodo_pago:'Débito',estado:'Atendida'},
  {id:'v3',barberia_id:BID,fecha:hoy,hora:'12:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:12000,propina:0,metodo_pago:'Gift card',estado:'Atendida'},
  {id:'v4',barberia_id:BID,fecha:hoy,hora:'13:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:15000,propina:0,metodo_pago:'Efectivo',estado:'Cancelada'},
  {id:'v5',barberia_id:BID,fecha:'2026-01-05',hora:'13:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:99000,propina:0,metodo_pago:'Efectivo',estado:'Atendida'}],
 cobro_productos:[
  {id:'p1',cobro_id:'k1',barberia_id:BID,producto_id:'i1',barbero_nombre:'Mario',cantidad:1,valor:9000,fecha:hoy,created_at:new Date().toISOString(),metodo_pago:'Efectivo'},
  {id:'p2',cobro_id:'k2',barberia_id:BID,producto_id:'i1',barbero_nombre:'Mario',cantidad:2,valor:5000,fecha:hoy,created_at:new Date().toISOString(),metodo_pago:null}],
 reservas:[{id:'r1',barberia_id:BID,fecha:hoy,hora:'15:00',nombre_cliente:'Luis',whatsapp_cliente:'+56911111111',barbero_nombre:'Mario',servicio:'Corte clásico',estado:'Pendiente',procesado:false,fuente:'Web propia'}],
 inventario:[{id:'i1',barberia_id:BID,codigo:'SH-1',nombre:'Shampoo',stock:5,stock_min:1,stock_max:10,costo_unitario:3000,precio_venta:9000}],
 inventario_recepcion:[{id:'i1',barberia_id:BID,codigo:'SH-1',nombre:'Shampoo',stock:5,precio_venta:9000}],
};}
const res=[]; const ok=(n,c,extra)=>{res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(extra)));};
async function sesion(rol,signupFalla){
 const T=datos(rol); const reqs=[]; const rpcs=[];
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1360,height:900}});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} window.__opened=[]; window.open=function(u){window.__opened.push(u);return {focus(){}}}; },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/supabase\.co\/(rest|auth|storage)\//, async r=>{
   const req=r.request(); const u=req.url();
   const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   if(/\/auth\/v1\/signup/.test(u)){ reqs.push('signup'); if(signupFalla) return json({code:422,msg:'User already registered'},422); return json({access_token:'a.b.c',token_type:'bearer',expires_in:3600,refresh_token:'r',user:{id:'newu',email:'x',aud:'authenticated',role:'authenticated'}}); }
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)){ const body=req.postData()?JSON.parse(req.postData()):{}; rpcs.push({n:t,body}); reqs.push('rpc:'+t);
     if(t==='listar_recepcion') return json([{id:'rx1',nombre:'Ana Caja',email:'ana@x.cl',desde:'2026-11-01T10:00:00Z'}]);
     return json([]); }
   if(req.method()!=='GET'){ return json([],204); }
   reqs.push('get:'+t);
   const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length});
 });
 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000}).catch(()=>res.push('FALLO no cargó el panel ('+rol+')'));
 await p.waitForTimeout(500);
 return {p,b,errs,reqs,rpcs};
}


(async()=>{
 const {p,b,errs}=await sesion('dueno');
 const patches=[]; p.on('request',r=>{ if(/bloqueos_profesional/.test(r.url())&&r.method()==='PATCH') patches.push({u:r.url(),b:JSON.parse(r.postData()||'{}')}); });
 await p.evaluate(()=>{nav('config');}); await p.waitForTimeout(200);
 await p.evaluate(()=>{const t=[...document.querySelectorAll('.tab')].find(x=>/Bloqueos/.test(x.textContent)); t&&t.click();}); await p.waitForTimeout(200);
 ok('hay botón Liberar',(await p.$$('#t-bloqueos button[title="Liberar un día u horario"]')).length===1);
 await p.click('#t-bloqueos button[title="Liberar un día u horario"]'); await p.waitForTimeout(200);
 const a=await p.evaluate(()=>({open:document.getElementById('m-liberar').classList.contains('open'),res:document.getElementById('lib-resumen').textContent,f:document.getElementById('lib-fecha').value,msg:document.getElementById('lib-msg').textContent}));
 const dowF=new Date(a.f+'T12:00:00').getDay();
 ok('abre con el bloqueo y propone el próximo lunes',a.open&&/Todos los lunes/i.test(a.res)&&dowF===1&&/quedará disponible completo/.test(a.msg),a);
 await p.fill('#lib-fecha','2026-12-08'); await p.evaluate(()=>libRevisar());
 const m2=await p.textContent('#lib-msg');
 ok('un martes avisa que no hay nada que liberar',/no aplica/.test(m2),m2);
 await p.evaluate(()=>guardarLiberacion()); await p.waitForTimeout(200);
 ok('no guarda un día que no está bloqueado',patches.length===0,patches);
 await p.fill('#lib-fecha','2026-12-07'); await p.evaluate(()=>libRevisar());
 await p.evaluate(()=>guardarLiberacion()); await p.waitForTimeout(300);
 ok('libera el lunes 7 completo',patches[0]&&/id=eq\.k1/.test(patches[0].u)&&JSON.stringify(patches[0].b.liberaciones)==='[{"fecha":"2026-12-07"}]',patches);
 // tramo
 await p.evaluate(()=>abrirLiberar('k1','2026-12-14')); await p.check('input[name=lib-modo][value=horas]'); await p.evaluate(()=>libRevisar());
 await p.fill('#lib-desde','15:00'); await p.fill('#lib-hasta','18:00'); await p.evaluate(()=>libRevisar());
 const m3=await p.textContent('#lib-msg');
 ok('tramo: explica qué queda libre',/de 15:00 a 18:00/.test(m3),m3);
 await p.evaluate(()=>guardarLiberacion()); await p.waitForTimeout(300);
 ok('guarda el tramo sin perder el lunes 7',patches[1]&&patches[1].b.liberaciones.length===2&&patches[1].b.liberaciones[1].desde==='15:00',patches[1]&&patches[1].b);
 const band=await p.evaluate(()=>({l7:agendaBandas('2026-12-07',[],S.bloqueos,'b1',540,1260).length,l14:agendaBandas('2026-12-14',[],S.bloqueos,'b1',540,1260).map(x=>[x.ini,x.fin]),l21:agendaBandas('2026-12-21',[],S.bloqueos,'b1',540,1260).length}));
 ok('agenda: lunes 7 libre, 14 partido, 21 bloqueado',band.l7===0&&JSON.stringify(band.l14)==='[[660,900],[1080,1200]]'&&band.l21===1,band);
 // tabla muestra liberados y se puede volver a bloquear
 await p.evaluate(()=>{ S.bloqueos[0].liberaciones=[{fecha:'2099-01-05'}]; renderBloqueos(); });
 const fila=await p.textContent('#t-bloqueos');
 ok('tabla muestra lo liberado',/Liberado: lunes 5 ene/.test(fila),fila);
 await p.evaluate(()=>abrirLiberar('k1')); await p.waitForTimeout(100);
 await p.click('#lib-lista button'); await p.waitForTimeout(300);
 ok('volver a bloquear quita la liberación',patches[2]&&patches[2].b.liberaciones.length===0,patches[2]);
 await p.setViewportSize({width:390,height:800}); await p.evaluate(()=>abrirLiberar('k1','2026-12-14')); await p.waitForTimeout(200);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('en celular no se desborda',w.sw<=w.vw+1,w);
 await p.screenshot({path:'/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/liberar.png'});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>/^FALLO/.test(x)).length+' fallos de '+res.length); await b.close();
})();
