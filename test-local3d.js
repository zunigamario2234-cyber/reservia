// Local en vivo: maqueta 3D con el estado de cada sillón según la agenda de hoy.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe', UID='u0000000-0000-0000-0000-000000000001';
const now=new Date(); const p2=n=>String(n).padStart(2,'0');
const hoy=now.toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
const minCL=(()=>{ const t=now.toLocaleTimeString('en-GB',{timeZone:'America/Santiago',hour12:false}).split(':'); return (+t[0])*60+(+t[1]); })();
const hh=m=>p2(Math.floor(((m%1440)+1440)%1440/60))+':'+p2(((m%60)+60)%60)+':00';
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte',precio:15000,duracion_min:45,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true},{id:'b2',barberia_id:BID,nombre:'Felipe',activo:true},{id:'b3',barberia_id:BID,nombre:'Diego',activo:true},{id:'b4',barberia_id:BID,nombre:'Nico',activo:true}],
 horario_negocio:[],
 visitas:[{id:'v1',barberia_id:BID,fecha:hoy,hora:hh(minCL-5),cliente_id:'c1',barbero_nombre:'Felipe',servicio:'Corte',valor:15000,estado:'Atendida'}],
 reservas:[
  {id:'r1',barberia_id:BID,fecha:hoy,hora:hh(minCL-10),nombre_cliente:'Luis Soto',whatsapp_cliente:'+56911111111',barbero_nombre:'Mario',servicio:'Corte',estado:'En curso',procesado:false},
  {id:'r2',barberia_id:BID,fecha:hoy,hora:hh(minCL+10),nombre_cliente:'Pedro Rojas',whatsapp_cliente:'+56922222222',barbero_nombre:'Diego',servicio:'Corte',estado:'Pendiente',procesado:false}],
};}
const res=[]; const ok=(n,c,extra)=>{res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(extra)));};
async function sesion(rol,signupFalla){
 const T=datos(rol); const reqs=[]; const rpcs=[];
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}); const p=await b.newPage({viewport:{width:global.VW||1360,height:900},deviceScaleFactor:global.VW?2:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} window.__opened=[]; window.open=function(u){window.__opened.push(u);return {focus(){}}}; },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)\//, r=>{const u=r.request().url(); const m=/three@/.test(u)?'/tmp/cdn/node_modules/three/build/three.min.js':/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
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
 if(minCL<15||minCL>1400){ console.log('OK    (omitido cerca de medianoche)'); return; }
 const {p,b,errs}=await sesion('dueno');
 await p.evaluate(()=>{ nav('agenda'); }); await p.waitForTimeout(300);
 await p.click('.ag-vista button[data-v="local"]');
 await p.waitForFunction(()=>window.L3D&&L3D.ren&&document.querySelectorAll('.l3-chip').length>0,null,{timeout:20000}).catch(()=>{});
 await p.waitForTimeout(800);
 const r=await p.evaluate(()=>({host:L3D.wrap.parentNode.id,n:document.querySelectorAll('.l3-chip').length,chips:[...document.querySelectorAll('.l3-chip')].map(c=>c.className+' | '+c.innerText.replace(/\s+/g,' ')),cal:getComputedStyle(document.querySelector('.cal-wrap')).display,lista:document.getElementById('l3-lista').innerText.replace(/\s+/g,' ')}));
 ok('Essentials sale con 3 sillones y se oculta el calendario',r.n===3&&r.cal==='none'&&r.host==='l3-host-grande',r);
 ok('Sillón de Mario: ocupado hasta, con el cliente',/l3-ocupado/.test(r.chips[0])&&/Mario/.test(r.chips[0])&&/Ocupado hasta/.test(r.chips[0])&&/Luis/.test(r.chips[0]),r.chips[0]);
 ok('Sillón de Felipe: pagado',/l3-pagado/.test(r.chips[1])&&/Pagado/.test(r.chips[1]),r.chips[1]);
 ok('Sillón de Diego: llega alguien en 10 min',/l3-llega/.test(r.chips[2])&&/Pedro/.test(r.chips[2]),r.chips[2]);
 ok('La lista muestra a Nico sin sillón',/Nico/.test(r.lista)&&/Sin sillón/.test(r.lista),r.lista);
 // Pixeles: el canvas dibujó algo
 const px=await p.evaluate(()=>{ const c=L3D.ren.domElement; const g=document.createElement('canvas'); g.width=c.width; g.height=c.height; const x=g.getContext('2d'); x.drawImage(c,0,0); const d=x.getImageData(0,0,g.width,g.height).data; let n=0; for(let i=3;i<d.length;i+=400) if(d[i]>0) n++; return n; });
 ok('El 3D se dibuja',px>200,px);
 const fig=await p.evaluate(()=>({b:L3D.sillas.map(s=>s.barbero.g.visible),c:L3D.sillas.map(s=>s.cliente.visible),esp:L3D.asientos.filter(a=>a.g.visible).length}));
 ok('Barberos en su sillón; cliente sentado solo donde se atiende; 1 esperando en el sofá',fig.b.every(Boolean)&&fig.c[0]&&!fig.c[1]&&!fig.c[2]&&fig.esp===1,fig);
 const ley=await p.evaluate(()=>document.querySelector('.l3-leyenda')?.innerText||'');
 ok('Leyenda de colores visible',/Libre/.test(ley)&&/Llega/.test(ley)&&/Ocupado/.test(ley)&&/Pagado/.test(ley)&&/No disponible/.test(ley),ley);
 // Tocar sillón -> detalle con Cobrar
 await p.click('.l3-chip >> nth=0'); await p.waitForTimeout(200);
 const d=await p.evaluate(()=>({h:document.getElementById('l3-detalle').hidden,t:document.getElementById('l3-detalle').innerText}));
 ok('Detalle del sillón con Cobrar a Luis',!d.h&&/Sillón 1/.test(d.t)&&/Cobrar a Luis/.test(d.t),d);
 // Sin marcar «Llegó», a los 10 minutos pregunta; el botón Llegó lo pasa a ocupado
 const q=await p.evaluate(()=>{ const r=S.reservas.find(x=>x.id==='r1'); r.estado='Pendiente'; const e=L3D.estadoDe('Mario'); return {k:e.k,t:e.t}; });
 ok('Sin marcar, a los 10 min pregunta «¿Llegó?»',q.k==='llega'&&/¿Llegó\?/.test(q.t),q);
 await p.evaluate(()=>{ L3D.seleccionar(null); L3D.seleccionar(0); }); await p.waitForTimeout(200);
 const btns=await p.evaluate(()=>document.getElementById('l3-detalle').innerText);
 ok('El detalle ofrece «Llegó» y «No vino»',/Llegó Luis/.test(btns)&&/No vino/.test(btns),btns);
 await p.click('#l3-detalle button:has-text("Llegó")'); await p.waitForTimeout(400);
 ok('Al marcar Llegó queda ocupado',await p.evaluate(()=>S.reservas.find(x=>x.id==='r1').estado==='En curso'&&L3D.estadoDe('Mario').k==='ocupado'));
 // Reasignar sillón 3 a Nico
 await p.selectOption('.l3-asig select','Nico'); await p.waitForTimeout(400);
 const a=await p.evaluate(()=>({asig:L3D.plano.asignados,chip:document.querySelectorAll('.l3-chip')[0].innerText}));
 ok('Se puede cambiar quién usa el sillón',a.asig[0]==='Nico'&&/Nico/.test(a.chip),a);
 if(process.env.SHOT_DIR){ await p.evaluate(()=>{ L3D.seleccionar(null); L3D.asignar(0,'Mario'); L3D.zoom=1.8; L3D.vista(); }); await p.waitForTimeout(600); await p.evaluate(()=>document.querySelectorAll('.l3-chip').forEach(c=>c.style.opacity=.25)); await p.screenshot({path:process.env.SHOT_DIR+'/local3d.png'}); await p.evaluate(()=>document.querySelectorAll('.l3-chip').forEach(c=>c.style.opacity='')); await p.evaluate(()=>{ L3D.vista('reset'); }); }
 // Volver a la agenda
 await p.click('.ag-vista button[data-v="agenda"]'); await p.waitForTimeout(300);
 ok('Vuelve a la agenda normal',await p.evaluate(()=>getComputedStyle(document.querySelector('.cal-wrap')).display!=='none'&&document.getElementById('local3d').hidden));
 // La agenda sola, sin el local al costado y sin cortarse
 await p.waitForTimeout(300);
 const ag=await p.evaluate(()=>({lado:!!document.getElementById('l3-host-agenda'),sw:document.documentElement.scrollWidth,w:window.innerWidth}));
 ok('La agenda va sola, ocupa todo el ancho y no se corta',!ag.lado&&ag.sw<=ag.w,ag);
 await p.evaluate(()=>nav('dashboard')); await p.waitForTimeout(900);
 const ini=await p.evaluate(()=>({host:L3D.wrap.parentNode.id,chips:document.querySelectorAll('#l3-host-inicio .l3-chip').length,hoy:document.getElementById('vp-hoy').closest('.ini-tira')!==null,prox:!!document.querySelector('.ini-hero #ini-prox')}));
 ok('En Inicio el local va al lado de «Lo que viene» y Ventas de hoy abajo',ini.host==='l3-host-inicio'&&ini.chips===3&&ini.hoy&&ini.prox,ini);
 if(process.env.SHOT_DIR) await p.screenshot({path:process.env.SHOT_DIR+'/inicio-local.png'});
 // Configuración → Local en 3D: describir el local cambia el 3D en vivo
 await p.evaluate(()=>{ nav('config'); }); await p.waitForTimeout(300);
 await p.click('#p-config .tab:has-text("Local en 3D")'); await p.waitForTimeout(1200);
 const c0=await p.evaluate(()=>({host:L3D.wrap.parentNode.id,n1:document.getElementById('l3c-n1').value,fotos:document.querySelectorAll('.l3c-foto').length,sillas:L3D.sillas.length}));
 ok('Configuración muestra 6 espacios de fotos y el 3D del local',c0.host==='l3-host-config'&&c0.fotos===6&&c0.n1==='3'&&c0.sillas===3,c0);
 await p.selectOption('#l3c-lado','der'); await p.fill('#l3c-n1','4'); await p.selectOption('#l3c-pisos','2'); await p.fill('#l3c-n2','2'); await p.uncheck('#l3c-lavado'); await p.waitForTimeout(800);
 const c1=await p.evaluate(()=>({sillas:L3D.sillas.length,zonas:L3D.zonas.map(z=>z.t),p2:!document.getElementById('l3c-p2-fila').hidden,dimW:L3D.dim.W}));
 ok('Cambiar la descripción arma el 3D: 4+2 sillones, segundo piso, sin lavado',c1.sillas===6&&c1.p2&&c1.zonas.includes('2º piso')&&!c1.zonas.includes('Lavado')&&c1.dimW>8,c1);
 if(process.env.SHOT_DIR) await p.screenshot({path:process.env.SHOT_DIR+'/config-local.png'});
 await p.click('#l3c-guardar'); await p.waitForTimeout(600);
 const c2=await p.evaluate(()=>({est:document.getElementById('l3c-estado').textContent,pl:S.barberia.plano_local||JSON.parse(localStorage.getItem('plano-local-'+S.barberia.id)||'null')}));
 ok('Guardar deja el plano con la descripción',c2.pl&&c2.pl.sillones===4&&c2.pl.pisos===2&&c2.pl.sillones_p2===2&&c2.pl.lado==='der'&&c2.pl.lavado===false,c2);
 ok('Sin errores de página',!errs.length,errs);
 await b.close();
 console.log(res.join('\n')); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
