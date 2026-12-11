// Gift cards online en el panel: configuración, por confirmar, confirmar y enviar.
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
 const {p,b,errs,rpcs}=await sesion('dueno');
 const api=[]; await p.route(/\/api\/gift-card$/, r=>{ api.push(JSON.parse(r.request().postData())); r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"enviados":2}'}); });
 const ups=[]; await p.route(/rest\/v1\/abono_config/, r=>{ if(r.request().method()==='POST'){ ups.push(JSON.parse(r.request().postData())); return r.fulfill({status:201,contentType:'application/json',body:'[]'}); } r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({barberia_id:'x',gift_online:true,gift_vence_dias:15,banco:'Banco Estado',numero_cuenta:'123',titular:'Essentials'})}); });
 await p.route(/rest\/v1\/gift_cards/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([
   {id:'g1',codigo:'GC-AAAA-BBBB',servicio:'Corte Essentials',valor:15000,estado:'Por confirmar',de_nombre:'Camila',para_nombre:'Diego',comprador_correo:'c@x.cl',comprador_whatsapp:'+56912345678',comprobante:'b/g1/t.png',created_at:new Date().toISOString(),token:'t1',origen:'online'},
   {id:'g2',codigo:'GC-CCCC-DDDD',servicio:'Essential Kids',valor:13000,estado:'Activa',de_nombre:'Ana',para_nombre:'Tomás',comprador_correo:'a@x.cl',created_at:new Date().toISOString(),token:'t2',origen:'online',enviada_at:new Date().toISOString(),vence:'2027-06-01'},
   {id:'g3',codigo:'GC-EEEE-FFFF',servicio:'Corte Essentials',valor:15000,estado:'Pendiente pago',de_nombre:'Luis',para_nombre:'Pía',created_at:new Date().toISOString(),token:'t3',origen:'online'}])}));
 await p.evaluate(async()=>{ ABONO_CFG=null; await loadGiftCards(); nav('gift'); }); await p.waitForTimeout(800);
 const r1=await p.evaluate(()=>({pc:document.getElementById('gift-por-confirmar').textContent,act:document.getElementById('go-activo').checked,link:document.getElementById('go-link').value,tabla:document.getElementById('t-gift').textContent}));
 ok('Configuración cargada y link de venta',r1.act&&/regalar\.html\?/.test(r1.link),r1);
 ok('Lista "Por confirmar" con la compra de Camila',/Por confirmar \(1\)/.test(r1.pc)&&/Camila/.test(r1.pc),r1.pc);
 ok('Tabla: estados nuevos y Reenviar en la activa',/Pendiente pago/.test(r1.tabla)&&/Reenviar/.test(r1.tabla),r1.tabla);
 if(SHOT) await p.screenshot({path:SHOT+'/gift-panel.png',fullPage:true});
 // Confirmar abre la elección: correo y/o WhatsApp
 await p.click('#gift-por-confirmar button:has-text("Confirmar")'); await p.waitForTimeout(200);
 const ch=await p.evaluate(()=>({open:document.getElementById('m-gift-envio').classList.contains('open'),c:document.getElementById('ge-correo-on').checked,cv:document.getElementById('ge-correo').value,w:document.getElementById('ge-wsp').value,b:document.getElementById('ge-btn').textContent}));
 ok('Confirmar pregunta cómo enviarla (correo marcado, WhatsApp con su número)',ch.open&&ch.c&&/@/.test(ch.cv)&&ch.w.replace(/\D/g,'').length>=8&&/Confirmar y enviar/.test(ch.b),ch);
 await p.check('#ge-wsp-on'); await p.click('#ge-btn'); await p.waitForTimeout(700);
 const wa=await p.evaluate(()=>window.__opened.slice());
 ok('Con WhatsApp marcado abre el chat con el link del sobre',wa.some(u=>/about:blank/.test(u))||wa.some(u=>/wa\.me/.test(u)),wa);
 ok('Confirmar llama gift_confirmar y envía el correo',rpcs.some(x=>x.n==='gift_confirmar'&&x.body.p_id==='g1')&&api.some(x=>x.accion==='enviar'&&x.id==='g1'),{rpcs:rpcs.map(x=>x.n),api});
 await p.evaluate(()=>{ document.getElementById('go-ncuenta').value=''; }); await p.evaluate(()=>guardarGiftOnline());
 ok('No guarda activado sin número de cuenta',ups.length===0,ups);
 await p.evaluate(()=>{ document.getElementById('go-ncuenta').value='987654'; }); await p.evaluate(()=>guardarGiftOnline()); await p.waitForTimeout(300);
 ok('Guarda venta online y datos bancarios',ups.length===1&&ups[0].gift_online===true&&ups[0].numero_cuenta==='987654',ups);
 await p.setViewportSize({width:390,height:844}); await p.waitForTimeout(300);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Celular sin desborde',w.sw<=w.vw+1,w);
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
