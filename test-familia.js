// Familia: reservar para un hijo desde la página pública, el Club y el panel.
const { chromium } = require('playwright'); const fs=require('fs');
const BID='b0000000-0000-4000-8000-000000000001', CID='c0000000-0000-0000-0000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT=process.env.SHOT_DIR||null;
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
(async()=>{
 // ── Página pública ──
 { const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900},deviceScaleFactor:SHOT?2:1}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const rpcs=[];
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
   await p.route('**/api/**', r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
   await p.route(/supabase\.co\/(rest|auth)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
     if(/\/rpc\//.test(u)){ rpcs.push({n:t,b:JSON.parse(r.request().postData()||'{}')}); if(t==='crear_reserva_publica_abono') return j({id:'r9',requiere_abono:false}); return j(null); }
     if(t==='barberias') return j({id:BID,nombre:'Essentials Studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#7B8D76',intervalo_min:30});
     j([]); });
   await p.goto('http://localhost:8765/reservar.html?id='+BID); await p.waitForTimeout(900);
   await p.evaluate(()=>{ SEL.servicio={nombre:'Corte',precio:12000}; SEL.profesional={nombre:'Felipe',id:'p1'}; SEL.fecha='2027-03-03'; SEL.hora='10:00'; irPaso(4); });
   await p.waitForTimeout(200);
   ok('Pública: pregunta para quién es (por defecto "Para mí")',await p.evaluate(()=>document.querySelector('.para-btn.on')?.dataset.para==='yo'&&document.getElementById('para-otro').hidden));
   await p.click('.para-btn[data-para="otro"]'); await p.fill('#para-nombre','Tomás'); await p.click('#para-rels button:has-text("Hijo")');
   await p.fill('#cl-nombre','Luis'); await p.fill('#cl-apellido','Soto'); await p.fill('#cl-wsp','912345678'); await p.fill('#cl-email','luis@x.cl');
   if(SHOT) await p.screenshot({path:SHOT+'/familia-publica.png'});
   await p.evaluate(()=>irPaso(5)); await p.waitForTimeout(200);
   ok('Resumen dice para quién',await p.evaluate(()=>/Tomás \(hijo\)/.test(document.getElementById('resumen-reserva')?.textContent||document.body.textContent)));
   await p.evaluate(()=>confirmarReserva()); await p.waitForTimeout(700);
   const c=rpcs.find(x=>x.n==='crear_reserva_publica_abono');
   ok('Pública: manda para quién y parentesco',c&&c.b.p_para_nombre==='Tomás'&&c.b.p_para_parentesco==='Hijo'&&/Luis/.test(c.b.p_nombre_cliente),c&&c.b);
   ok('Pública sin errores',errs.length===0,errs); await b.close(); }
 // ── Club ──
 { const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900},deviceScaleFactor:SHOT?2:1}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const rpcs=[];
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
   await p.route('**/api/**', r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
   await p.route(/supabase\.co\/rest\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
     if(/\/rpc\//.test(u)) rpcs.push({n:t,b:JSON.parse(r.request().postData()||'{}')});
     if(t==='get_club_vip_publico') return j([{cliente_id:CID,barberia_id:BID,nombre:'Luis',total_visitas:2,nivel:'Miembro'}]);
     if(t==='club_familia') return j([{id:'f1',nombre:'Tomás',parentesco:'Hijo',visitas:4},{id:'f2',nombre:'Benja',parentesco:'Hijo',visitas:1}]);
     if(t==='niveles_vip') return j([{id:'n1',orden:1,nombre:'Bronce',visitas_minimas:3,beneficio:null},{id:'n2',orden:2,nombre:'Plata',visitas_minimas:5,beneficio:'Cejas'}]);
     if(t==='crear_reserva_club_abono') return j({id:'r8',requiere_abono:false});
     if(t==='barberias') return j([{id:BID,nombre:'Essentials Studio',rubro:'Barbería / Peluquería / Centro de estética',modo_tema:'claro'}]);
     j([]); });
   await p.goto('http://localhost:8765/club.html?id='+BID+'&cliente='+CID); await p.waitForTimeout(1300);
   ok('Club: muestra "Tu familia" con sus visitas',await p.evaluate(()=>/Tu familia/.test(document.getElementById('contenido').textContent)&&/Tomás/.test(document.getElementById('contenido').textContent)));
   await p.evaluate(()=>{ RSEL.servicio={nombre:'Corte',precio:12000}; RSEL.profesional={nombre:'MARIO',id:'p1'}; RSEL.fecha='2027-03-03'; RSEL.hora='10:00'; cambiarTabTop&&cambiarTabTop('reservar'); rIrPaso(4); });
   await p.waitForTimeout(300);
   const lista=await p.evaluate(()=>[...document.querySelectorAll('#r-para-lista .para-p b')].map(x=>x.textContent));
   ok('Club: elegir para quién (titular e hijos)',lista.join()==='Luis,Tomás,Benja',lista);
   await p.click('#r-para-lista .para-p:has-text("Tomás")');
   if(SHOT) await p.screenshot({path:SHOT+'/familia-club.png'});
   await p.evaluate(()=>rConfirmarReserva()); await p.waitForTimeout(600);
   let c=rpcs.find(x=>x.n==='crear_reserva_club_abono');
   ok('Club: reserva para Tomás',c&&c.b.p_para_nombre==='Tomás'&&c.b.p_para_parentesco==='Hijo',c&&c.b);
   ok('Club sin errores',errs.length===0,errs); await b.close(); }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
