// Mi Agenda: boletas de honorarios por emitir (anotar folio) y clave del SII del profesional.
const { chromium } = require('playwright'); const fs=require('fs');
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:860}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 let PEND=[{id:'h1',fecha:'2026-11-30',monto_total:9000,detalle:'Corte y barba',cliente_nombre:'Juan Pérez',estado:'por_emitir',error:'Emisión automática aún no activada: emítela en el SII y anota el folio.'},
           {id:'h2',fecha:'2026-11-30',monto_total:7000,detalle:'Corte',cliente_nombre:'Luis',estado:'por_emitir',error:null}];
 let PROV='sii', HMODO='clave_propia'; const api=[];
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/supabase\.co\//, r=>{const u=r.request().url(); const acc=r.request().headers()['accept']||''; const json=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
   if(/rpc\/boletas_credenciales_estado/.test(u)) return json(HMODO==='autorizado'?[{titular:'local',barbero_id:null,rut_visible:'•••824-4',rut_autorizado:'20425824-4'}]:[]);
   if(/\/barberias\?/.test(u)&&/boletas_proveedor/.test(u)) return json(/pgrst\.object/.test(acc)?{boletas_proveedor:PROV,boletas_hon_modo:HMODO}:[{boletas_proveedor:PROV,boletas_hon_modo:HMODO}]);
   if(/\/barberos\?/.test(u)&&/boletas_tipo_dte/.test(u)){ const t=/id=eq\.p2/.test(u)?null:0; return json(/pgrst\.object/.test(acc)?{boletas_tipo_dte:t,boletas_emisor_ref:'x'}:[{boletas_tipo_dte:t,boletas_emisor_ref:'x'}]); }
   if(/\/boletas\?/.test(u)) return json(/estado=eq.por_anular/.test(u)?[]:PEND);
   json([]);});
 await p.route(/\/api\/boletas$/, async r=>{ const body=JSON.parse(r.request().postData()||'{}'); api.push(body);
   if(body.accion==='anotar_folio'){ PEND=PEND.filter(x=>x.id!==body.boletaId); return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}); }
   if(body.accion==='guardar_credencial') return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"rut_visible":"•••111-1"}'});
   r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}); });
 await p.goto('http://localhost:8765/mi-agenda.html'); await p.waitForTimeout(700);
 const r1=await p.evaluate(async()=>{
   document.getElementById('login-view').style.display='none'; document.getElementById('app-view').style.display='';
   NEGOCIO_ID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe'; BARBERO={id:'p1',nombre:'MARIO',boletas_tipo_dte:0};
   await cargarBoletasMi();
   return {aviso:!document.getElementById('bol-aviso').hidden, avisoTxt:document.getElementById('bol-aviso-txt').textContent, caja:!document.getElementById('bol-mi').hidden,
     txt:document.getElementById('bol-mi-pend').textContent, clave:!document.getElementById('bol-mi-clave').hidden, est:document.getElementById('bol-mi-clave-est').textContent};
 });
 ok('Aviso en la agenda: 2 boletas por emitir',r1.aviso&&/2 boletas de honorarios/.test(r1.avisoTxt),r1);
 ok('Lista con montos y sin el aviso técnico',r1.caja&&/\$9\.000/.test(r1.txt)&&/Juan Pérez/.test(r1.txt)&&!/no activada/.test(r1.txt),r1.txt);
 ok('Con SII directo pide su clave',r1.clave&&/Todavía no/.test(r1.est),r1);
 await p.evaluate(()=>cambiarTab('comisiones'));
 await p.fill('#bolm-f-h1','777'); await p.evaluate(()=>bolMiAnotar('h1')); await p.waitForTimeout(2000);
 const r2=await p.evaluate(()=>({txt:document.getElementById('bol-aviso-txt').textContent,n:document.querySelectorAll('[id^=bolm-f-]').length}));
 ok('Anotar folio: queda 1 pendiente',api.some(x=>x.accion==='anotar_folio'&&x.folio==='777')&&r2.n===1&&/1 boleta/.test(r2.txt),r2);
 await p.fill('#bol-mi-rut','11.111.111-1'); await p.fill('#bol-mi-pass','clave123'); await p.evaluate(()=>bolMiGuardarClave()); await p.waitForTimeout(300);
 const g=api.find(x=>x.accion==='guardar_credencial');
 ok('Guarda su clave como profesional y limpia el campo',g&&g.titular==='profesional'&&g.clave==='clave123'&&(await p.inputValue('#bol-mi-pass'))===''&&/guardada/i.test(await p.textContent('#bol-mi-msg')),g);
 await p.screenshot({path:'/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad/bol-miagenda.png',fullPage:false});
 const r3=await p.evaluate(async()=>{ BOL_PROVEEDOR=null; BARBERO={id:'p2',nombre:'OTRO',boletas_tipo_dte:null}; await cargarBoletasMi(); return {caja:!document.getElementById('bol-mi').hidden,aviso:!document.getElementById('bol-aviso').hidden}; });
 ok('Profesional sin honorarios no ve nada',!r3.caja&&!r3.aviso,r3);
 PROV='ninguno';
 const r4=await p.evaluate(async()=>{ BOL_PROVEEDOR=null; BARBERO={id:'p1',nombre:'MARIO',boletas_tipo_dte:0}; await cargarBoletasMi(); return !document.getElementById('bol-mi').hidden; });
 ok('Boletas desactivadas: no aparece nada',r4===false);
 PROV='sii';
 const r5=await p.evaluate(async()=>{ BARBERO={id:'p1',nombre:'MARIO',boletas_tipo_dte:null}; cambiarTab('comisiones'); await new Promise(r=>setTimeout(r,500)); return {caja:!document.getElementById('bol-mi').hidden,clave:!document.getElementById('bol-mi-clave').hidden}; });
 ok('Al abrir Mis ventas revisa de nuevo (sin cerrar la app) y muestra la clave',r5.caja&&r5.clave,r5);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 HMODO='autorizado';
 const r6=await p.evaluate(async()=>{ BARBERO={id:'p1',nombre:'MARIO',boletas_tipo_dte:0}; await cargarBoletasMi(); return {form:document.getElementById('bol-mi-clave-form').hidden,btn:document.getElementById('bol-mi-btn-guardar').hidden,txt:document.getElementById('bol-mi-autorizar').textContent}; });
 ok('Modo autorizado: no pide clave y muestra a quién autorizar',r6.form&&r6.btn&&/20425824-4/.test(r6.txt)&&/Autorizar usuarios/.test(r6.txt),r6);
 ok('Sin desborde en celular',w.sw<=w.vw+1,w);
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
