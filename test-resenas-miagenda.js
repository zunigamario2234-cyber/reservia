// Mi Agenda: compartir mis reseñas como imagen.
const { chromium } = require('playwright'); const fs=require('fs');
const SHOT=process.env.SHOT_DIR||null;
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const RES=[
 {id:'e1',puntaje:5,comentario:'Excelente corte, muy detallista y buena conversa. Volveré sin duda, el mejor fade que me han hecho en años.',fecha:'2026-12-02',servicio:'Corte Essentials',cliente:'Bastián G.'},
 {id:'e2',puntaje:5,comentario:'Muy buena atención',fecha:'2026-12-01',servicio:'Corte',cliente:'Tomás'},
 {id:'e3',puntaje:3,comentario:'Bien, pero me hicieron esperar',fecha:'2026-11-30',servicio:'Corte',cliente:'Luis R.'},
 {id:'e4',puntaje:5,comentario:null,fecha:'2026-11-29',servicio:'Corte',cliente:'Pedro'}];
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:SHOT?2:1}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const rpcs=[]; let vacio=false;
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
 await p.route(/supabase\.co\//, r=>{ const u=r.request().url(); const m=u.match(/rpc\/(\w+)/); if(m) rpcs.push(m[1]); r.fulfill({status:200,contentType:'application/json',body:m&&m[1]==='mis_resenas'?JSON.stringify(vacio?[]:RES):'[]'}); });
 await p.goto('http://localhost:8765/mi-agenda.html'); await p.waitForTimeout(600);
 await p.evaluate(()=>{ document.getElementById('login-view').style.display='none'; document.getElementById('app-view').style.display=''; NEGOCIO={nombre:'Essentials Studio'}; BARBERO={id:'b1',nombre:'MARIO'}; });
 const btn=await p.evaluate(()=>[...document.querySelectorAll('button')].some(x=>/Compartir mis reseñas/.test(x.textContent)));
 ok('Botón "Compartir mis reseñas" en la agenda',btn);
 await p.evaluate(()=>abrirResenas()); await p.waitForTimeout(800);
 const r1=await p.evaluate(()=>({res:document.getElementById('rs-resumen').textContent,n:document.querySelectorAll('#rs-lista input[type=checkbox]').length,sel:document.querySelectorAll('#rs-lista input:checked').length,elegidas:rsElegidas().map(r=>r.id)}));
 ok('Promedio y lista',/4,5 ★/.test(r1.res)&&/4 reseñas/.test(r1.res)&&r1.n===4,r1);
 ok('Preselecciona las de 4-5★ con comentario',r1.sel===2&&r1.elegidas.join()==='e1,e2',r1);
 ok('Llama a mis_resenas',rpcs.includes('mis_resenas'),rpcs);
 const pix=async()=>p.evaluate(()=>{ const c=document.getElementById('rs-canvas'), d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=0;i<d.length;i+=4000) if(d[i]+d[i+1]+d[i+2]>60) n++; return n; });
 ok('Dibuja la imagen (Con tu foto)',(await pix())>50);
 if(SHOT) await p.screenshot({path:SHOT+'/resenas-modal.png'});
 for(const est of ['cita','simple']){ await p.selectOption('#rs-estilo',est); await p.waitForTimeout(500); ok('Dibuja estilo '+est,(await pix())>50); }
 const max1=await p.evaluate(()=>{ document.getElementById('rs-estilo').value='cita'; return rsElegidas().length; });
 ok('Destacada usa una sola',max1===1,max1);
 await p.evaluate(()=>{ document.querySelector('#rs-lista input[onchange*="e3"]').click(); }); await p.waitForTimeout(300);
 ok('Marcar agrega a la selección',await p.evaluate(()=>RS_SEL.includes('e3')));
 if(SHOT){ for(const est of ['foto','cita','simple']){ await p.evaluate(e=>{document.getElementById('rs-estilo').value=e;},est); await p.evaluate(()=>rsDibujar()); await p.waitForTimeout(400);
   const data=await p.evaluate(()=>document.getElementById('rs-canvas').toDataURL('image/jpeg',0.85)); fs.writeFileSync(SHOT+'/resenas-'+est+'.jpg',Buffer.from(data.split(',')[1],'base64')); } }
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('En celular no desborda',w.sw<=w.vw+1,w);
 vacio=true; await p.evaluate(()=>abrirResenas()); await p.waitForTimeout(500);
 const r3=await p.evaluate(()=>({t:document.getElementById('rs-resumen').textContent,h:document.getElementById('rs-cuerpo').hidden}));
 ok('Sin reseñas: lo explica',/Todavía no tienes reseñas/.test(r3.t)&&r3.h,r3);
 ok('sin errores',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
