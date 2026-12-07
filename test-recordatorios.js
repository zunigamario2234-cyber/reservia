// Recordatorios del día por WhatsApp, avisos de gift card y etiquetas del IVA.
const { chromium } = require('playwright'); const fs=require('fs');
const REF='dqoqykngmtxtvbokxbzp', BID='b0000000-0000-0000-0000-000000000001', UID='u0000000-0000-0000-0000-000000000001';
const man=new Date(Date.now()+864e5).toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
function datos(rol){ return {
 perfiles:[{id:UID,barberia_id:BID,nombre:'Mario',rol}],
 barberias:[{id:BID,nombre:'Essentials Studio',direccion:'Av. Siempre Viva 123, Talagante',rubro:'barberia',modo_tema:'claro',color_marca:'#7B8D76',intervalo_min:30,iva_pct:19}],
 clientes:[{id:'c1',barberia_id:BID,nombre:'Juan',apellido:'Pérez',whatsapp:'+56912345671',created_at:'2026-10-01T10:00:00Z'}],
 servicios:[{id:'s1',barberia_id:BID,nombre:'Corte clásico',precio:12000,duracion_min:30,activo:true,orden:1}],
 barberos:[{id:'b1',barberia_id:BID,nombre:'Mario',activo:true},{id:'b2',barberia_id:BID,nombre:'Felipe',activo:true}],
 horario_negocio:[], visitas:[],
 gift_cards:[{id:'g1',barberia_id:BID,codigo:'GC-1',servicio:'Corte clásico',valor:12000,estado:'Por confirmar',de_nombre:'Ana',para_nombre:'Pedro',created_at:'2026-12-07T10:00:00Z'}],
 reservas:[
  {id:'r1',barberia_id:BID,fecha:man,hora:'18:00:00',nombre_cliente:'MARIO zúñiga',whatsapp_cliente:'+56912345671',barbero_nombre:'Felipe',servicio:'Corte clásico',estado:'Pendiente',procesado:false},
  {id:'r2',barberia_id:BID,fecha:man,hora:'10:00:00',nombre_cliente:'Luis',whatsapp_cliente:'+56911111111',barbero_nombre:'Mario',servicio:'Barba',estado:'Pendiente',procesado:false},
  {id:'r3',barberia_id:BID,fecha:man,hora:'11:00:00',nombre_cliente:'Sin Fono',whatsapp_cliente:'',barbero_nombre:'Mario',servicio:'Barba',estado:'Pendiente',procesado:false},
  {id:'r4',barberia_id:BID,fecha:man,hora:'12:00:00',nombre_cliente:'Cancelado',whatsapp_cliente:'+56922222222',barbero_nombre:'Mario',servicio:'Barba',estado:'Cancelada',procesado:false}],
};}
const res=[]; const ok=(n,c,extra)=>{res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(extra)));};
async function sesion(rol,signupFalla){
 const T=datos(rol); const reqs=[]; const rpcs=[];
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:global.VW||1360,height:900},deviceScaleFactor:global.VW?2:1});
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
 const {p,b,errs}=await sesion('dueno');
 // Inicio: fila de gift cards por confirmar
 await p.evaluate(()=>{ nav('dashboard'); }); await p.waitForTimeout(400);
 const gi=await p.evaluate(()=>({v:document.getElementById('d-gifts-conf')?.textContent,h:document.querySelector('#d-gifts-conf')?.closest('.ini-fila')?.hidden}));
 ok('Inicio muestra "Gift cards por confirmar" con 1',gi.v==='1'&&gi.h===false,gi);
 // Vigía: llega una gift card nueva -> aviso
 await p.evaluate(()=>{ GIFT_CONOCIDAS=new Set(); }); await p.evaluate(()=>giftVigilar()); await p.waitForTimeout(300);
 const av=await p.evaluate(()=>document.getElementById('aviso-reserva')?.innerText||'');
 ok('Con el panel abierto avisa la gift card nueva',/Gift card por confirmar/.test(av)&&/Ana/.test(av),av);
 // IVA
 await p.evaluate(()=>{ nav('costos'); }); await p.waitForTimeout(200);
 const iva=await p.evaluate(()=>{ try{ renderIVA&&renderIVA(); }catch(e){} return document.getElementById('iva-resultado')?.innerText||''; });
 ok('Resultado IVA dice débito y crédito fiscal',/IVA ventas \(débito fiscal\)/.test(iva)&&/IVA compras \(crédito fiscal\)/.test(iva),iva);
 // Recordatorios
 await p.evaluate(m=>{ nav('agenda'); document.getElementById('ag-fecha').value=m; renderAgenda(); },man); await p.waitForTimeout(300);
 await p.click('#ag-btn-reco'); await p.waitForTimeout(200);
 const r=await p.evaluate(()=>({open:document.getElementById('m-recordatorios').classList.contains('open'),t:document.getElementById('reco-titulo').textContent,filas:[...document.querySelectorAll('.reco-fila')].map(x=>x.innerText.replace(/\s+/g,' ')),btn:document.getElementById('reco-sig').textContent}));
 ok('Abre la lista de mañana',r.open&&/mañana/.test(r.t),r);
 ok('Ordenada por hora, sin canceladas, marca la que no tiene WhatsApp',r.filas.length===3&&/^10:00/.test(r.filas[0])&&/Sin WhatsApp/.test(r.filas[1])&&/^18:00/.test(r.filas[2]),r.filas);
 ok('Botón dice a quién le toca',/Enviar a Luis · 10:00/.test(r.btn),r.btn);
 await p.click('#reco-sig'); await p.waitForTimeout(150);
 await p.click('#reco-sig'); await p.waitForTimeout(150);
 const o=await p.evaluate(()=>({op:window.__opened.slice(),btn:document.getElementById('reco-sig').textContent,dis:document.getElementById('reco-sig').disabled,c:document.getElementById('reco-cuenta').textContent}));
 const m2=decodeURIComponent((o.op[1]||'').split('text=')[1]||'');
 ok('Abre WhatsApp de a uno, al número correcto',o.op.length===2&&/56911111111/.test(o.op[0])&&/56912345671/.test(o.op[1]),o.op);
 ok('Mensaje con nombre bonito, mañana, hora, profesional y dirección',/¡Hola Mario!/.test(m2)&&/mañana a las 18:00/.test(m2)&&/con Felipe/.test(m2)&&/Siempre Viva/.test(m2),m2);
 ok('Al terminar queda listo y cuenta 2 de 2',o.dis&&/todos enviados/.test(o.btn)&&/2 de 2/.test(o.c),o);
 // Recuerda lo enviado al reabrir
 await p.evaluate(()=>{ closeM('m-recordatorios'); abrirRecordatorios(); });
 ok('Al reabrir recuerda lo ya enviado',await p.evaluate(()=>/2 de 2/.test(document.getElementById('reco-cuenta').textContent)));
 if(process.env.SHOT_DIR) await p.locator('#m-recordatorios .modal').screenshot({path:process.env.SHOT_DIR+'/recordatorios.png'});
 ok('Sin errores de página',!errs.length,errs);
 await b.close();
 console.log(res.join('\n')); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
