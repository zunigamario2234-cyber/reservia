// Mi Agenda: banner para activar avisos push y su lógica de estados.
const { chromium } = require('playwright'); const fs=require('fs');
const SHOT=process.env.SHOT_DIR||null;
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:SHOT?2:1}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const rpcs=[];
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
 await p.route(/supabase\.co\//, r=>{ const u=r.request().url(); const m=u.match(/rpc\/(\w+)/); if(m) rpcs.push({n:m[1],body:JSON.parse(r.request().postData()||'{}')}); r.fulfill({status:200,contentType:'application/json',body:m&&m[1]==='push_clave_publica'?'"BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U"':'[]'}); });
 await p.goto('http://localhost:8765/mi-agenda.html'); await p.waitForTimeout(600);
 const r1=await p.evaluate(async()=>{ Object.defineProperty(Notification,'permission',{get:()=>'default',configurable:true}); document.getElementById('login-view').style.display='none'; document.getElementById('app-view').style.display=''; await pushMiPintar();
   return {vis:!document.getElementById('push-mi').hidden,perm:Notification.permission,txt:document.getElementById('push-mi').textContent}; });
 ok('Banner visible con permiso sin decidir',r1.vis&&/Recibe tus reservas/.test(r1.txt),r1);
 if(SHOT) await p.screenshot({path:SHOT+'/push-miagenda.png'});
 // Con permiso concedido y suscripción simulada: se oculta y guarda el equipo
 const r2=await p.evaluate(async()=>{
   Object.defineProperty(Notification,'permission',{get:()=>'granted',configurable:true});
   const fake={toJSON:()=>({endpoint:'https://push.example/abc',keys:{p256dh:'p',auth:'a'}})};
   pushMiReg=async()=>({pushManager:{getSubscription:async()=>fake}});
   await pushMiPintar(); await new Promise(r=>setTimeout(r,200));
   return {vis:!document.getElementById('push-mi').hidden};
 });
 ok('Con avisos activos se oculta y renueva el registro',!r2.vis&&rpcs.some(x=>x.n==='registrar_push_profesional'&&x.body.p_endpoint==='https://push.example/abc'),{r2,rpcs});
 const r3=await p.evaluate(async()=>{ Object.defineProperty(Notification,'permission',{get:()=>'denied',configurable:true}); await pushMiPintar(); return document.getElementById('push-mi').textContent; });
 ok('Bloqueados: explica cómo permitir',/bloqueados/.test(r3),r3);
 const sw=fs.readFileSync('mi-agenda-sw.js','utf8');
 ok('SW de Mi Agenda muestra la notificación y abre la agenda',/addEventListener\('push'/.test(sw)&&/showNotification/.test(sw)&&/notificationclick/.test(sw));
 ok('sin errores',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
