const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte clásico',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true}],
 horario_negocio:[], bloqueos_profesional:[],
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

function datosHon(){ const D=datos('dueno');
 D.barberias[0].usa_honorarios=true; D.barberias[0].modo_comision='neto_iva'; D.barberias[0].honorarios_retencion_paga='dividido'; D.barberias[0].honorarios_pct_profesional=50;
 D.retencion_honorarios_tasas=[{desde_anio:2025,vigente_desde:'2025-01-01',pct:14.5},{desde_anio:2026,vigente_desde:'2026-01-01',pct:15.25},{desde_anio:2027,vigente_desde:'2027-01-01',pct:16},{desde_anio:2028,vigente_desde:'2028-01-01',pct:17}];
 const mk=(id,fecha,valor,com,ret,rp)=>({id,barberia_id:BID,fecha,hora:'10:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor,propina:0,metodo_pago:'Efectivo',estado:'Atendida',comision_monto:com,iva_monto:Math.round(valor*19/119),retencion_pct:15.25,retencion_total:ret,retencion_profesional:rp,retencion_negocio:ret-rp,liquido_profesional:com-rp});
 D.visitas=[{...mk('h1',hoy,20000,8403,1281,641),propina:1000},mk('h2',hoy,20000,8403,1281,641),
   {id:'h3',barberia_id:BID,fecha:hoy,hora:'12:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:15000,propina:0,metodo_pago:'Efectivo',estado:'Atendida',comision_monto:7500}];
 D.cobro_productos_costo=[{cobro_producto_id:'p1',barberia_id:BID,costo_unitario:3000}]; D.cobro_productos=[{id:'p1',cobro_id:'k1',barberia_id:BID,producto_id:'i1',barbero_nombre:'Mario',cantidad:1,valor:9000,comision_monto:900,fecha:hoy,created_at:new Date().toISOString()}]; return D; }
(async()=>{
 const T=datosHon();
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1360,height:900}});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const patches=[];
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/supabase\.co\/(rest|auth|storage)\//, async r=>{
   const req=r.request(), u=req.url(); const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)) return json([]);
   if(req.method()==='PATCH'&&t==='barberias'){ patches.push(JSON.parse(req.postData())); return json([],204); }
   if(req.method()!=='GET') return json([],204);
   const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length}); });
 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000}).catch(()=>res.push('FALLO no cargó'));
 await p.waitForTimeout(500);
 // Config
 await p.evaluate(()=>nav('config')); await p.waitForTimeout(300);
 ok('el selector muestra "Boleta de honorarios" para este negocio',(await p.inputValue('#cfg-modo-comision'))==='honorarios');
 ok('aparece el panel de honorarios',await p.isVisible('#cfg-honorarios-box'));
 ok('el reparto dividido muestra el % del profesional',await p.isVisible('#cfg-hon-div')&&(await p.inputValue('#cfg-hon-pct'))==='50');
 const ej=await p.textContent('#cfg-comision-ejemplo');
 ok('el ejemplo usa 15,25% y da $1.418 de retención (sobre $9.300)',/15,25%/.test(ej)&&/1\.418/.test(ej),ej);
 ok('al dividir 50/50 (precio completo): profesional $8.591, barbería $7.106',/profesional: \$8\.591/.test(ej)&&/barbería: \$7\.106/.test(ej),ej);
 ok('explica que la tasa sube sola (2027 16%, 2028 17%)',/16%/.test(await p.textContent('#cfg-hon-tasa'))&&/17%/.test(await p.textContent('#cfg-hon-tasa')));
 await p.selectOption('#cfg-hon-paga','profesional');
 ok('si la paga el profesional: le quedan $7.882 y a la barbería $7.815',/7\.882/.test(await p.textContent('#cfg-comision-ejemplo'))&&/7\.815/.test(await p.textContent('#cfg-comision-ejemplo')));
 await p.click('#p-config button:has-text("Guardar cambios")'); await p.waitForTimeout(500);
 const pa=patches.find(x=>'usa_honorarios' in x);
 ok('guarda: modo total (precio completo) + usa_honorarios + quién paga',pa&&pa.modo_comision==='total'&&pa.usa_honorarios===true&&pa.honorarios_retencion_paga==='profesional',pa);
 await p.selectOption('#cfg-modo-comision','neto_iva'); await p.click('#p-config button:has-text("Guardar cambios")'); await p.waitForTimeout(400);
 const pb=patches.filter(x=>'usa_honorarios' in x).pop();
 ok('volver a "neto" apaga honorarios',pb.usa_honorarios===false&&pb.modo_comision==='neto_iva',pb);
 // Reporte
 await p.evaluate(()=>{ S.barberia.usa_honorarios=true; nav('reportes'); });
 await p.waitForTimeout(300);
 await p.evaluate(()=>{ const t=document.getElementById('rep-tab-profesional'); switchTab(t,'rep-profesional'); renderReporteProfesional(); });
 await p.waitForTimeout(300);
 const txt=(await p.textContent('#rep-honorarios')).replace(/\s+/g,' ');
 ok('el reporte de honorarios aparece',/Honorarios del período/.test(txt),txt.slice(0,200));
 const card=(await p.textContent('#rep-honorarios')).replace(/\s+/g,' ');
 ok('tarjeta de Mario: comisión por servicios (boleta bruta) 16.806',/Comisión por servicios \(boleta bruta\)\s*\$16\.806/.test(card),card.slice(0,600));
 ok('resta la retención del profesional 1.282 y da líquido 15.524',/− \$1\.282/.test(card)&&/Líquido por servicios\s*\$15\.524/.test(card),card.slice(0,700));
 ok('suma productos 900 y propinas 1.000',/Comisión por productos\s*\+ \$900/.test(card)&&/Propinas\s*\+ \$1\.000/.test(card),card);
 ok('incluye el servicio sin desglose (7.500) y lo avisa',/Servicios sin desglose \(1\)[^$]*\+ \$7\.500/.test(card),card);
 ok('Total a pagar a Mario = 24.924',/Total a pagar a Mario\s*\$24\.924/.test(card),card);
 ok('arriba: total a pagar a profesionales 24.924 y retención al SII 2.562',/Total a pagar a profesionales\s*\$24\.924/.test(card)&&/Retención a pagar al SII\s*\$2\.562/.test(card),card.slice(0,300));
 ok('total que desembolsa la barbería = 27.486 (pagos + retención completa)',/Total que desembolsa la barbería\s*\$27\.486/.test(card),card);
 ok('muestra quién paga qué de la retención',/él \$1\.282 · barbería \$1\.280/.test(card),card);
 await (await p.$('#rep-honorarios')).screenshot({path:'/tmp/honorarios.png'});
 // Impuestos
 const gc=await p.evaluate(()=>({a:impuestoGlobalComplementario(30000000,834504),b:impuestoGlobalComplementario(10000000,834504),c:impuestoGlobalComplementario(120000000,834504),idpc27:tasaIdpcLey('general',2026),pp26:tasaIdpcLey('pro_pyme',2026),pp28:tasaIdpcLey('pro_pyme',2028),pp29:tasaIdpcLey('pro_pyme',2029)}));
 ok('Global Complementario: $30.000.000 = 947.963 (tabla SII AT2026)',Math.abs(gc.a-947963)<=2,gc);
 ok('Global Complementario: bajo el mínimo exento paga 0',gc.b===0,gc);
 ok('Global Complementario: $120.000.000 = 22.539.367 (35% menos rebaja 19.460.633)',Math.abs(gc.c-(120000000*0.35-19460633.28))<=3,gc);
 ok('tasas de primera categoría por ley',gc.idpc27===27&&gc.pp26===12.5&&gc.pp28===15&&gc.pp29===25,gc);
 const pr=await p.evaluate(()=>proyectarRenta({ingresosNetos:50000000,gastosNetos:10000000,honorarios:15000000,regimen:'pro_pyme',tasaIdpc:12.5,uta:834504,tasaPpm:0.25,mesesTranscurridos:6}));
 ok('proyección a 12 meses: utilidad 50M, impuesto 6,25M, PPM 250.000',pr.utilidad===50000000&&pr.impuesto===6250000&&pr.ppmAnual===250000&&pr.aPagar===6000000,pr);
 await p.evaluate(()=>{ nav('impuestos'); document.getElementById('imp-cfg').open=true; }); await p.waitForTimeout(300);
 const f29=(await p.textContent('#imp-f29-cards')).replace(/\s+/g,' ');
 ok('F29: IVA a pagar 10.218 (incluye el producto), PPM 134 y total 12.914 (con 2.562 de retención)',/IVA a pagar\s*\$10\.218/.test(f29)&&/\$134/.test(f29)&&/\$12\.914/.test(f29),f29);
 ok('muestra el régimen guardado y la tasa de la ley',(await p.inputValue('#imp-regimen'))==='persona_natural'&&!(await p.isVisible('#imp-idpc-box')));
 await p.selectOption('#imp-regimen','pro_pyme'); await p.waitForTimeout(500);
 ok('al elegir sociedad aparece la tasa de primera categoría',await p.isVisible('#imp-idpc-box'));
 ok('guarda el régimen elegido',patches.some(x=>x.regimen_tributario==='pro_pyme'),patches);
 ok('la proyección dice cuánto apartar al mes',/al mes/.test(await p.textContent('#imp-renta-cards'))&&/apartar/.test(await p.textContent('#imp-renta-cards')));
 await p.evaluate(()=>{document.getElementById('imp-cfg').open=false;}); await p.locator('#p-impuestos').screenshot({path:'/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/imp.png'}); await p.setViewportSize({width:390,height:900}); await p.waitForTimeout(200); await p.locator('#p-impuestos').screenshot({path:'/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/imp-movil.png'});
 // Utilidad por producto
 await p.evaluate(()=>{ nav('reportes'); const t=document.getElementById('rep-tab-producto'); switchTab(t,'rep-producto'); renderReporteProductos(); });
 await p.waitForTimeout(300);
 const prod=(await p.textContent('#rep-producto')).replace(/\s+/g,' ');
 ok('producto: vendido 9.000, IVA 1.437, comisión 900, costo 3.000',/Shampoo\s*1\s*\$9\.000\s*−\s*\$1\.437\s*−\s*\$900\s*−\s*\$3\.000/.test(prod),prod.slice(0,500));
 ok('producto: utilidad 3.663 y margen 48,4%',/\$3\.663 48,4%/.test(prod),prod.slice(0,500));
 const up=await p.evaluate(()=>{ const r=utilidadPorProducto([{producto_id:'a',cantidad:2,valor:23800,comision_monto:1000},{producto_id:'a',cantidad:1,valor:11900,comision_monto:500}],()=>5000,()=>'A',19)['a']; return r; });
 ok('utilidad con varias líneas: 35.700 − 5.700 IVA − 1.500 − 15.000 = 13.500',up.utilidad===13500&&up.unidades===3&&up.iva===5700,up);
 await (await p.$('#rep-producto')).screenshot({path:'/tmp/producto.png'});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
 await b.close();
})();
