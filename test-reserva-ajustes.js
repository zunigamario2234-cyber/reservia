// Reserva: duración y valor propios, y agendar encima de otra hora a propósito.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe', UID='u0000000-0000-0000-0000-000000000001';
global.WRITES=[]; global.CHOCA=true;
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:15,iva_pct:19}],
 clientes:[], horario_negocio:[], visitas:[],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte Essentials',precio:15000,duracion_min:45,activo:true,orden:1},{id:'s2',barberia_id:BID,nombre:'Essentials Plus',precio:26000,duracion_min:90,activo:true,orden:2}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true}],
 reservas:[{id:'r1',barberia_id:BID,fecha:hoy,hora:'15:00:00',nombre_cliente:'Luis Soto',whatsapp_cliente:'+56911111111',barbero_nombre:'Mario',servicio:'Corte Essentials',estado:'Confirmada',procesado:false},
  {id:'r2',barberia_id:BID,fecha:hoy,hora:'15:45:00',nombre_cliente:'Pedro',whatsapp_cliente:'+56922222222',barbero_nombre:'Mario',servicio:'Corte Essentials',estado:'Confirmada',procesado:false,duracion_min:30,precio:12000}],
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
   if(req.method()!=='GET'){ const body=req.postData()?JSON.parse(req.postData()):null; global.WRITES.push({m:req.method(),t,body});
     if(t==='reservas'&&req.method()==='PATCH'&&body&&!body.permitir_tope&&global.CHOCA) return json({code:'P0001',message:'Ese horario ya está ocupado: Mario tiene otra reserva a las 15:30 que se cruza. Elige otra hora.'},400);
     return json([],204); }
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
 const {p,b,errs}=await sesion('dueno');
 await p.evaluate(()=>abrirEditarReserva('r1')); await p.waitForTimeout(300);
 const a0=await p.evaluate(()=>({d:document.getElementById('r-duracion').placeholder,pr:document.getElementById('r-precio').placeholder,ay:document.getElementById('r-ajustes-ayuda').textContent}));
 ok('Al editar muestra la duración y el valor del servicio',a0.d==='45'&&a0.pr==='15000'&&/45 min/.test(a0.ay),a0);
 await p.selectOption('#r-servicio','Essentials Plus'); await p.fill('#r-duracion','60'); await p.fill('#r-precio','22000');
 await p.click('#m-reserva button:has-text("Guardar")'); await p.waitForTimeout(500);
 const w1=global.WRITES.filter(w=>w.t==='reservas').pop();
 const t1=await p.evaluate(()=>({h:document.getElementById('r-tope').hidden,t:document.getElementById('r-tope').innerText,abierto:document.getElementById('m-reserva').classList.contains('open')}));
 ok('Manda duración 60 y valor 22.000 para esta reserva',w1&&w1.body.duracion_min===60&&w1.body.precio===22000&&w1.body.servicio==='Essentials Plus',w1&&w1.body);
 ok('Si se topa, pregunta si agendar igual encima (sin cerrar)',!t1.h&&/15:30/.test(t1.t)&&/Agendar igual/.test(t1.t)&&t1.abierto,t1);
 await p.click('#r-tope button'); await p.waitForTimeout(600);
 const w2=global.WRITES.filter(w=>w.t==='reservas').pop();
 ok('«Agendar igual» guarda con permiso de tope',w2&&w2.body.permitir_tope===true&&w2.body.duracion_min===60,w2&&w2.body);
 // Duración igual a la del servicio no se guarda como ajuste
 await p.evaluate(()=>abrirEditarReserva('r2')); await p.waitForTimeout(200);
 const a2=await p.evaluate(()=>({d:document.getElementById('r-duracion').value,pr:document.getElementById('r-precio').value}));
 ok('Una reserva con ajustes los muestra al editarla',a2.d==='30'&&a2.pr==='12000',a2);
 // Agenda y cobro usan los ajustes
 const ag=await p.evaluate(()=>({dur:durDe(S.reservas.find(r=>r.id==='r2')),lista:cobroLineaDesde(S.reservas.find(r=>r.id==='r2')).lista}));
 ok('La agenda usa 30 min y el cobro $12.000',ag.dur===30&&ag.lista===12000,ag);
 ok('Sin errores de página',!errs.length,errs);
 await b.close(); console.log(res.join('\n')); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
