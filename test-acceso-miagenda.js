// mi-agenda.html?acceso=<token>: abre sesión con el token y pide contraseña nueva.
const { chromium } = require('playwright'); const fs=require('fs');
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
(async()=>{
 const b=await chromium.launch();
 async function abrir(valido){
  const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const ver=[];
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs|unpkg|fonts\.)/, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
  await p.route(/supabase\.co\//, r=>{ const u=r.request().url();
    if(/auth\/v1\/verify/.test(u)){ ver.push(JSON.parse(r.request().postData()||'{}')); return valido?r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({access_token:'h.e.s',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r',user:{id:'u1',email:'f@x.cl',aud:'authenticated'}})}):r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'})}); }
    r.fulfill({status:200,contentType:'application/json',body:'{}'}); });
  await p.goto('http://localhost:8765/mi-agenda.html?acceso=abc123'); await p.waitForTimeout(900);
  const st=await p.evaluate(()=>({rec:getComputedStyle(document.getElementById('recuperar-view')).display,url:location.search,login:document.getElementById('login-view').textContent}));
  await p.close(); return {st,ver,errs};
 }
 let a=await abrir(true);
 ok('Token válido: pantalla de contraseña nueva y URL limpia',a.st.rec!=='none'&&a.st.url===''&&a.ver[0]?.token_hash==='abc123'&&a.ver[0]?.type==='recovery',a);
 a=await abrir(false);
 ok('Token vencido: mensaje para pedir otro',a.st.rec==='none'&&/reenv/.test(a.st.login),a.st);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
