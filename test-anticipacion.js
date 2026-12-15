// Anticipación mínima configurable por negocio (barberias.anticipacion_min).
const { chromium } = require('playwright'); const fs=require('fs');
const BID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SV=[{id:'s1',barberia_id:BID,nombre:'Corte',precio:15000,duracion_min:30,activo:true,orden:1}];
const BARB=[{id:'b0',barberia_id:BID,nombre:'Felipe',activo:true}];
const HOR=[0,1,2,3,4,5,6].map(i=>({id:'h'+i,barberia_id:BID,sucursal_id:null,dia_semana:i,hora_apertura:'10:00',hora_cierre:'21:00',cerrado:false}));
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
async function abrir(pagina,antic){
 const b=await chromium.launch(); const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const acc=r.request().headers()['accept']||'';
   const j=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
   const neg={id:BID,nombre:'Essentials studio',slug:'essentials-studio',modo_tema:'claro',intervalo_min:30,anticipacion_min:antic};
   if(t==='barberias') return /pgrst\.object/.test(acc)?j(neg):j([neg]);
   if(t==='servicios') return j(SV); if(t==='barberos') return j(BARB); if(t==='horario_negocio') return j(HOR);
   if(t==='barbero_servicios') return j([{barbero_id:'b0',servicio_id:'s1',activo:true}]);
   j([]); });
 await p.goto('http://localhost:8765/'+pagina+'?id='+BID); await p.waitForTimeout(1500);
 return {b,p,errs};
}
(async()=>{
 let {b,p,errs}=await abrir('reservar.html',60);
 ok('Lee la anticipación del negocio',await p.evaluate(()=>ANTICIPACION_MIN)===60);
 const lim=await p.evaluate(()=>[limiteReserva({fecha:'2026-12-15',minutos:20*60},720),limiteReserva({fecha:'2026-12-31',minutos:23*60+50},30),limiteReserva({fecha:'2026-12-15',minutos:600},0)]);
 ok('12 h a las 20:00 → mañana 08:00',lim[0].fecha==='2026-12-16'&&lim[0].minutos===480,lim[0]);
 ok('Cruza de año',lim[1].fecha==='2027-01-01'&&lim[1].minutos===20,lim[1]);
 ok('Sin mínimo = ahora',lim[2].fecha==='2026-12-15'&&lim[2].minutos===600,lim[2]);
 // Grilla de "hoy" con reloj fijo a las 15:10 y 1 hora de anticipación.
 const horas=async(fecha,ahora)=>p.evaluate(([f,a])=>{ window.ahoraEnChile=()=>a; SEL.servicio=SEL.servicio||{nombre:'Corte',duracion_min:30}; SEL.profesional=SEL.profesional||{nombre:'Felipe'}; SEL.fecha=f; const d=document.createElement('div'); renderHorarios(d); return {h:[...d.querySelectorAll('.horario-btn')].map(x=>x.textContent.trim().slice(0,5)),t:d.innerText}; },[fecha,ahora]);
 let r=await horas('2026-12-15',{fecha:'2026-12-15',minutos:15*60+10});
 ok('1 h a las 15:10 → primera hora 16:30',r.h[0]==='16:30'&&!r.h.includes('16:00'),r.h.slice(0,3));
 await p.evaluate(()=>ANTICIPACION_MIN=720);
 r=await horas('2026-12-15',{fecha:'2026-12-15',minutos:20*60});
 ok('12 h: hoy no ofrece nada',r.h.length===0&&/ya no quedan/i.test(r.t),r);
 r=await horas('2026-12-16',{fecha:'2026-12-15',minutos:22*60});
 ok('12 h a las 22:00: mañana desde las 10:00',r.h[0]==='10:00',r.h.slice(0,2));
 r=await horas('2026-12-16',{fecha:'2026-12-15',minutos:23*60+30});
 ok('12 h a las 23:30: mañana desde las 11:30',r.h[0]==='11:30',r.h.slice(0,2));
 await p.evaluate(()=>ANTICIPACION_MIN=1440);
 r=await horas('2026-12-16',{fecha:'2026-12-15',minutos:20*60});
 ok('1 día a las 20:00: mañana solo desde 20:00',r.h[0]==='20:00',r.h);
 await p.evaluate(()=>ANTICIPACION_MIN=0);
 r=await horas('2026-12-15',{fecha:'2026-12-15',minutos:15*60});
 ok('Sin mínimo: ofrece la hora que viene',r.h[0]==='15:00',r.h.slice(0,2));
 ok('Sin errores en reservar.html',errs.length===0,errs); await b.close();
 ({b,p,errs}=await abrir('reservar.html',null));
 ok('Negocio sin el dato: 30 min por defecto',await p.evaluate(()=>ANTICIPACION_MIN)===30); await b.close();
 // club.html y panel: estáticos
 const club=fs.readFileSync('club.html','utf8'), app=fs.readFileSync('app.html','utf8'), mig=fs.readFileSync('migration_anticipacion_min.sql','utf8');
 ok('club.html usa la del negocio',/R_ANTICIPACION_MIN = rAnticipacionDe\(barb\)/.test(club)&&/rLimiteReserva\(ahora, R_ANTICIPACION_MIN\)/.test(club));
 const opts=[...(/<select id="cfg-anticipacion">([\s\S]*?)<\/select>/.exec(app)||['',''])[1].matchAll(/value="(\d+)"/g)].map(m=>m[1]).join(',');
 const chk=(/anticipacion_min in \(([\d,]+)\)/.exec(mig)||[])[1];
 ok('Opciones del panel = CHECK de la base',opts===chk,{opts,chk});
 ok('El panel la guarda junto al intervalo',/anticipacion_min:anticipacion/.test(app));
 console.log(res.join('\n')); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
