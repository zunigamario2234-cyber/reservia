// Abono por inasistencia: aviso en la página pública, motivo en abono.html y ajuste en el panel.
const { chromium } = require('playwright'); const fs=require('fs');
const BID='b0000000-0000-4000-8000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT='/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad';
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
(async()=>{
 // ── Página pública: el resumen avisa y la reserva va a abonar ──
 { const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const rpcs=[];
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
   await p.route('**/api/**', r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
   await p.route('**/abono.html*', r=>r.fulfill({status:200,contentType:'text/html',body:'<p>abono</p>'}));
   await p.route(/supabase\.co\/(rest|auth)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
     if(/\/rpc\//.test(u)){ const body=JSON.parse(r.request().postData()||'{}'); rpcs.push({n:t,b:body});
       if(t==='abono_para_reserva') return j(/12345678$/.test(String(body.p_whatsapp).replace(/\D/g,""))?{monto:6000,motivo:'falta',pct:50,retencion_min:30}:{monto:0,motivo:null,retencion_min:30});
       if(t==='crear_reserva_publica_abono') return j({id:'r9',requiere_abono:true,token:'tk',monto:6000,motivo:'falta'});
       return j(null); }
     if(t==='barberias') return j({id:BID,nombre:'Essentials Studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#7B8D76',intervalo_min:30});
     j([]); });
   await p.goto('http://localhost:8765/reservar.html?id='+BID); await p.waitForTimeout(900);
   await p.evaluate(()=>{ SEL.servicio={nombre:'Corte',precio:12000}; SEL.profesional={nombre:'Felipe',id:'p1'}; SEL.fecha='2027-03-03'; SEL.hora='10:00'; irPaso(4); });
   await p.fill('#cl-nombre','Luis'); await p.fill('#cl-apellido','Soto'); await p.fill('#cl-wsp','+56 9 1234 5678'); await p.fill('#cl-email','luis@x.cl');
   await p.evaluate(()=>irPaso(5)); await p.waitForTimeout(400);
   const ab=rpcs.find(x=>x.n==='abono_para_reserva');
   ok('consulta el abono con su WhatsApp y correo',ab&&ab.b.p_whatsapp==='+56 9 1234 5678'&&ab.b.p_email==='luis@x.cl'&&ab.b.p_servicio==='Corte',ab);
   const txt=await p.evaluate(()=>document.getElementById('resumen-abono').innerText);
   ok('el resumen muestra abono y el motivo',/\$6\.000/.test(txt)&&/inasistencia/.test(txt)&&/50%/.test(txt),txt);
   await p.screenshot({path:SHOT+'/falta-resumen.png'});
   await p.evaluate(()=>confirmarReserva()); await p.waitForTimeout(600);
   ok('al confirmar lo lleva a pagar el abono',/abono\.html\?r=r9/.test(p.url()),p.url());
   // Cliente sin faltas: sin aviso
   await p.goto('http://localhost:8765/reservar.html?id='+BID); await p.waitForTimeout(900);
   await p.evaluate(()=>{ SEL.servicio={nombre:'Corte',precio:12000}; SEL.profesional={nombre:'Felipe',id:'p1'}; SEL.fecha='2027-03-03'; SEL.hora='10:00'; irPaso(4); });
   await p.fill('#cl-nombre','Ana'); await p.fill('#cl-apellido','Paz'); await p.fill('#cl-wsp','987654321'); await p.fill('#cl-email','ana@x.cl');
   await p.evaluate(()=>irPaso(5)); await p.waitForTimeout(400);
   ok('cliente sin faltas no ve abono',await p.evaluate(()=>document.getElementById('resumen-abono').style.display==='none'));
   ok('pública sin errores',errs.length===0,errs); await b.close(); }

 // ── abono.html muestra el motivo ──
 for(const motivo of ['falta','general']){
   const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
   await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
   const ahora=new Date();
   await p.route(/supabase\.co\/(rest|auth|storage)\//, r=>{ const u=r.request().url(); const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
     if(/get_abono_publico/.test(u)) return j({abono_estado:'Pendiente',estado:'Pendiente de abono',monto:6000,vence_at:new Date(ahora.getTime()+25*60000).toISOString(),ahora:ahora.toISOString(),subio_comprobante:false,exige_comprobante:false,banco:'Banco Estado',numero_cuenta:'123',titular:'Essentials',negocio:'Essentials Studio',barberia_id:BID,motivo});
     if(/barberias/.test(u)) return j({id:BID,nombre:'Essentials Studio',modo_tema:'oscuro'});
     j(null); });
   await p.goto('http://localhost:8765/abono.html?r=11111111-1111-4111-8111-111111111111&t=22222222-2222-4222-8222-222222222222'); await p.waitForTimeout(700);
   const vis=await p.isVisible('#p-motivo');
   if(motivo==='falta'){ ok('abono.html explica que es por la inasistencia',vis&&/inasistencia/.test(await p.innerText('#p-motivo'))); await p.screenshot({path:SHOT+'/falta-abono.png'}); }
   else ok('abono.html sin motivo cuando es el abono general',!vis);
   ok('abono.html sin errores ('+motivo+')',errs.length===0,errs); await b.close();
 }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
