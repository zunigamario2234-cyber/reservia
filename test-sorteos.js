// Sorteos: crear, ver participantes, sortear, agendar premio en $0 y entregar producto.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const T={
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol:'dueno'}],
 barberias:[{id:BID,slug:'essentials-studio',nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',email:'juan@x.cl'},{id:'c2',barberia_id:BID,nombre:'Ana',apellido:'Rojas',whatsapp:'+56912345672'},{id:'c3',barberia_id:BID,nombre:'Luis',apellido:'Mora',whatsapp:'+56912345673'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte',precio:12000,duracion_min:30,activo:true,orden:1},{id:'s2',barberia_id:BID,nombre:'Barba',precio:6000,duracion_min:20,activo:true,orden:2}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Felipe',slug:'felipe',activo:true,comision_pct:50},{id:'b2',barberia_id:BID,nombre:'Mario',slug:'mario',activo:true,comision_pct:50}],
 inventario:[{id:'i1',barberia_id:BID,nombre:'Cera mate',stock:4,precio_venta:9000}],
 horario_negocio:[], bloqueos_profesional:[], reservas:[],
 visitas:[
  {id:'v1',barberia_id:BID,fecha:'2026-11-05',hora:'11:00',cliente_id:'c1',barbero_nombre:'Felipe',servicio:'Corte',valor:12000,estado:'Atendida'},
  {id:'v2',barberia_id:BID,fecha:'2026-11-20',hora:'11:00',cliente_id:'c1',barbero_nombre:'Felipe',servicio:'Corte',valor:12000,estado:'Atendida'},
  {id:'v3',barberia_id:BID,fecha:'2026-11-12',hora:'12:00',cliente_id:'c2',barbero_nombre:'Mario',servicio:'Barba',valor:6000,estado:'Atendida'},
  {id:'v4',barberia_id:BID,fecha:'2026-10-12',hora:'12:00',cliente_id:'c3',barbero_nombre:'Felipe',servicio:'Corte',valor:12000,estado:'Atendida'}],
 sorteos:[], sorteo_premios:[], sorteo_ganadores:[]
};
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1360,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const writes=[]; const rpcs=[];
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage|functions)\//, async r=>{
   const req=r.request(); const u=req.url(); const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)){ const bd=JSON.parse(req.postData()||'{}'); rpcs.push({t,b:bd});
     if(t==='sorteo_guardar') return json('so1');
     if(t==='sorteo_participantes') return json([{cliente_id:'c1',nombre:'Juan Pérez',whatsapp:'+56912345671',atenciones:2}]);
     if(t==='sorteo_realizar'){ T.sorteos[0].estado='Realizado'; T.sorteos[0].participantes=2; T.sorteos[0].realizado_at='2026-12-23T15:00:00Z';
        T.sorteo_ganadores=[{id:'g1',sorteo_id:'so1',premio_id:'pr1',barberia_id:BID,cliente_id:'c1',nombre:'Juan Pérez',whatsapp:'+56912345671',puesto:1,estado:'Pendiente'},{id:'g2',sorteo_id:'so1',premio_id:'pr2',barberia_id:BID,cliente_id:'c2',nombre:'Ana Rojas',whatsapp:'+56912345672',puesto:2,estado:'Pendiente'}]; return json(2); }
     return json(null); }
   if(req.method()!=='GET'){ writes.push({t,u:decodeURIComponent(u),b:JSON.parse(req.postData()||'null')}); return json([],204); }
   const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length});
 });

 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000}).catch(()=>res.push('FALLO no cargó el panel'));
 await p.evaluate(()=>nav('sorteos')); await p.waitForTimeout(600);
 ok('Menú y página Sorteos',await p.evaluate(()=>document.getElementById('page-title').textContent==='Sorteos'&&!!document.querySelector('.nav-item[data-page="sorteos"]')));
 ok('Vacío: invita a crear el primero',/Todavía no hay sorteos/.test(await p.evaluate(()=>document.getElementById('sorteos-lista').innerText)));
 await p.evaluate(()=>Sorteos.nuevo()); await p.waitForTimeout(200);
 await p.fill('#so-titulo','Sorteo de noviembre');
 await p.evaluate(()=>{ document.getElementById('so-desde').value='2026-11-01'; document.getElementById('so-hasta').value='2026-11-30'; Sorteos.previa(); });
 ok('Vista previa: 2 clientes de la barbería en noviembre',/2 clientes participan/.test(await p.evaluate(()=>document.getElementById('so-previa').innerText)));
 await p.check('input[name="so-alcance"][value="profesional"]'); await p.selectOption('#so-barbero','Felipe');
 ok('Solo Felipe: 1 cliente',/1 cliente participa/.test(await p.evaluate(()=>document.getElementById('so-previa').innerText)));
 await p.check('input[name="so-chances"][value="atencion"]');
 ok('Por atención: 2 oportunidades',/2 oportunidades/.test(await p.evaluate(()=>document.getElementById('so-previa').innerText)));
 await p.evaluate(()=>{ Sorteos.agregarPremio(); Sorteos._p(1,'tipo','producto'); Sorteos._p(1,'producto_id','i1'); Sorteos._p(0,'cantidad','2'); });
 ok('Premio producto muestra el stock',/Cera mate \(4 en stock\)/.test(await p.evaluate(()=>document.getElementById('so-premios').innerText)));
 await p.screenshot({path:'/tmp/sorteo-form.png'});
 await p.click('#so-guardar'); await p.waitForTimeout(400);
 const g=rpcs.find(r=>r.t==='sorteo_guardar');
 ok('Guarda con alcance, período, chances y premios',g&&g.b.p.alcance==='profesional'&&g.b.p.barbero_nombre==='Felipe'&&g.b.p.desde==='2026-11-01'&&g.b.p.chances==='atencion'&&g.b.p.premios.length===2&&g.b.p.premios[0].cantidad===2&&g.b.p.premios[1].producto_id==='i1',g&&g.b);
 // Sorteo en borrador
 T.sorteos=[{id:'so1',barberia_id:BID,titulo:'Sorteo de noviembre',alcance:'barberia',barbero_nombre:null,desde:'2026-11-01',hasta:'2026-11-30',servicio:null,chances:'cliente',estado:'Borrador',created_at:'2026-12-23T12:00:00Z'}];
 T.sorteo_premios=[{id:'pr1',sorteo_id:'so1',barberia_id:BID,tipo:'servicio',servicio:'Corte',cantidad:1,orden:1},{id:'pr2',sorteo_id:'so1',barberia_id:BID,tipo:'producto',producto_id:'i1',producto_nombre:'Cera mate',cantidad:1,orden:2}];
 await p.evaluate(()=>Sorteos.recargar()); await p.waitForTimeout(400);
 const card=await p.evaluate(()=>document.getElementById('sorteos-lista').innerText);
 ok('Tarjeta en borrador con participantes y premios',/Sorteo de noviembre/.test(card)&&/2 clientes participan/.test(card)&&/Corte/.test(card)&&/Cera mate/.test(card)&&/Sortear ahora/.test(card),card);
 await p.evaluate(()=>Sorteos.verParticipantes('so1')); await p.waitForTimeout(300);
 ok('Ver participantes',/Juan Pérez/.test(await p.evaluate(()=>document.getElementById('sp-lista').innerText)));
 await p.evaluate(()=>closeM('m-sorteo-part'));
 await p.evaluate(()=>Sorteos.sortear('so1')); await p.waitForTimeout(3000);
 const rul=await p.evaluate(()=>({t:document.getElementById('sr-estado').innerText,g:document.getElementById('sr-ganadores').innerText}));
 ok('Sortea en el servidor y muestra ganadores',rpcs.some(r=>r.t==='sorteo_realizar')&&/2 ganadores/.test(rul.t)&&/Juan Pérez/.test(rul.g)&&/Ana Rojas/.test(rul.g),rul);
 await p.screenshot({path:'/tmp/sorteo-ruleta.png'});
 await p.evaluate(()=>closeM('m-sorteo-ruleta')); await p.waitForTimeout(200);
 const fin=await p.evaluate(()=>document.getElementById('sorteos-lista').innerText);
 ok('Ganadores con acciones según premio',/Agendar premio/.test(fin)&&/Entregar producto/.test(fin)&&/Por agendar/.test(fin)&&/Por entregar/.test(fin),fin);
 await p.screenshot({path:'/tmp/sorteo-lista.png',fullPage:true});
 // Agendar premio
 await p.evaluate(()=>Sorteos.agendar('g1')); await p.waitForTimeout(300);
 const rf=await p.evaluate(()=>({n:document.getElementById('r-nombre').value,s:document.getElementById('r-servicio').value,pr:document.getElementById('r-precio').value,nt:document.getElementById('r-notas').value,g:SORTEO_GANADOR_RES}));
 ok('Agendar: reserva lista con el cliente, servicio y valor $0',rf.n==='Juan Pérez'&&rf.s==='Corte'&&rf.pr==='0'&&/Premio del sorteo/.test(rf.nt)&&rf.g==='g1',rf);
 await p.evaluate(()=>{ document.getElementById('r-hora').value='15:00'; document.getElementById('r-profesional').value='Felipe'; });
 await p.route(/supabase\.co\/rest\/v1\/reservas\?/, r=>r.request().method()==='POST'?r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'res9'})}):r.fallback());
 await p.evaluate(()=>{ window.abrirWA=()=>{}; return guardarReserva(); }); await p.waitForTimeout(500);
 const vin=rpcs.find(r=>r.t==='sorteo_vincular_reserva');
 ok('Al guardar la hora queda ligada al premio',vin&&vin.b.p_ganador==='g1'&&vin.b.p_reserva==='res9',vin);
 // Entregar producto
 await p.evaluate(()=>Sorteos.entregar('g2')); await p.waitForTimeout(200);
 ok('Entregar: explica $0 e inventario',/\$0/.test(await p.evaluate(()=>document.getElementById('se-txt').innerText)));
 await p.click('#se-ok'); await p.waitForTimeout(400);
 const ent=rpcs.find(r=>r.t==='sorteo_entregar_producto');
 ok('Entrega el producto con quién lo entrega',ent&&ent.b.p_ganador==='g2'&&ent.b.p_barbero==='Felipe',ent);
 // Cobro de la reserva del premio
 const ln=await p.evaluate(()=>cobroLineaDesde({id:'res9',servicio:'Corte',barbero_nombre:'Felipe',fecha:'2026-12-30',hora:'15:00',nombre_cliente:'Juan Pérez',sorteo_ganador_id:'g1'}));
 ok('Cobro del premio en $0, marcado como premio',ln.lista===0&&ln.premio&&/premio de sorteo/.test(ln.servicio),ln);
 await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>nav('sorteos')); await p.waitForTimeout(500);
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Celular sin desborde',w.sw<=w.vw+1,w);
 await p.screenshot({path:'/tmp/sorteo-movil.png',fullPage:true});
 ok('Sin errores de JavaScript',errs.length===0,errs);
 console.log(res.join('\n')); await b.close(); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
