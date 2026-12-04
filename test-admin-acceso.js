// admin.html: ¿Olvidaste tu contraseña? y enlace ?acceso= para elegir una nueva.
const { chromium } = require('playwright'); const fs=require('fs');
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
async function abrir(q, verifyOk=true){
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const log=[];
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
  await p.route('**/api/acceso-profesional', r=>{ log.push({api:JSON.parse(r.request().postData())}); r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}); });
  await p.route(/supabase\.co\//, r=>{ const u=r.request().url(), m=r.request().method(); const j=(o,st=200)=>r.fulfill({status:st,contentType:'application/json',body:JSON.stringify(o)});
    const user={id:'66666666-6666-4666-8666-666666666666',email:'admin@x.cl',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
    if(/\/auth\/v1\/verify/.test(u)){ log.push({verify:JSON.parse(r.request().postData())}); return verifyOk?j({access_token:'a.b.c',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r',user}):j({code:403,msg:'Token has expired or is invalid'},403); }
    if(/\/auth\/v1\/user/.test(u)&&m==='PUT'){ log.push({pass:JSON.parse(r.request().postData()).password}); return j(user); }
    if(/\/auth\/v1\/user/.test(u)) return j(user);
    if(/rpc\/es_admin/.test(u)) return j(true);
    return j([]); });
  await p.goto('http://localhost:8765/admin.html'+(q||'')); await p.waitForTimeout(900);
  return {p,b,errs,log};
}
(async()=>{
 let {p,b,errs,log}=await abrir('');
 await p.click('#l-olvide'); await p.waitForTimeout(200);
 ok('Sin correo pide escribirlo',/Escribe tu correo/.test(await p.textContent('#l-err')));
 await p.fill('#l-email','admin@x.cl'); await p.click('#l-olvide'); await p.waitForTimeout(400);
 ok('Con correo pide el enlace y avisa',log.some(x=>x.api&&x.api.admin===true&&x.api.email==='admin@x.cl')&&/te llegó un enlace/.test(await p.textContent('#l-msg')),log);
 ok('sin errores (login)',errs.length===0,errs); await b.close();
 ({p,b,errs,log}=await abrir('?acceso=hash123'));
 ok('El enlace verifica el código y pide contraseña nueva',log.some(x=>x.verify&&x.verify.token_hash==='hash123'&&x.verify.type==='recovery')&&await p.isVisible('#f-nueva')&&!(await p.isVisible('#f-login')),log);
 ok('Saca el código de la dirección',!(await p.evaluate(()=>location.search)));
 await p.fill('#n-pass','abc'); await p.fill('#n-pass2','abc'); await p.click('#n-ok'); await p.waitForTimeout(200);
 ok('Exige 8 caracteres',/8 caracteres/.test(await p.textContent('#n-err'))||!log.some(x=>x.pass));
 await p.fill('#n-pass','clave-nueva-1'); await p.fill('#n-pass2','clave-nueva-2'); await p.click('#n-ok'); await p.waitForTimeout(200);
 ok('Exige que coincidan',/no coinciden/.test(await p.textContent('#n-err')));
 await p.fill('#n-pass2','clave-nueva-1'); await p.click('#n-ok'); await p.waitForTimeout(900);
 ok('Guarda la contraseña y entra a la administración',log.some(x=>x.pass==='clave-nueva-1')&&await p.isVisible('#v-panel'),log);
 ok('sin errores (acceso)',errs.length===0,errs); await b.close();
 ({p,b,errs,log}=await abrir('?acceso=viejo',false));
 ok('Enlace vencido: lo explica',/ya se usó o venció/.test(await p.textContent('#l-err'))&&await p.isVisible('#f-login'));
 await b.close();
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
