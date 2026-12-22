// Aviso de confirmación: grande, arriba al centro, encima de las ventanas.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const T={
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol:'dueno'}],
 barberias:[{id:BID,slug:'essentials-studio',nombre:'Essentials Studio',rubro:'barberia',modo_tema:'oscuro',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Felipe',slug:'felipe',activo:true,comision_pct:50},{id:'b2',barberia_id:BID,nombre:'Mario',slug:'mario',activo:true,comision_pct:50}],
 horario_negocio:[], bloqueos_profesional:[],
 visitas:[{id:'v1',barberia_id:BID,fecha:'2026-12-15',hora:'11:00',cliente_id:'c1',barbero_nombre:'Felipe',servicio:'Corte',valor:12000,propina:0,metodo_pago:'Efectivo',estado:'Atendida'}],
 reservas:[
  {id:'r1',barberia_id:BID,fecha:'2026-12-19',hora:'15:00',nombre_cliente:'Luis',barbero_nombre:'Felipe',servicio:'Corte',estado:'Pendiente',procesado:false,fuente:'Web propia'},
  {id:'r2',barberia_id:BID,fecha:'2026-12-14',hora:'10:00',nombre_cliente:'Ana',barbero_nombre:'Felipe',servicio:'Corte',estado:'Confirmada',procesado:false},
  {id:'r3',barberia_id:BID,fecha:'2026-12-16',hora:'12:00',nombre_cliente:'Otro',barbero_nombre:'Mario',servicio:'Corte',estado:'Pendiente',procesado:false},
  {id:'r4',barberia_id:BID,fecha:'2026-12-21',hora:'12:00',nombre_cliente:'Próxima',barbero_nombre:'Felipe',servicio:'Corte',estado:'Pendiente',procesado:false}]
};
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1360,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const writes=[];
 await p.addInitScript(([ref,uid])=>{ try{ localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'x.y.z',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+36000,expires_in:36000,token_type:'bearer',user:{id:uid,email:'m@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}})); }catch(e){} },[REF,UID]);
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':/chart/i.test(u)?'/tmp/cdn/node_modules/chart.js/dist/chart.umd.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,contentType:'application/javascript',body:''});});
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage|functions)\//, async r=>{
   const req=r.request(); const u=req.url(); const json=(o,st=200,h={})=>r.fulfill({status:st,contentType:'application/json',headers:h,body:JSON.stringify(o)});
   if(/\/auth\/v1\/user/.test(u)) return json({id:UID,email:'m@x.cl'});
   const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1];
   if(/\/rest\/v1\/rpc\//.test(u)) return json([]);
   if(req.method()!=='GET'){ writes.push({t,u:decodeURIComponent(u),b:JSON.parse(req.postData()||'null')}); return json([],204); }
   const rows=(T[t]||[]).slice(); const acc=req.headers()['accept']||'';
   if(/pgrst\.object/.test(acc)) return rows[0]?json(rows[0]):json({code:'PGRST116'},406);
   json(rows,200,{'content-range':'0-'+Math.max(rows.length-1,0)+'/'+rows.length});
 });

 await p.goto('http://localhost:8765/app.html');
 await p.waitForFunction(()=>document.getElementById('loading-screen')&&document.getElementById('loading-screen').style.display==='none',null,{timeout:15000});
 await p.evaluate(()=>{ nav('agenda'); notify('Reserva guardada ✓'); }); await p.waitForTimeout(500);
 const r=await p.evaluate(()=>{ const n=document.getElementById('notif'); const b=n.getBoundingClientRect(); return {top:b.top,h:b.height,txt:n.innerText,fs:getComputedStyle(n).fontSize,cx:b.left+b.width/2,w:innerWidth}; });
 ok('Aparece arriba',r.top<40,r); ok('Centrado',Math.abs(r.cx-r.w/2)<2,r); ok('Letra grande',parseFloat(r.fs)>=15,r); ok('Sin ✓ duplicado en el texto',/Reserva guardada$/.test(r.txt.trim()),r);
 await p.screenshot({path:'/tmp/notif-ok.png',clip:{x:300,y:0,width:760,height:140}});
 await p.evaluate(()=>{ openM('m-reserva'); notify('Falta el nombre del cliente','err'); }); await p.waitForTimeout(500);
 ok('Se ve encima de una ventana abierta',await p.evaluate(()=>{ const n=document.getElementById('notif').getBoundingClientRect(); const el=document.elementFromPoint(n.left+n.width/2,n.top+n.height/2); return !!el&&!!el.closest('#notif'); }));
 await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>{ closeM('m-reserva'); notify('Cambios guardados ✓'); }); await p.waitForTimeout(500);
 await p.screenshot({path:'/tmp/notif-movil.png',clip:{x:0,y:0,width:390,height:160}});
 await p.click('#notif'); await p.waitForTimeout(400);
 ok('Un toque lo cierra',await p.evaluate(()=>!document.getElementById('notif').classList.contains('show')));
 ok('Sin errores',errs.length===0,errs);
 console.log(res.join('\n')); await b.close(); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
