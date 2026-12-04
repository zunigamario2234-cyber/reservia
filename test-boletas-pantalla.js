// Pantalla Boletas del panel: las del día agrupadas por cobro, folio sugerido y anotar.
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
 const SHOT=process.env.SHOT_DIR||null;
 const {p,b,errs}=await sesion('dueno');
 const api=[]; await p.route(/\/api\/boletas$/, async r=>{ const body=JSON.parse(r.request().postData()||'{}'); api.push(body); const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,...o})});
   if(body.accion==='folio_sugerido') return j({ultimo:'5004'});
   if(body.accion==='anotar_folio') return j({boleta:{id:body.boletaId,estado:'emitida',folio:body.folio}});
   j({}); });
 await p.evaluate(()=>{ const t=new Date().toISOString();
   S.barberos=[{id:'b1',nombre:'MARIO'},{id:'b2',nombre:'FELIPE'}];
 });
 await p.route(/supabase\.co\/rest\/v1\/boletas\?/, r=>{ const h=new Date(); r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([
   {id:'x1',created_at:h.toISOString(),fecha:'2026-12-01',cobro_id:'k2',emisor:'profesional',barbero_id:'b2',tipo_dte:0,monto_total:8500,detalle:'Corte',medio_pago:'EFECTIVO',cliente_nombre:'Tomás Rojas',cliente_correo:'t@x.cl',estado:'emitida',folio:'801',pdf_url:'https://loa.sii.cl/IMT/pdf/bhe_1-801.html',correo_enviado_at:null},
   {id:'x2',created_at:h.toISOString(),fecha:'2026-12-01',cobro_id:'k2',emisor:'local',barbero_id:null,tipo_dte:39,monto_total:8500,detalle:'Corte',medio_pago:'EFECTIVO',cliente_nombre:'Tomás Rojas',cliente_correo:'t@x.cl',estado:'por_emitir',folio:null,pdf_url:null,correo_enviado_at:null},
   {id:'x3',created_at:new Date(h-3600e3).toISOString(),fecha:'2026-12-01',cobro_id:'k1',emisor:'profesional',barbero_id:'b1',tipo_dte:0,monto_total:7500,detalle:'Corte Essentials',medio_pago:'PAGO_ELECTRONICO',cliente_nombre:'Felipe Rivera',cliente_correo:'f@x.cl',estado:'emitida',folio:'800',pdf_url:'https://loa.sii.cl/IMT/pdf/bhe_1-800.html',correo_enviado_at:h.toISOString()},
   {id:'x4',created_at:new Date(h-3600e3).toISOString(),fecha:'2026-12-01',cobro_id:'k1',emisor:'local',barbero_id:null,tipo_dte:39,monto_total:22990,detalle:'Corte Essentials, Productos',medio_pago:'PAGO_ELECTRONICO',cliente_nombre:'Felipe Rivera',cliente_correo:'f@x.cl',estado:'emitida',folio:'5003',pdf_url:null,correo_enviado_at:h.toISOString()}])}); });
 const menu=await p.evaluate(()=>!!document.querySelector('.sidebar .nav-item[data-page="boletas"]'));
 ok('Menú: aparece "Boletas"',menu);
 await p.evaluate(()=>nav('boletas')); await p.waitForTimeout(800);
 const r1=await p.evaluate(()=>({titulo:document.getElementById('page-title').textContent,cards:document.getElementById('blt-cards').textContent,lista:document.getElementById('blt-lista').textContent,n:document.querySelectorAll('#blt-lista > .card').length,pdf:document.querySelectorAll('#blt-lista a[href*="loa.sii.cl"]').length,sug:document.getElementById('blt-f-x2')?.value}));
 ok('Título Boletas y dos cobros agrupados',r1.titulo==='Boletas'&&r1.n===2,r1);
 ok('Resumen: 3 emitidas, 1 por anotar, 1 correo',/Boletas emitidas3/.test(r1.cards)&&/Pendientes1/.test(r1.cards)&&/Correos al cliente1/.test(r1.cards),r1.cards);
 ok('Honorarios con Ver PDF (2) y la del local "en E-Boleta"',r1.pdf===2&&/en E-Boleta/.test(r1.lista),r1);
 ok('Correo enviado / pendiente por cobro',/Correo enviado/.test(r1.lista)&&/Correo pendiente/.test(r1.lista),r1.lista);
 ok('Folio sugerido 5005 en la pendiente',r1.sug==='5005',r1);
 if(SHOT) await p.screenshot({path:SHOT+'/pantalla-boletas.png'});
 await p.selectOption('#blt-filtro','pend');
 const n2=await p.evaluate(()=>document.querySelectorAll('#blt-lista > .card').length);
 ok('Filtro "Por anotar": solo el cobro pendiente',n2===1,n2);
 await p.evaluate(()=>bolAnotar('x2','blt-f-x2')); await p.waitForTimeout(400);
 ok('Anotar desde la pantalla',api.some(x=>x.accion==='anotar_folio'&&x.boletaId==='x2'&&x.folio==='5005'));
 await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>{document.getElementById('blt-filtro').value='todas';bltPintar();}); await p.waitForTimeout(300);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('En celular no se desborda',w.sw<=w.vw+1,w);
 if(SHOT) await p.screenshot({path:SHOT+'/pantalla-boletas-movil.png'});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
