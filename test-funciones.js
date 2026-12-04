// Botones maestros: admin.html enciende/apaga módulos y el panel los respeta.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',boletas_proveedor:'sii',boletas_modo:'dos',boletas_tipo_dte:39,boletas_emisor_ref:'76123456-0',boletas_enviar_correo:true,funciones_off:(global.FOFF||[]),rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte clásico',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true,boletas_tipo_dte:0,boletas_emisor_ref:'11111111-1'},{id:'b2',barberia_id:BID,nombre:'Felipe',activo:true}],
 horario_negocio:[], boletas:[{id:'bo1',barberia_id:BID,fecha:hoy,emisor:'profesional',barbero_id:'b1',monto_total:9000,estado:'por_emitir',folio:null,pdf_url:null,error:null,tipo_dte:0}], bloqueos_profesional:[{id:'k1',barberia_id:BID,profesional_id:'b1',tipo:'dia_completo',fecha:hoy,dia_semana:null,hora_inicio:null,hora_fin:null,motivo:'Trámite',activo:true,created_at:'2026-11-01T10:00:00Z'}],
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
     if(t==='boletas_credenciales_estado') return json([{titular:'local',barbero_id:null,rut_visible:'•••456-0',updated_at:'2026-11-29T10:00:00Z'}]);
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
 // ── admin.html ──
 { const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1100,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const rpcs=[];
   await p.addInitScript(([ref,uid])=>{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'a@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); },[REF,UID]);
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js'; return /supabase-js/.test(r.request().url())?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
   let OFF=['promos'];
   await p.route(/supabase\.co\//, r=>{ const u=r.request().url(); const m=u.match(/rpc\/(\w+)/); const body=JSON.parse(r.request().postData()||'{}'); const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
     if(/auth\/v1\/user/.test(u)) return j({id:UID});
     if(!m) return j([]); rpcs.push({n:m[1],body});
     if(m[1]==='es_admin') return j(true);
     if(m[1]==='admin_solicitudes') return j([]);
     if(m[1]==='admin_negocios') return j([{id:'n1',nombre:'Essentials Studio',email:'e@x.cl',plan:'pro',created_at:'2026-10-01T10:00:00Z',funciones_off:OFF,profesionales:3,ventas_30d:42,ultima_venta:'2026-12-03'}]);
     if(m[1]==='admin_set_funcion'){ OFF=body.p_activa?OFF.filter(x=>x!==body.p_funcion):OFF.concat(body.p_funcion); return j(OFF); }
     j(null); });
   await p.goto('http://localhost:8765/admin.html'); await p.waitForTimeout(1000);
   await p.click('[data-vista="negocios"]'); await p.waitForTimeout(300);
   const r=await p.evaluate(()=>({n:document.querySelectorAll('.funcs [role=switch]').length,promos:document.querySelector('[aria-label="Promociones de Essentials Studio"]')?.getAttribute('aria-checked'),bol:document.querySelector('[aria-label="Boletas de Essentials Studio"]')?.getAttribute('aria-checked'),txt:document.getElementById('lista-neg').textContent}));
   ok('Admin: 19 botones maestros por negocio',r.n===19,r.n);
   ok('Admin: refleja lo apagado (Promociones) y encendido (Boletas)',r.promos==='false'&&r.bol==='true',r);
   ok('Admin: muestra uso (profesionales y atenciones)',/3 profesionales/.test(r.txt)&&/42 atenciones/.test(r.txt),r.txt);
   await p.click('[aria-label="Boletas de Essentials Studio"]'); await p.waitForTimeout(200);
   ok('Apagar pide confirmación (primer toque no llama)',!rpcs.some(x=>x.n==='admin_set_funcion'));
   await p.click('[aria-label="Boletas de Essentials Studio"]'); await p.waitForTimeout(400);
   const c1=rpcs.find(x=>x.n==='admin_set_funcion');
   ok('Segundo toque apaga Boletas',c1&&c1.body.p_funcion==='boletas'&&c1.body.p_activa===false&&c1.body.p_barberia==='n1',c1);
   await p.click('[aria-label="Promociones de Essentials Studio"]'); await p.waitForTimeout(400);
   const c2=rpcs.filter(x=>x.n==='admin_set_funcion')[1];
   ok('Encender es de un toque',c2&&c2.body.p_funcion==='promos'&&c2.body.p_activa===true,c2);
   const est=await p.evaluate(()=>({b:document.querySelector('[aria-label="Boletas de Essentials Studio"]').getAttribute('aria-checked'),pr:document.querySelector('[aria-label="Promociones de Essentials Studio"]').getAttribute('aria-checked')}));
   ok('Interruptores quedan al día',est.b==='false'&&est.pr==='true',est);
   if(process.env.SHOT_DIR) await p.screenshot({path:process.env.SHOT_DIR+'/admin-funciones.png',fullPage:true});
   ok('Admin sin errores',errs.length===0,errs); await b.close(); }
 // ── Panel con módulos apagados ──
 global.FOFF=['boletas','gift','promos','inventario','vip','point','sueldos','costos','impuestos','mensajes','push','familia','recepcion','abonos','sucursales'];
 { const {p,b,errs}=await sesion('dueno');
   const api=[]; await p.route(/\/api\/boletas$/, r=>{ api.push(1); r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}); });
   const v=await p.evaluate(()=>{ const vis=s=>{ const e=document.querySelector(s); return !!e&&getComputedStyle(e).display!=='none'; };
     return {bol:vis('.sidebar .nav-item[data-page="boletas"]'),gift:vis('.sidebar .nav-item[data-page="gift"]'),promos:vis('.sidebar .nav-item[data-page="promos"]'),inv:vis('.sidebar .nav-item[data-page="inventario"]'),vip:vis('.sidebar .nav-item[data-page="vip"]'),caja:vis('.sidebar .nav-item[data-page="caja"]'),
       giftCobro:getComputedStyle(document.getElementById('cob-gift-det')).display, point:POINT.activo}; });
   ok('Panel: menús apagados ocultos y el resto visible',!v.bol&&!v.gift&&!v.promos&&!v.inv&&!v.vip&&v.caja,v);
   ok('Cobro sin gift card y Point apagado',v.giftCobro==='none'&&!v.point,v);
   const v2=await p.evaluate(()=>{ const vis=s=>{ const e=document.querySelector(s); return !!e&&getComputedStyle(e).display!=='none'; };
     return {sueldos:vis('.sidebar .nav-item[data-page="sueldos"]'),costos:vis('.sidebar .nav-item[data-page="costos"]'),imp:vis('.sidebar .nav-item[data-page="impuestos"]'),men:vis('.sidebar .nav-item[data-page="mensajes"]'),
       push:vis('#push-card')||getComputedStyle(document.getElementById('push-card')).display!=='none', familia:getComputedStyle(document.getElementById('r-para-nombre').closest('.fr')).display, recep:getComputedStyle(document.getElementById('recepcion-card')).display,
       abono:getComputedStyle([...document.querySelectorAll('.tab')].find(t=>/cfg-abono/.test(t.getAttribute('onclick')))).display, suc:getComputedStyle([...document.querySelectorAll('.tab')].find(t=>/cfg-suc/.test(t.getAttribute('onclick')))).display}; });
   ok('Panel: Sueldos, Costos, Impuestos, Mensajes, avisos, familia, recepción, abono y sucursales ocultos',!v2.sueldos&&!v2.costos&&!v2.imp&&!v2.men&&!v2.push&&v2.familia==='none'&&v2.recep==='none'&&v2.abono==='none'&&v2.suc==='none',v2);
   await p.evaluate(()=>nav('sueldos')); ok('Entrar a Sueldos apagado lleva al inicio',await p.evaluate(()=>document.querySelector('.page.active').id)==='p-dashboard');
   await p.evaluate(()=>nav('promos')); const pg=await p.evaluate(()=>document.querySelector('.page.active').id);
   ok('Entrar a una pantalla apagada lleva al inicio',pg==='p-dashboard',pg);
   await p.evaluate(()=>{ S.barberia.boletas_proveedor='sii'; emitirBoletas({cobroId:'k1'}); }); await p.waitForTimeout(300);
   ok('No emite boletas con la función apagada',api.length===0,api);
   ok('Panel sin errores',errs.length===0,errs); await b.close(); }
 global.FOFF=[];
 { const {p,b,errs}=await sesion('dueno');
   const v=await p.evaluate(()=>['boletas','gift','promos','inventario'].every(k=>getComputedStyle(document.querySelector(`.sidebar .nav-item[data-page="${k}"]`)).display!=='none'));
   ok('Sin nada apagado: todo visible como antes',v); await b.close(); }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
