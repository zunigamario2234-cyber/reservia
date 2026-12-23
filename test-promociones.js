// Promociones: crear, vender con agenda, cobro con precio de promo y visita pagada en $0.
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
 const ins=[]; let idn=0;
 await p.route(/rest\/v1\/(promociones|promocion_ventas|promocion_visitas|reservas|barberias)(\?|$)/, r=>{
   const m=r.request().method(), u=r.request().url(), tabla=u.match(/rest\/v1\/(\w+)/)[1];
   if(m==='POST'||m==='PATCH'){ const body=JSON.parse(r.request().postData()||'null'); ins.push({tabla,m,body}); const row=Array.isArray(body)?body:{id:'n'+(++idn),...body}; return r.fulfill({status:201,contentType:'application/json',body:JSON.stringify(/pgrst\.object/.test(r.request().headers()['accept']||'')?row:[row])}); }
   r.fallback(); });
 await p.evaluate(()=>{
   S.servicios=[{id:'s1',nombre:'Corte Essentials',precio:15000,activo:true}];
   S.barberos=[{id:'b1',nombre:'MARIO',activo:true},{id:'b2',nombre:'FELIPE',activo:true}];
   S.clientes=[{id:'c1',nombre:'Diego',apellido:'Soto',whatsapp:'+56911112222'}];
   const hoy=ahoraEnChile().fecha;
   S.reservas=[{id:'r1',nombre_cliente:'Diego Soto',whatsapp_cliente:'+56911112222',fecha:hoy,hora:'18:00:00',servicio:'Corte Essentials',barbero_nombre:'MARIO',estado:'Confirmada',procesado:false}];
   S.barberia.cuentas_pago=['BCI Essentials','Mercado Pago'];
   S.promos=[{id:'p1',nombre:'2 cortes por $24.990',servicio:'Corte Essentials',visitas:2,precio:24990,metodos:['Efectivo','Transferencia'],activa:true,descripcion:'Pagas el primero y el segundo queda agendado'}];
   S.promoVentas=[]; S.promoVisitas=[];
   loadPromos=async()=>{}; loadReservas=async()=>{};
   nav('promos');
 });
 await p.waitForTimeout(300);
 const r1=await p.evaluate(()=>({tit:document.getElementById('page-title').textContent,lista:document.getElementById('promo-lista').textContent,cuentas:document.getElementById('cuentas-lista').textContent}));
 ok('Pestaña Promociones con la promo y las cuentas',r1.tit==='Promociones'&&/2 cortes por \$24\.990/.test(r1.lista)&&/12\.495 por visita/.test(r1.lista)&&/BCI Essentials/.test(r1.cuentas),r1);
 // Vender: cliente existente con su reserva como 1ª visita
 await p.evaluate(()=>abrirVentaPromo('p1')); await p.fill('#pvv-q','dieg'); await p.waitForTimeout(100);
 await p.evaluate(()=>pvElegirCliente('c1'));
 const r2=await p.evaluate(()=>({r1:document.getElementById('pvv-r1')?.value,metodos:[...document.getElementById('pvv-metodo').options].map(o=>o.value)}));
 ok('Usa la reserva que ya tenía como 1ª visita',r2.r1==='r1'&&r2.metodos.join()==='Efectivo,Transferencia',r2);
 await p.evaluate(()=>{ const f=new Date(); f.setDate(f.getDate()+14); document.getElementById('pvv-f2').value=f.toISOString().slice(0,10); document.getElementById('pvv-h2').value='18:00'; document.getElementById('pvv-b2').value='MARIO';
   document.getElementById('pvv-metodo').value='Transferencia'; pvPintarCuenta(); document.getElementById('pvv-cuenta').value='Mercado Pago'; });
 if(SHOT) await p.screenshot({path:SHOT+'/promo-vender.png'});
 await p.evaluate(()=>guardarVentaPromo()); await p.waitForTimeout(400);
 const resIns=ins.filter(x=>x.tabla==='reservas'&&x.m==='POST'), ven=ins.find(x=>x.tabla==='promocion_ventas'), vis=ins.find(x=>x.tabla==='promocion_visitas');
 ok('Agenda la 2ª visita como reserva "ya pagada"',resIns.length===1&&/visita 2 de 2 · ya pagada/.test(resIns[0].body.notas),resIns);
 ok('Guarda venta con método y cuenta',ven&&ven.body.precio===24990&&ven.body.metodo_pago==='Transferencia'&&ven.body.cuenta==='Mercado Pago'&&ven.body.cliente_id==='c1',ven);
 ok('Guarda las dos visitas',vis&&vis.body.length===2&&vis.body[0].reserva_id==='r1',vis);
 // Cobro: visita 1 al precio de la promo; visita 2 en $0
 await p.evaluate(()=>{
   S.promoVentas=[{id:'v1',promo_nombre:'2 cortes por $24.990',precio:24990,visitas:2,estado:'Por pagar',cliente_nombre:'Diego Soto',metodo_pago:'Transferencia',cuenta:'Mercado Pago'}];
   S.promoVisitas=[{id:'x1',venta_id:'v1',numero:1,reserva_id:'r1',estado:'Agendada'},{id:'x2',venta_id:'v1',numero:2,reserva_id:'r2',estado:'Agendada'}];
   S.reservas.push({id:'r2',nombre_cliente:'Diego Soto',whatsapp_cliente:'+56911112222',fecha:'2026-12-20',hora:'18:00:00',servicio:'Corte Essentials',barbero_nombre:'MARIO',estado:'Confirmada',procesado:false});
 });
 const l1=await p.evaluate(()=>cobroLineaDesde(S.reservas[0])), l2=await p.evaluate(()=>cobroLineaDesde(S.reservas[1]));
 ok('Cobro 1ª visita: total de la promo',l1.lista===24990&&l1.promo.pagar,l1);
 ok('Cobro 2ª visita: $0, ya pagada',l2.lista===0&&!l2.promo.pagar&&/ya pagada/.test(l2.servicio),l2);
 await p.evaluate(()=>abrirCobro('r1'));
 const met=await p.evaluate(()=>({m:document.getElementById('cob-metodo').value,f:document.getElementById('cob-final').value}));
 ok('Modal de cobro con $24.990 y Transferencia',met.m==='Transferencia'&&Number(met.f)===24990,met);
 await p.evaluate(()=>{ cobroToggleAjustes&&cobroToggleAjustes(); cobroDescuento(10); }); await p.waitForTimeout(200);
 const d10=await p.evaluate(()=>({f:document.getElementById('cob-final').value,txt:document.getElementById('m-cobro').innerText}));
 ok('Promo con 10% extra: $22.491 a pagar',Number(d10.f)===22491,d10.f);
 await p.evaluate(()=>document.getElementById('cob-desc-aviso').scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/promo-desc.png'});
 ok('Notificación arriba con el total',/Descuento 10% aplicado · Total a pagar \$22\.491/.test(await p.evaluate(()=>document.getElementById('notif').innerText)));

 const av=await p.evaluate(()=>{ const a=document.getElementById('cob-desc-aviso'); return {h:a.hidden,t:a.innerText}; });
 ok('Aviso: descuento aplicado y total a pagar por transferencia',!av.h&&/Descuento de 10% aplicado sobre la promoción/.test(av.t)&&/\$24\.990 − \$2\.499 = \$22\.491/.test(av.t)&&/por transferencia: \$22\.491/.test(av.t),av);
 await p.evaluate(()=>cobroElegirMetodo('Efectivo')); await p.waitForTimeout(100);
 ok('Al cambiar a efectivo el aviso se actualiza',/en efectivo: \$22\.491/.test(await p.evaluate(()=>document.getElementById('cob-desc-aviso').innerText)));
 await p.evaluate(()=>cobroDescuento(0)); await p.waitForTimeout(100);
 ok('Sin descuento el aviso se oculta',await p.evaluate(()=>document.getElementById('cob-desc-aviso').hidden));
 // Descuento guardado antes de cobrar (desde la promo vendida)
 await p.evaluate(()=>closeM('m-cobro'));
 const vid=await p.evaluate(()=>promoDeReserva('r1').venta.id);
 await p.evaluate(id=>{ pvDescuento(id); pvDescElegir(10); },vid); await p.waitForTimeout(100);
 ok('Vista previa del descuento guardado',/\$22\.491/.test(await p.evaluate(()=>document.getElementById('pvd-previa').innerText)));
 await p.evaluate(()=>pvGuardarDescuento()); await p.waitForTimeout(300);
 const dv=ins.filter(x=>x.tabla==='promocion_ventas'&&x.m==='PATCH').pop();
 ok('Guarda el 10% en la promo vendida',dv&&dv.body.descuento_pct===10,dv);
 ok('La lista muestra el precio con descuento',/−10% · \$22\.491/.test(await p.evaluate(()=>document.getElementById('t-promo-ventas').innerText)));
 await p.evaluate(()=>abrirCobro('r1')); await p.waitForTimeout(200);
 const ap=await p.evaluate(()=>({f:document.getElementById('cob-final').value,av:document.getElementById('cob-desc-aviso').hidden}));
 ok('Al abrir el cobro el descuento guardado ya está aplicado',Number(ap.f)===22491&&!ap.av,ap);
 await p.evaluate(()=>cobroDescuento(15)); await p.waitForTimeout(100);
 const gb=await p.evaluate(()=>{ const b=document.getElementById('cob-guardar-desc'); return {h:b.hidden,t:b.textContent}; });
 ok('Botón "Guardar 15% de descuento y cobrar después"',!gb.h&&/15%/.test(gb.t),gb);
 await p.click('#cob-guardar-desc'); await p.waitForTimeout(300);
 const dv2=ins.filter(x=>x.tabla==='promocion_ventas'&&x.m==='PATCH').pop();
 ok('Guarda el descuento sin cobrar y cierra',dv2&&dv2.body.descuento_pct===15&&!(await p.evaluate(()=>document.getElementById('m-cobro').classList.contains('open'))),dv2);
 // Comentarios
 await p.evaluate(id=>pvComentarios(id),vid); await p.waitForTimeout(100);
 ok('Comentarios: vacío con ayuda',/Sin comentarios todavía/.test(await p.evaluate(()=>document.getElementById('pvc-lista').innerText)));
 await p.fill('#pvc-texto','Pagará con transferencia el viernes');
 await p.click('#pvc-btn'); await p.waitForTimeout(300);
 const rc=rpcs.find(r=>r.n==='promo_venta_comentar');
 ok('Agregar comentario llama a la base con el texto',rc&&rc.body.p_texto==='Pagará con transferencia el viernes'&&rc.body.p_venta===vid,rc);
 await p.evaluate(id=>{ const v=S.promoVentas.find(x=>x.id===id); v.comentarios=[{t:'Pagará con transferencia el viernes',quien:'Mario',at:'2026-12-23T22:00:00Z'}]; pvPintarComentarios(v); renderPromos(); },vid);
 ok('El comentario se ve en la lista de promos vendidas',/💬 Pagará con transferencia el viernes/.test(await p.evaluate(()=>document.getElementById('t-promo-ventas').innerText)));
 await p.evaluate(()=>closeM('m-pv-coment'));
 await p.evaluate(id=>{ const v=S.promoVentas.find(x=>x.id===id); v.descuento_pct=null; renderPromos(); },vid);
 await p.evaluate(()=>nav('promos')); await p.waitForTimeout(200); await p.screenshot({path:'/tmp/promo-coment.png'});
 await p.evaluate(()=>abrirCobro('r1'));
 await p.evaluate(()=>closeM('m-cobro'));
 await p.evaluate(()=>renderPromos());
 const t=await p.evaluate(()=>document.getElementById('t-promo-ventas').textContent);
 ok('Tabla: por pagar, cuenta y botón cobrar',/Por pagar/.test(t)&&/Mercado Pago/.test(t)&&/Cobrar \$24\.990/.test(t),t);
 if(SHOT) await p.screenshot({path:SHOT+'/promo-lista.png',fullPage:true});
 await p.setViewportSize({width:390,height:844}); await p.waitForTimeout(300);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Celular sin desborde',w.sw<=w.vw+1,w);
 // ── Promoción grupal: 2 amigos, paga uno, cada uno con su ficha ──
 await p.setViewportSize({width:1360,height:900});
 await p.evaluate(()=>{ closeM('m-promo-venta'); abrirPromo(); });
 await p.click('input[name="mp-modo"][value="grupo"]');
 ok('Tipo grupal cambia a "N° de personas"',await p.evaluate(()=>document.getElementById('mp-visitas-lbl').textContent==='N° de personas'));
 await p.fill('#mp-nombre','2 amigos por $22.000'); await p.fill('#mp-precio','22000');
 ins.length=0; await p.evaluate(()=>guardarPromo()); await p.waitForTimeout(300);
 const pg=ins.find(x=>x.tabla==='promociones');
 ok('Guarda la promo como grupal',pg&&pg.body.modo==='grupo'&&pg.body.precio===22000,pg);
 await p.evaluate(()=>{ S.promos.push({id:'p2',nombre:'2 amigos por $22.000',servicio:'Corte Essentials',visitas:2,precio:22000,metodos:['Efectivo'],activa:true,modo:'grupo'}); renderPromos(); });
 ok('Tarjeta: "Para 2 personas · paga una"',await p.evaluate(()=>/Para 2 personas/.test(document.getElementById('promo-lista').textContent)&&/11\.000 por persona/.test(document.getElementById('promo-lista').textContent)));
 await p.evaluate(()=>{ S.clientes.push({id:'c2',nombre:'Tomás',apellido:'Rojas',whatsapp:'+56933334444'}); abrirVentaPromo('p2'); pvElegirCliente('c1'); });
 await p.waitForTimeout(150);
 const pvh=await p.evaluate(()=>({t:document.getElementById('pvv-visitas').textContent,nota:document.getElementById('pvv-nota').textContent}));
 ok('Venta grupal: pide la persona 2 y explica quién paga',/Persona 1 \(paga la promoción\)/.test(pvh.t)&&/Persona 2/.test(pvh.t)&&/cada una queda con su propia ficha/.test(pvh.nota),pvh);
 await p.fill('#pvv-pn2','Tomás Rojas · +56933334444'); await p.evaluate(()=>pvAutocompletar(2));
 ok('Elegir un cliente de la lista separa nombre y WhatsApp',await p.evaluate(()=>document.getElementById('pvv-pn2').value==='Tomás Rojas'&&document.getElementById('pvv-pw2').value==='+56933334444'));
 await p.evaluate(()=>{ const hoy=ahoraEnChile().fecha; document.getElementById('pvv-f2').value=hoy; document.getElementById('pvv-h2').value='18:00'; document.getElementById('pvv-b2').value='FELIPE'; if(!document.getElementById('pvv-r1')||!document.getElementById('pvv-r1').value){ document.getElementById('pvv-f1').value=hoy; document.getElementById('pvv-h1').value='18:00'; document.getElementById('pvv-b1').value='MARIO'; } });
 ins.length=0; await p.evaluate(()=>{ window.__n=[]; const o=notify; notify=(m,t)=>{__n.push(m); o(m,t);}; guardarVentaPromo(); }); await p.waitForTimeout(400);
 let rg=ins.filter(x=>x.tabla==='reservas'&&x.m==='POST'), vg=ins.find(x=>x.tabla==='promocion_visitas'), vv=ins.find(x=>x.tabla==='promocion_ventas');
 ok('La reserva del amigo queda a su nombre y WhatsApp',(rg=rg.filter(x=>x.body.nombre_cliente!=='Diego Soto')).length===1&&rg[0].body.nombre_cliente==='Tomás Rojas'&&rg[0].body.whatsapp_cliente==='+56933334444'&&/invitado de Diego Soto · ya pagada/.test(rg[0].body.notas),rg);
 ok('Paga Diego: la venta es a su nombre',vv&&vv.body.cliente_nombre==='Diego Soto'&&vv.body.precio===22000,vv);
 ok('Cada visita guarda su persona',vg&&vg.body[0].cliente_nombre==='Diego Soto'&&vg.body[1].cliente_nombre==='Tomás Rojas'&&vg.body[1].cliente_id==='c2',vg&&vg.body);
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
