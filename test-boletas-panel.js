// Boletas en el panel: modo asistido (por emitir → anotar folio) y SII directo (clave del local, honorarios).
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',boletas_proveedor:'sii',boletas_modo:'dos',boletas_tipo_dte:39,boletas_emisor_ref:'76123456-0',boletas_enviar_correo:true,rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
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
 const {p,b,errs}=await sesion('dueno');
 const api=[]; await p.route(/\/api\/boletas$/, async r=>{ const body=JSON.parse(r.request().postData()||'{}'); api.push(body);
   if(body.accion==='anotar_folio') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,boleta:{id:body.boletaId,estado:'emitida',folio:body.folio}})});
   if(body.accion==='guardar_credencial') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,guardada:true,rut_visible:'•••678-5'})});
   if(body.accion==='emitir') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,boletas:[
     {id:'n1',emisor:'local',barbero_id:null,emisor_ref:'76123456-0',tipo_dte:39,monto_total:6000,detalle:'Corte clásico',cliente_nombre:'Juan Pérez',estado:'por_emitir',error:'Emisión automática aún no activada: emítela en el SII y anota el folio.'},
     {id:'n2',emisor:'profesional',barbero_id:'b1',emisor_ref:'11111111-1',tipo_dte:0,monto_total:9000,detalle:'Corte clásico',estado:'por_emitir',error:null}]})});
   return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"procesadas":0}'}); });
 // Configuración (Impuestos)
 await p.evaluate(()=>{ nav('impuestos'); document.getElementById('bol-cfg').open=true; }); await p.waitForTimeout(300);
 const cfg=await p.evaluate(async()=>{ bolRender(); await new Promise(r=>setTimeout(r,400));
   return {prov:document.getElementById('bol-proveedor').value, lbl:document.getElementById('bol-ref-lbl').textContent, local:document.getElementById('bol-sii-local').style.display!=='none',
     est:document.getElementById('bol-sii-local-estado').textContent, honor:document.getElementById('bol-ptipo-b1').value, th:document.getElementById('bol-profes-th-ref').textContent,
     claveCol:!!document.getElementById('bol-clave-est-b1'), formOculto:document.getElementById('bol-clave-form-b1').offsetParent===null,
     lista:document.getElementById('bol-lista').textContent}; });
 ok('SII directo: pide RUT del local y muestra la clave del usuario autorizado',cfg.prov==='sii'&&cfg.lbl==='RUT del local'&&cfg.local&&/•••456-0/.test(cfg.est),cfg);
 ok('Profesional con honorarios y columna de clave',cfg.honor==='0'&&cfg.th==='RUT del profesional'&&cfg.claveCol&&cfg.formOculto,cfg);
 ok('Lista muestra "Por emitir" y tipo honorarios',/Por emitir/.test(cfg.lista)&&/honorarios/.test(cfg.lista),cfg.lista);
 await p.fill('#bol-sii-rut','12.345.678-5'); await p.fill('#bol-sii-clave','miclave1');
 await p.evaluate(()=>bolGuardarClave('local')); await p.waitForTimeout(300);
 const g=api.find(x=>x.accion==='guardar_credencial');
 ok('Guardar clave del local va al servidor y limpia el campo',g&&g.titular==='local'&&g.rut==='12.345.678-5'&&g.clave==='miclave1'&&(await p.inputValue('#bol-sii-clave'))==='',g);
 // Anotar desde la lista
 await p.fill('#boll-folio-bo1','abc'); await p.evaluate(()=>bolAnotar('bo1','boll-folio-bo1')); await p.waitForTimeout(200);
 ok('Folio con letras no se envía',!api.some(x=>x.accion==='anotar_folio'));
 await p.fill('#boll-folio-bo1','4521'); await p.evaluate(()=>bolAnotar('bo1','boll-folio-bo1')); await p.waitForTimeout(300);
 ok('Anotar folio desde la lista',api.some(x=>x.accion==='anotar_folio'&&x.boletaId==='bo1'&&x.folio==='4521'));
 // Después de cobrar: ventana con montos
 await p.evaluate(()=>emitirBoletas({cobroId:'c1'})); await p.waitForTimeout(500);
 const mod=await p.evaluate(()=>({open:document.getElementById('m-bol-pend').classList.contains('open'),txt:document.getElementById('bol-pend-lista').textContent,n:document.querySelectorAll('#bol-pend-lista .bol-pend').length}));
 ok('Al cobrar se abre "Boletas por emitir" con las dos',mod.open&&mod.n===2,mod);
 ok('Muestra montos, tipo y RUT',/\$6\.000/.test(mod.txt)&&/\$9\.000/.test(mod.txt)&&/honorarios/.test(mod.txt)&&/76123456-0/.test(mod.txt)&&!/no activada/.test(mod.txt),mod.txt);
 await p.fill('#bolp-folio-n1','100'); await p.evaluate(()=>bolAnotar('n1','bolp-folio-n1')); await p.waitForTimeout(300);
 await p.fill('#bolp-folio-n2','200'); await p.evaluate(()=>bolAnotar('n2','bolp-folio-n2')); await p.waitForTimeout(300);
 const fin=await p.evaluate(()=>document.getElementById('m-bol-pend').classList.contains('open'));
 ok('Anotadas las dos, la ventana se cierra sola',!fin);
 await p.setViewportSize({width:390,height:800}); await p.evaluate(()=>emitirBoletas({cobroId:'c2'})); await p.waitForTimeout(400);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('En celular no se desborda',w.sw<=w.vw+1,w);
 await p.screenshot({path:'/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/bol-pend-movil.png'});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>/^FALLO/.test(x)).length+' fallos de '+res.length); await b.close();
})();
