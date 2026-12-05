// Cobro paso a paso: método en botones grandes, propina 5/10/15/20% o monto, ajustes plegados y botón con total.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',boletas_proveedor:'sii',boletas_modo:'dos',boletas_tipo_dte:39,boletas_emisor_ref:'76123456-0',boletas_enviar_correo:true,rubro:'barberia',modo_tema:(global.TEMA||'oscuro'),color_marca:'#7B8D76',intervalo_min:30,iva_pct:19}],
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
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2});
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
     if(t==='registrar_cobro_conjunto') return json('k-9');
     if(t==='listar_recepcion') return json([{id:'rx1',nombre:'Ana Caja',email:'ana@x.cl',desde:'2026-11-01T10:00:00Z'}]);
     return json([]); }
   if(req.method()!=='GET'){ const body=req.postData()?JSON.parse(req.postData()):{}; globalThis.__escrituras=(globalThis.__escrituras||[]); globalThis.__escrituras.push({m:req.method(),t,body}); if(t==='clientes'&&req.method()==='POST') return json({id:'c-nuevo',barberia_id:BID,...body}); return json([],204); }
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
 const {p,b,errs,rpcs}=await sesion('dueno');
 const emit=[];
 await p.route('**/api/boletas', r=>{ emit.push(JSON.parse(r.request().postData()||'{}')); r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"boletas":[]}'}); });
 await p.evaluate(()=>{ S.barberia.boletas_proveedor='sii'; nav('agenda'); }); await p.waitForTimeout(400);
 ok('la agenda tiene el botón Vender productos',await p.isVisible('#p-agenda button:has-text("Vender productos")'));
 await p.click('#p-agenda button:has-text("Vender productos")'); await p.waitForTimeout(300);
 await p.evaluate(()=>closeM('m-cobro-prod')).catch(()=>{});
 ok('abre la venta con el campo de cliente',await p.isVisible('#cob-cli-venta'));
 await p.evaluate(()=>{ const n=window.notify; window.__notas=[]; window.notify=(m,t)=>{ window.__notas.push(m); n(m,t); }; });
 await p.fill('#cob-cli-q','Juan Pérez · +56912345671'); await p.evaluate(()=>cobroCliVentaBuscar()); await p.waitForTimeout(100);
 ok('cliente sin correo: pide el correo',await p.isVisible('#cob-cli-correo')&&/correo/.test(await p.innerText('#cob-cli-info')));
 ok('el encabezado muestra al cliente',(await p.innerText('#cob-cliente'))==='Juan Pérez');
 await p.fill('#cob-cli-correo','juan@x.cl');
 await p.evaluate(()=>{ COBRO_CTX.productos.push({productoId:'i1',nombre:'Shampoo',codigo:'SH-1',precio:9000,cantidad:1,profesional:'Mario'}); cobroTrasCambiarProductos(); });
 await p.evaluate(()=>cobroElegirMetodo&&cobroElegirMetodo('Efectivo')).catch(()=>{});
 await p.evaluate(()=>confirmarCobro()); await p.waitForTimeout(800);
 const esc=await p.evaluate(()=>globalThis.__escrituras||[]).catch(()=>[]);
 ok('guarda el correo en su ficha',globalThis.__escrituras&&globalThis.__escrituras.some(w=>w.t==='clientes'&&w.m==='PATCH'&&w.body.email==='juan@x.cl'),globalThis.__escrituras);
 ok('se cobró',rpcs.some(r=>r.n==='registrar_cobro_conjunto'),[rpcs.map(r=>r.n),await p.evaluate(()=>window.__notas)]);
 const e=emit.find(x=>x.accion==='emitir');
 ok('la boleta se pide con el cliente',e&&e.clienteId==='c1'&&e.cobroId==='k-9',emit);
 ok('sin errores',errs.length===0,errs);
 // cobro normal: sin campo de cliente
 await p.evaluate(()=>{ closeM('m-cobro'); abrirCobro('r1'); }); await p.waitForTimeout(300);
 ok('en el cobro de una reserva no aparece',await p.evaluate(()=>document.getElementById('cob-cli-venta').hidden));
 // cliente nuevo
 await p.evaluate(()=>closeM('m-cobro'));
 emit.length=0; await p.evaluate(()=>abrirVentaProducto()); await p.waitForTimeout(200); await p.evaluate(()=>closeM('m-cobro-prod')).catch(()=>{});
 await p.fill('#cob-cli-q','Ana Soto'); await p.evaluate(()=>cobroCliVentaBuscar());
 ok('cliente nuevo: lo avisa',/nuevo/i.test(await p.innerText('#cob-cli-info')));
 await p.fill('#cob-cli-correo','ana@x.cl');
 await p.evaluate(()=>{ COBRO_CTX.productos.push({productoId:'i1',nombre:'Shampoo',codigo:'SH-1',precio:9000,cantidad:1,profesional:'Mario'}); cobroTrasCambiarProductos(); });
 await p.evaluate(()=>confirmarCobro()); await p.waitForTimeout(800);
 const e2=emit.find(x=>x.accion==='emitir');
 ok('crea la ficha y la boleta va a ese cliente',e2&&e2.clienteId==='c-nuevo',emit);
 await b.close();
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
