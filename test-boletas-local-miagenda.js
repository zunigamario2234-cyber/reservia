// Mi Agenda: boleta del LOCAL por emitir del corte que cobró el profesional (modo asistido).
const { chromium } = require('playwright'); const fs=require('fs');
const SHOT=process.env.SHOT_DIR||null;
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:SHOT?2:1}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 let LOC=[{id:'l1',fecha:'2026-12-01',monto_total:7500,detalle:'Corte',cliente_nombre:'Diego Soto',medio_pago:'PAGO_ELECTRONICO',estado:'por_emitir',emisor:'local'}];
 let TIPO=null; const api=[];
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/supabase\.co\//, r=>{const u=r.request().url(); const acc=r.request().headers()['accept']||''; const json=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
   if(/rpc\/boletas_credenciales_estado/.test(u)) return json([{titular:'profesional',barbero_id:'p1',rut_visible:'•••674-0',rut_autorizado:null}]);
   if(/\/barberias\?/.test(u)&&/boletas_proveedor/.test(u)) return json(/pgrst\.object/.test(acc)?{boletas_proveedor:'sii',boletas_hon_modo:'clave_propia'}:[{boletas_proveedor:'sii',boletas_hon_modo:'clave_propia'}]);
   if(/\/barberos\?/.test(u)&&/boletas_tipo_dte/.test(u)) return json(/pgrst\.object/.test(acc)?{boletas_tipo_dte:TIPO,boletas_emisor_ref:'x'}:[{boletas_tipo_dte:TIPO,boletas_emisor_ref:'x'}]);
   if(/\/boletas\?/.test(u)) return json([]);
   json([]);});
 await p.route(/\/api\/boletas$/, async r=>{ const body=JSON.parse(r.request().postData()||'{}'); api.push(body); const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,...o})});
   if(body.accion==='locales_mias') return j({boletas:LOC});
   if(body.accion==='anotar_folio'){ LOC=LOC.filter(x=>x.id!==body.boletaId); return j({}); }
   j({}); });
 await p.goto('http://localhost:8765/mi-agenda.html'); await p.waitForTimeout(700);
 // Vicente: sin honorarios, solo la del local
 const r1=await p.evaluate(async()=>{
   document.getElementById('login-view').style.display='none'; document.getElementById('app-view').style.display='';
   NEGOCIO_ID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe'; BARBERO={id:'p3',nombre:'VICENTE',boletas_tipo_dte:null};
   await cargarBoletasMi();
   return {caja:!document.getElementById('bol-mi').hidden, hon:!document.getElementById('bol-mi-hon').hidden, loc:document.getElementById('bol-mi-local').textContent, aviso:document.getElementById('bol-aviso-txt').textContent};
 });
 ok('Sin honorarios: ve solo la boleta del local de su corte',r1.caja&&!r1.hon&&/\$7\.500/.test(r1.loc)&&/Pago Electrónico/.test(r1.loc),r1);
 ok('Aviso: 1 boleta por emitir',/1 boleta por emitir/.test(r1.aviso),r1);
 // Modal justo después de cobrar
 TIPO=0;
 await p.evaluate(()=>{ BARBERO={id:'p1',nombre:'FELIPE',boletas_tipo_dte:0}; bolLocalModal([{id:'l1',monto_total:7500,detalle:'Corte',cliente_nombre:'Diego Soto',medio_pago:'PAGO_ELECTRONICO',folio_sugerido:'5004'}]); });
 const r2=await p.evaluate(()=>({open:document.getElementById('m-bol-local').classList.contains('open'),txt:document.getElementById('m-bol-local').textContent}));
 ok('Trae el folio sugerido ya escrito',(await p.inputValue('#bolx-f-l1'))==='5004');
 ok('Al cobrar se abre "Boleta del local por emitir" con monto y método',r2.open&&/\$7\.500/.test(r2.txt)&&/E-Boleta/.test(r2.txt),r2);
 if(SHOT) await p.screenshot({path:SHOT+'/2-modal-local.png'});
 await p.fill('#bolx-f-l1','5004'); await p.evaluate(()=>bolMiAnotarLocal('l1','bolx')); await p.waitForTimeout(900);
 const r3=await p.evaluate(()=>({open:document.getElementById('m-bol-local').classList.contains('open'),aviso:!document.getElementById('bol-aviso').hidden}));
 ok('Guardar folio: anota, cierra el aviso y la ventana',api.some(x=>x.accion==='anotar_folio'&&x.boletaId==='l1'&&x.folio==='5004')&&!r3.open&&!r3.aviso,r3);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Sin desborde en celular',w.sw<=w.vw+1,w);
 ok('sin errores de página',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
