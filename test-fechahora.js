// Tira de próximos días con disponibilidad y horas agrupadas (reservar y Club).
const { chromium } = require('playwright'); const fs=require('fs');
const BID='b0000000-0000-4000-8000-000000000001', CID='c0000000-0000-0000-0000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT='/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad';
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
const mas=n=>{const [y,m,d]=hoy.split('-').map(Number); const x=new Date(y,m-1,d+n); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');};
// Día +2 lleno para Felipe (10:00 a 20:00 de a 60 min con servicio de 60)
const llenos=[]; for(let h=10;h<20;h++) llenos.push({fecha:mas(2),hora:String(h).padStart(2,'0')+':00',barbero_nombre:'FELIPE',duracion_min:60});
const pocas=[]; for(let h=10;h<18;h++) pocas.push({fecha:mas(3),hora:String(h).padStart(2,'0')+':00',barbero_nombre:'FELIPE',duracion_min:60});
const DISP=[...llenos,...pocas];
const SERV=[{id:'s1',barberia_id:BID,nombre:'Corte',precio:15000,duracion_min:60,activo:true,orden:1}];
const BARB=[{id:'p1',barberia_id:BID,nombre:'FELIPE',slug:'felipe',activo:true}];
const HOR=[0,1,2,3,4,5,6].map(i=>({id:'h'+i,barberia_id:BID,sucursal_id:null,dia_semana:i,hora_apertura:'10:00',hora_cierre:'20:00',cerrado:i===0}));
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:900},deviceScaleFactor:2}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
 await p.route('**/api/**', r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth)\//, r=>{ const u=decodeURIComponent(r.request().url()); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
   if(t==='barberias') return j({id:BID,nombre:'Essentials Studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#1F4A3A',intervalo_min:60});
   if(t==='servicios') return j(SERV); if(t==='barberos') return j(BARB); if(t==='horario_negocio') return j(HOR);
   if(t==='barbero_servicios') return j([{barbero_id:'p1',servicio_id:'s1',activo:true}]);
   if(t==='reservas_disponibilidad'){ const m=u.match(/fecha=eq\.([0-9-]+)/); return j(m?DISP.filter(x=>x.fecha===m[1]):DISP); }
   j([]); });
 await p.goto('http://localhost:8765/reservar.html?id='+BID+'&temporada=off'); await p.waitForTimeout(1200);
 await p.evaluate(()=>{ SEL.servicio=B.servicios[0]; SEL.profesional=B.profesionals[0]; irPaso(3); }); await p.waitForTimeout(700);
 const dias=await p.evaluate(()=>[...document.querySelectorAll('#fh-tira .fh-dia')].map(d=>({f:d.dataset.f,c:d.className,t:d.innerText.replace(/\n/g,' '),dis:d.disabled})));
 ok('tira con 21 días',dias.length===21,dias.length);
 ok('primer día dice Hoy y el segundo Mañana',/Hoy/.test(dias[0].t)&&/Mañana/.test(dias[1].t),dias.slice(0,2));
 const dom=dias.find(d=>new Date(d.f+'T12:00:00').getDay()===0);
 ok('domingo cerrado y deshabilitado',dom&&/cerrado/.test(dom.c)&&dom.dis,dom);
 const d2=dias.find(d=>d.f===await_(2)); function await_(n){return null;}
 const lleno=dias[2], pocas_=dias[3];
 const esDom=f=>new Date(f+'T12:00:00').getDay()===0;
 if(!esDom(lleno.f)) ok('día lleno marcado',/lleno/.test(lleno.c),lleno);
 if(!esDom(pocas_.f)) ok('día con pocas horas marcado',/pocas/.test(pocas_.c),pocas_);
 ok('el mes completo parte oculto',await p.evaluate(()=>document.getElementById('fh-mes-wrap').hidden));
 await p.click('#fh-vermes'); ok('Ver mes completo lo muestra',await p.evaluate(()=>!document.getElementById('fh-mes-wrap').hidden)); await p.click('#fh-vermes');
 // elegir un día libre (+4 o +5, no domingo)
 const libre=dias.slice(4).find(d=>!d.dis);
 await p.click(`#fh-tira .fh-dia[data-f="${libre.f}"]`); await p.waitForTimeout(500);
 const g=await p.evaluate(()=>({grupos:[...document.querySelectorAll('#lista-horarios .fh-grupo-h b')].map(x=>x.textContent),primera:document.querySelector('#lista-horarios .fh-primera')?.innerText,sel:document.querySelector('#fh-tira .fh-dia.sel')?.dataset.f}));
 ok('horas agrupadas en mañana y tarde',g.grupos.includes('Mañana')&&g.grupos.includes('Tarde'),g);
 ok('dice la primera hora libre',/10:00/.test(g.primera||''),g);
 ok('el día elegido queda marcado en la tira',g.sel===libre.f,g);
 await p.screenshot({path:SHOT+'/fh-reservar.png'});
 await p.click('#lista-horarios .horario-btn:text-is("15:00")'); await p.waitForTimeout(150);
 ok('elegir hora habilita continuar',await p.evaluate(()=>SEL.hora==='15:00'&&!document.getElementById('btn-s3').disabled));
 ok('la hora queda marcada',await p.evaluate(()=>document.querySelector('#lista-horarios .horario-btn.selected')?.textContent==='15:00'));
 // día con pocas horas: solo las libres se ven
 if(!esDom(pocas_.f)){ await p.click(`#fh-tira .fh-dia[data-f="${pocas_.f}"]`); await p.waitForTimeout(500);
   const vis=await p.evaluate(()=>[...document.querySelectorAll('#lista-horarios .horario-btn')].filter(b=>b.offsetParent!==null).map(b=>b.textContent));
   ok('solo se ven las horas libres',vis.join(',')==='18:00,19:00',vis); }
 ok('sin errores',errs.length===0,errs);
 await b.close();
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
