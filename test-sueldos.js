// Sueldos: total a transferir por profesional, detalle legible, enviar y marcar pagado.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',boletas_proveedor:'sii',boletas_modo:'dos',boletas_tipo_dte:39,boletas_emisor_ref:'76123456-0',boletas_enviar_correo:true,rubro:'barberia',modo_tema:'claro',color_marca:'#7B8D76',intervalo_min:30,iva_pct:19}],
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
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:global.VW||1360,height:900},deviceScaleFactor:global.VW?2:1});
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
 { const {p,b}=await sesion('recepcion');
   const vis=await p.evaluate(()=>getComputedStyle(document.querySelector('.sidebar .nav-item[data-page="sueldos"]')).display);
   ok('Recepción no ve Sueldos',vis==='none',vis); await b.close(); }
 global.VW=390;
 const {p,b,errs}=await sesion('dueno');
 const ups=[]; await p.route(/rest\/v1\/sueldos_pagos/, r=>{ const m=r.request().method(); if(m==='POST'){ ups.push(JSON.parse(r.request().postData())); return r.fulfill({status:201,contentType:'application/json',body:'[]'}); } r.fulfill({status:200,contentType:'application/json',body:'[]'}); });
 await p.evaluate(()=>{ S.barberos.find(x=>x.nombre==='Mario').comision_pct=50; S.barberos.find(x=>x.nombre==='Mario').whatsapp='+56911112222'; SLD.desde=null; nav('sueldos'); }); await p.waitForTimeout(400);
 await p.evaluate(()=>sldPeriodo('mes')); await p.waitForTimeout(400);
 const r=await p.evaluate(()=>({t:document.getElementById('sld').textContent,cards:document.querySelectorAll('.sld-card').length,f:calcularSueldos(SLD.desde,SLD.hasta)}));
 const mario=r.f.find(x=>x.nombre==='Mario');
 ok('Una tarjeta por profesional con ventas',r.cards>=1&&!!mario,r.f);
 ok('Cuenta: comisión + productos + propinas − anticipos',mario&&mario.transf===mario.comServ-mario.ret+mario.comProd+mario.prop-mario.ant&&mario.prop===1000,mario);
 ok('Muestra "A transferir" y el detalle legible',/A transferir/.test(r.t)&&/Comisión por servicios/.test(r.t)&&/Propinas/.test(r.t)&&/Por pagar/.test(r.t),r.t.slice(0,300));
 // Anticipos desde Sueldos
 const ant=[]; await p.route(/rest\/v1\/anticipos_profesional/, r=>{ const m=r.request().method(); if(m==='POST'){ const o=JSON.parse(r.request().postData()); ant.push(o); return r.fulfill({status:201,contentType:'application/json',body:'[]'}); } return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ant.map((a,i)=>({id:'a'+i,...a})))}); });
 ok('Sueldos tiene el apartado de Anticipos',/Anticipos/.test(await p.innerText('.sld-ant'))&&/Anotar anticipo/.test(await p.innerText('.sld-ant')));
 await p.click('.sld-card:has(.sld-nom:text-is("Mario")) button:has-text("+ Anticipo")'); await p.waitForTimeout(200);
 ok('+ Anticipo en la tarjeta deja elegido al profesional',await p.evaluate(()=>document.getElementById('an-prof').value==='Mario'&&document.getElementById('m-anticipo').classList.contains('open')));
 await p.fill('#an-monto','5000'); await p.evaluate(()=>guardarAnticipo()); await p.waitForTimeout(500);
 ok('se guarda el anticipo para Mario',ant.length===1&&ant[0].barbero_nombre==='Mario'&&ant[0].monto===5000,ant);
 const r2=await p.evaluate(()=>({t:document.querySelector('.sld-ant').innerText,f:calcularSueldos(SLD.desde,SLD.hasta).find(x=>x.nombre==='Mario')}));
 ok('aparece en la lista y se descuenta de lo que hay que transferir',/Mario/.test(r2.t)&&/5\.000/.test(r2.t)&&r2.f.ant>=5000&&r2.f.transf===mario.transf-5000,r2);
 if(SHOT) await p.locator('.sld-ant').screenshot({path:SHOT+'/sueldos-anticipos.png'});
 ant.length=0; await p.evaluate(async()=>{ await loadAnticipos(); renderSueldos(); }); await p.waitForTimeout(300);
 if(SHOT) await p.screenshot({path:SHOT+'/sueldos.png',fullPage:true});
 let url=null; await p.exposeFunction('__abrir',u=>{url=u;}); await p.evaluate(()=>{ window.open=(u)=>{ __abrir(u); return null; }; });
 await p.evaluate(()=>sldEnviar(encodeURIComponent('Mario'))); await p.waitForTimeout(200);
 ok('Enviar detalle abre WhatsApp del profesional con el total',url&&/wa\.me\/56911112222/.test(url)&&/Total%20a%20transferir/.test(url),url);
 await p.evaluate(()=>sldPagar(encodeURIComponent('Mario'))); await p.waitForTimeout(400);
 ok('Marcar pagado guarda el pago del período',ups.length===1&&ups[0].barbero_nombre==='Mario'&&ups[0].monto===mario.transf&&!!ups[0].desde,ups);
 await p.evaluate(()=>sldPeriodo('mesant')); await p.waitForTimeout(300);
 ok('Cambiar a mes pasado recalcula',await p.evaluate(()=>/Mes pasado/.test(document.querySelector('.sld-per .on').textContent)));
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('No desborda en celular',w.sw<=w.vw+1,w);
 ok('sin errores',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
