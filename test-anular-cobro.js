// Anular cobro: botón en Caja y Visitas, modal, RPC y boletas por anular.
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
  {id:'v1',barberia_id:BID,cobro_id:'k1',fecha:hoy,hora:'10:00',cliente_id:'c1',barbero_nombre:'Mario',servicio:'Corte clásico',valor:12000,propina:1000,metodo_pago:'Efectivo',estado:'Atendida'},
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
 // Recepción: sin botón Anular
 { const {p,b}=await sesion('recepcion'); await p.evaluate(()=>nav('caja')); await p.waitForTimeout(400);
   const n=await p.evaluate(()=>[...document.querySelectorAll('#t-caja button')].filter(x=>/Anular/.test(x.textContent)).length);
   ok('Recepción no ve "Anular"',n===0,n); await b.close(); }
 const {p,b,errs,rpcs}=await sesion('dueno');
 await p.route(/supabase\.co\/rest\/v1\/boletas\?/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([
   {id:'bh',emisor:'profesional',estado:'emitida',folio:'813',monto_total:6000,barbero_id:'b1'},
   {id:'bl',emisor:'local',estado:'por_emitir',folio:null,monto_total:7000,barbero_id:null}])}));
 await p.route(/supabase\.co\/rest\/v1\/rpc\/anular_cobro/, r=>{ rpcs.push({n:'anular_cobro',body:JSON.parse(r.request().postData()||'{}')});
   r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,total:13000,visitas:1,productos:1,reservas:1,gift_card:null,boletas:2,por_anular:[{id:'bh',emisor:'profesional',folio:'813',monto:6000,barbero_id:'b1',profesional:'Mario'}]})}); });
 await p.evaluate(()=>nav('caja')); await p.waitForTimeout(500);
 const botones=await p.evaluate(()=>[...document.querySelectorAll('#t-caja button')].filter(x=>/Anular/.test(x.textContent)).map(x=>x.getAttribute('onclick')));
 ok('Caja: botón Anular en cada movimiento con cobro o visita',botones.length>=4&&botones.some(x=>/'k1',null/.test(x))&&botones.some(x=>/null,'v2'/.test(x)),botones);
 await p.evaluate(()=>abrirAnular('k1',null)); await p.waitForTimeout(500);
 const m=await p.evaluate(()=>({open:document.getElementById('m-anular').classList.contains('open'),txt:document.getElementById('anu-cuerpo').textContent}));
 ok('Modal abierto con líneas, total y producto',m.open&&/Corte clásico/.test(m.txt)&&/Shampoo ×1/.test(m.txt)&&/Total/.test(m.txt),m.txt);
 ok('Modal avisa la boleta que ya salió (N° 813) y la que se descarta',/N° 813/.test(m.txt)&&/se descarta/.test(m.txt)&&/vuelve a la agenda/.test(m.txt)&&/vuelven al stock/.test(m.txt),m.txt);
 if(SHOT) await p.screenshot({path:SHOT+'/anular-modal.png'});
 await p.evaluate(()=>{ document.querySelector('input[name="anu-motivo"][value="otro"]').click(); });
 await p.evaluate(()=>confirmarAnular()); await p.waitForTimeout(300);
 ok('"Otro" sin texto no llama a la RPC',!rpcs.some(x=>x.n==='anular_cobro'));
 await p.fill('#anu-otro','Cobré dos veces');
 await p.evaluate(()=>confirmarAnular()); await p.waitForTimeout(800);
 const call=rpcs.find(x=>x.n==='anular_cobro');
 ok('RPC anular_cobro con cobro y motivo',call&&call.body.p_cobro_id==='k1'&&call.body.p_visita_id===null&&call.body.p_motivo==='Cobré dos veces',call);
 const fin=await p.evaluate(()=>({t:document.getElementById('anu-titulo').textContent,c:document.getElementById('anu-cuerpo').textContent}));
 ok('Resultado: instrucción para anular la BHE en el SII',fin.t==='Cobro anulado'&&/Anular boleta/.test(fin.c)&&/N° 813/.test(fin.c)&&/Mario/.test(fin.c),fin);
 if(SHOT) await p.screenshot({path:SHOT+'/anular-listo.png'});
 await p.evaluate(()=>closeM('m-anular'));
 // Visita de Mi Agenda (sin cobro_id): manda p_visita_id
 rpcs.length=0; await p.evaluate(()=>abrirAnular(null,'v2')); await p.waitForTimeout(400);
 await p.evaluate(()=>confirmarAnular()); await p.waitForTimeout(600);
 const c2=rpcs.find(x=>x.n==='anular_cobro');
 ok('Visita sin cobro: p_visita_id',c2&&c2.body.p_cobro_id===null&&c2.body.p_visita_id==='v2'&&c2.body.p_motivo==='Me equivoqué al cobrar',c2);
 await p.evaluate(()=>closeM('m-anular'));
 // Visitas: el × ahora es Anular
 await p.evaluate(()=>nav('citas')); await p.waitForTimeout(400);
 const vb=await p.evaluate(()=>({anular:[...document.querySelectorAll('#t-citas button')].filter(x=>/Anular/.test(x.textContent)).length,x:[...document.querySelectorAll('#t-citas button')].filter(x=>x.textContent.trim()==='×').length}));
 ok('Visitas: Anular en vez de ×',vb.anular>0&&vb.x===0,vb);
 // Pantalla Boletas con por_anular
 await p.unroute(/supabase\.co\/rest\/v1\/boletas\?/);
 await p.route(/supabase\.co\/rest\/v1\/boletas\?/, r=>{ const h=new Date().toISOString(); r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([
   {id:'bh',created_at:h,fecha:hoy,cobro_id:'k1',emisor:'profesional',barbero_id:'b1',tipo_dte:0,monto_total:6000,detalle:'Corte',medio_pago:'EFECTIVO',cliente_nombre:'Juan Pérez',estado:'por_anular',folio:'813',error:'Anular la boleta de honorarios en el SII'},
   {id:'bl',created_at:h,fecha:hoy,cobro_id:'k1',emisor:'local',barbero_id:null,tipo_dte:39,monto_total:7000,detalle:'Corte',medio_pago:'EFECTIVO',cliente_nombre:'Juan Pérez',estado:'anulada',folio:null}])}); });
 await p.route(/\/api\/boletas$/, r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}));
 await p.evaluate(()=>{ S.barberos=[{id:'b1',nombre:'MARIO'}]; nav('boletas'); }); await p.waitForTimeout(700);
 const bl=await p.evaluate(()=>({l:document.getElementById('blt-lista').textContent,c:document.getElementById('blt-cards').textContent}));
 ok('Boletas: cobro anulado, por anular con "Ya la anulé"',/Cobro anulado/.test(bl.l)&&/Por anular en el SII/.test(bl.l)&&/Ya la anulé/.test(bl.l)&&/Anulada/.test(bl.l)&&/Pendientes1/.test(bl.c),bl);
 rpcs.length=0; await p.evaluate(()=>bltMarcarAnulada('bh')); await p.waitForTimeout(400);
 ok('"Ya la anulé" llama boleta_marcar_anulada',rpcs.some(x=>x.n==='boleta_marcar_anulada'&&x.body.p_boleta_id==='bh'),rpcs);
 await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>abrirAnular('k1',null)); await p.waitForTimeout(400);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Modal en celular no desborda',w.sw<=w.vw+1,w);
 if(SHOT) await p.screenshot({path:SHOT+'/anular-movil.png'});
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
