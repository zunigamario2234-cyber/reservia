// Inventario: inversión recuperada, ganancia por unidad, IVA y qué hacer.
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
 const r=await p.evaluate(()=>{
   const hoy=ahoraEnChile().fecha, mes=hoy.slice(0,7);
   const d=n=>{const f=new Date(hoy+'T12:00:00');f.setDate(f.getDate()-n);return f.toISOString().slice(0,10);};
   S.inventario=[
    {id:'a',nombre:'Cera LOWKEY',categoria:'Styling',stock:0,stock_min:2,stock_max:5,costo_unitario:6500,precio_venta:15490},
    {id:'b',nombre:'Curl cream',categoria:'Styling',stock:3,stock_min:2,stock_max:5,costo_unitario:8500,precio_venta:17490},
    {id:'c',nombre:'Polvo GOLD',categoria:'Styling',stock:6,stock_min:1,stock_max:20,costo_unitario:7000,precio_venta:14000}];
   S.cobroProductos=[
    ...[1,2,3,4,5].map(i=>({id:'v'+i,producto_id:'a',cantidad:1,valor:15490,comision_monto:1549,fecha:d(i)})),
    {id:'w1',producto_id:'c',cantidad:1,valor:14000,comision_monto:1400,fecha:d(60)}];
   S.costoVentaProd={}; localStorage.removeItem('inv_iva_modo');
   nav('inventario');
   const A=S.inventario.map(x=>invAnalisis(x,'con_iva',invTasaComision(),hoy,mes));
   return {tasa:invTasaComision(),a:A[0],c:A[2],res:document.getElementById('inv-resumen').textContent,acc:document.getElementById('inv-acciones').textContent,gan:document.getElementById('i-gan').textContent,iva:document.getElementById('i-iva').textContent,filas:document.querySelectorAll('#t-inv tr').length};
 });
 const near=(x,y,t=2)=>Math.abs(x-y)<=t;
 ok('Tasa de comisión real (10%)',near(r.tasa,0.1,0.001),r.tasa);
 // Cera: precio 15.490, costo 6.500 con IVA → neto 5.462, crédito 1.038; débito 2.473; IVA a pagar 1.435; comisión 1.549; ganancia 5.006
 ok('Ganancia por unidad Cera ≈ $5.006',near(r.a.ganU,13016.8-5462.2-1549,2),r.a.ganU);
 ok('IVA a pagar por unidad ≈ $1.435',near(r.a.ivaPagarU,2473.2-1037.8,2),r.a.ivaPagarU);
 ok('Cera agotada: invertido 5×6.500 y recuperado',near(r.a.invertido,32500)&&near(r.a.recuperado,5*(15490-1435.4-1549),5)&&r.a.falta===0,r.a);
 ok('Polvo: 7 compradas, 1 vendida, falta y unidades para recuperar',near(r.c.invertido,49000)&&r.c.falta>0&&r.c.paraRecuperar===Math.ceil(r.c.falta/r.c.recU),r.c);
 ok('Resumen con % recuperado',/Has recuperado|Ya recuperaste/.test(r.res)&&/%/.test(r.res),r.res);
 ok('Qué hacer: reponer Cera, mover lo quieto, lo que más deja',/Reponer Cera LOWKEY/.test(r.acc)&&/sin ventas/.test(r.acc)&&/Lo que más deja/.test(r.acc),r.acc);
 ok('IVA del mes y ganancia total con valor',/\$/.test(r.iva)&&/\$/.test(r.gan)&&r.filas===3,r);
 // Modo sin factura: no hay crédito
 const r2=await p.evaluate(()=>{ document.getElementById('inv-iva-modo').value='sin_factura'; invGuardarModo(); const hoy=ahoraEnChile().fecha; return invAnalisis(S.inventario[0],invModo(),invTasaComision(),hoy,hoy.slice(0,7)); });
 ok('Sin factura: IVA a pagar = débito completo',near(r2.ivaPagarU,2473.2,1)&&near(r2.ganU,13016.8-6500-1549,2),r2);
 await p.evaluate(()=>{ document.getElementById('inv-iva-modo').value='con_iva'; invGuardarModo(); });
 if(SHOT) await p.screenshot({path:SHOT+'/inventario.png',fullPage:true});
 await p.evaluate(()=>invDetalle('c'));
 const det=await p.evaluate(()=>({open:document.getElementById('m-inv-detalle').classList.contains('open'),t:document.getElementById('invd-cuerpo').textContent}));
 ok('Ficha del producto con desglose',det.open&&/Ganancia por unidad/.test(det.t)&&/Falta por recuperar/.test(det.t),det);
 if(SHOT) await p.screenshot({path:SHOT+'/inventario-ficha.png'});
 await p.evaluate(()=>closeM('m-inv-detalle'));
 await p.setViewportSize({width:390,height:844}); await p.waitForTimeout(300);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Celular sin desborde',w.sw<=w.vw+1,{w,anchos:await require('/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/wide.js')(p)});
 if(SHOT) await p.screenshot({path:SHOT+'/inventario-movil.png',fullPage:true});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
