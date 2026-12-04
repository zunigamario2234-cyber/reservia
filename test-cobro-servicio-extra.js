// Cobro paso a paso: método en botones grandes, propina 5/10/15/20% o monto, ajustes plegados y botón con total.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:rol==='recepcion'?'María':'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',boletas_proveedor:'sii',boletas_modo:'dos',boletas_tipo_dte:39,boletas_emisor_ref:'76123456-0',boletas_enviar_correo:true,rubro:'barberia',modo_tema:(global.TEMA||'oscuro'),color_marca:'#7B8D76',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte clásico',precio:12000,duracion_min:30,activo:true,orden:1},{id:'s2',barberia_id:BID,nombre:'Essential Beard',precio:14000,duracion_min:30,activo:true,orden:2}],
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
     if(t==='cobro_agregar_servicio') return json(globalThis.__falla_extra?null:'r-extra-1');
     if(t==='registrar_cobro_conjunto'){ if(globalThis.__falla_cobro) return json({message:'boom'},400); return json('k-1'); }
     if(t==='cobro_quitar_servicio_extra') return json(1);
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
 const {p,b,errs,rpcs}=await sesion('dueno');
 await p.evaluate(()=>abrirCobro('r1')); await p.waitForTimeout(400);
 ok('botón + Otro servicio visible',await p.isVisible('#cob-add-serv-btn'));
 await p.click('#cob-add-serv-btn'); await p.waitForTimeout(300);
 const opts=await p.evaluate(()=>({prof:document.getElementById('cobserv-prof').value,items:[...document.querySelectorAll('.cobserv-item')].map(x=>x.innerText.replace(/\n/g,' '))}));
 ok('el selector parte con el mismo profesional',opts.prof==='Mario',opts);
 ok('lista los servicios con precio',opts.items.some(t=>/Essential Beard/.test(t)&&/14\.000/.test(t)),opts);
 await p.selectOption('#cobserv-prof','Felipe');
 await p.click('.cobserv-item:has-text("Essential Beard")'); await p.waitForTimeout(300);
 const st=await p.evaluate(()=>({n:COBRO_CTX.lineas.length,final:document.getElementById('cob-final').value,txt:document.getElementById('cob-lineas').innerText,l:COBRO_CTX.lineas[1]}));
 ok('queda una segunda línea para el mismo cliente',st.n===2&&/Luis/.test(st.txt)&&/Essential Beard/.test(st.txt)&&/agregado/.test(st.txt),st);
 ok('el total suma los dos servicios',st.final==='26000',st.final);
 ok('la línea agregada es de Felipe',st.l.profesional==='Felipe',st.l);
 await p.evaluate(()=>cobroElegirMetodo&&cobroElegirMetodo('Efectivo')).catch(()=>{});
 await p.evaluate(()=>confirmarCobro()); await p.waitForTimeout(700);
 const ag=rpcs.find(r=>r.n==='cobro_agregar_servicio'), co=rpcs.find(r=>r.n==='registrar_cobro_conjunto');
 ok('crea la reserva gemela con servicio y profesional',ag&&ag.body.p_reserva_base==='r1'&&ag.body.p_servicio==='Essential Beard'&&ag.body.p_barbero_nombre==='Felipe',ag);
 ok('el cobro lleva las dos reservas',co&&co.body.p_lineas.filter(x=>x.tipo==='reserva').map(x=>x.reserva_id).join(',')==='r1,r-extra-1',co&&co.body.p_lineas);
 ok('cada una con su valor',co&&co.body.p_lineas[0].valor===12000&&co.body.p_lineas[1].valor===14000,co&&co.body.p_lineas);
 ok('sin errores',errs.length===0,errs);
 await b.close();
 // Si el cobro falla, se deshace la gemela
 { const s2=await sesion('dueno'); await s2.p.evaluate(()=>{ globalThis.__x=1; });
   await s2.p.evaluate(()=>abrirCobro('r1')); await s2.p.waitForTimeout(300);
   await s2.p.click('#cob-add-serv-btn'); await s2.p.waitForTimeout(200); await s2.p.click('.cobserv-item:has-text("Essential Beard")');
   globalThis.__falla_cobro=true;
   await s2.p.evaluate(()=>confirmarCobro()); await s2.p.waitForTimeout(700);
   const q=s2.rpcs.find(r=>r.n==='cobro_quitar_servicio_extra');
   ok('si el cobro falla se borra la reserva gemela',q&&q.body.p_ids.includes('r-extra-1'),s2.rpcs.map(r=>r.n));
   ok('la línea vuelve a quedar solo en pantalla',await s2.p.evaluate(()=>String(COBRO_CTX.lineas[1].reservaId).startsWith('extra-')));
   globalThis.__falla_cobro=false; await s2.b.close(); }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
