// regalo.html: abre el sobre, gira la tarjeta, código y estados.
const { chromium } = require('playwright'); const fs=require('fs');
const SHOT=process.env.SHOT_DIR||null;
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const G=(o={})=>({estado:'Activa',servicio:'Corte Essentials',valor:15000,de:'Camila',para:'Diego',mensaje:'Feliz Navidad, te lo mereces',diseno:'navidad',vence:'2027-06-01',codigo:'GC-ABCD-EFGH',negocio:'Essentials Studio',logo_url:null,slug:'essentials',barberia_id:'b1',color_marca:'#222222',direccion:'Balmaceda 1429, Talagante',...o});
(async()=>{
 const b=await chromium.launch();
 async function abrir(g,vp={width:390,height:844}){
  const p=await b.newPage({viewport:vp,deviceScaleFactor:SHOT?2:1}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|fonts\.)/, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
  await p.route(/supabase\.co\/rest\/v1\/rpc\/get_gift_publico/, r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(g)}));
  await p.goto('http://localhost:8765/regalo.html?g=11111111-1111-4111-8111-111111111111&t=22222222-2222-4222-8222-222222222222'); await p.waitForTimeout(700);
  return {p,errs};
 }
 let {p,errs}=await abrir(G());
 const t1=await p.evaluate(()=>({titulo:document.querySelector('.titulo h1')?.textContent,sobre:!!document.getElementById('escena'),cls:document.body.className}));
 ok('Sobre cerrado con "Para Diego" y diseño navidad',t1.sobre&&/Para Diego/.test(t1.titulo)&&/navidad/.test(t1.cls),t1);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-1-sobre.png'});
 await p.click('#escena'); await p.waitForTimeout(1250);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-2-abriendo.png'});
 await p.waitForTimeout(2600);
 const t2=await p.evaluate(()=>({abierto:document.getElementById('escena').classList.contains('abierta'),lista:document.getElementById('tarjeta').classList.contains('lista'),txt:document.querySelector('.info').textContent}));
 ok('Se abre y la tarjeta queda lista',t2.abierto&&t2.lista,t2);
 ok('Botón reservar y copiar código',/Reservar mi hora/.test(t2.txt)&&/GC-ABCD-EFGH/.test(t2.txt),t2.txt);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-3-frente.png'});
 await p.click('#tarjeta'); await p.waitForTimeout(1100);
 const giro=await p.evaluate(()=>getComputedStyle(document.getElementById('tarjeta')).getPropertyValue('--giro').trim());
 ok('Tocar la tarjeta la da vuelta',giro==='180deg',giro);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-4-dorso.png'});
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Sin desborde',w.sw<=w.vw+1,w);
 ok('sin errores',errs.length===0,errs); await p.close();
 ({p,errs}=await abrir(G({estado:'Por confirmar',codigo:null})));
 const t3=await p.evaluate(()=>document.body.textContent);
 ok('Sin confirmar: no muestra código ni sobre',/confirmando el pago/.test(t3)&&!/GC-/.test(t3),t3.slice(0,200)); await p.close();
 ({p,errs}=await abrir(G({diseno:'anio_nuevo'}),{width:1280,height:800}));
 await p.click('#escena'); await p.waitForTimeout(3800);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-5-anio-nuevo.png'});
 ok('Año nuevo sin errores',errs.length===0,errs); await p.close();
 ({p,errs}=await abrir(G({diseno:'clasica',color_marca:'#7B8D76',mensaje:'Para que llegues impecable a las fiestas'})));
 await p.click('#escena'); await p.waitForTimeout(3800);
 const cl=await p.evaluate(()=>({marca:document.querySelector('.c-marca')?.textContent,papel:document.querySelector('.papel')?.innerText,sello:document.querySelector('.sello')?.textContent}));
 ok('Diseño del local: nombre del negocio en la tarjeta, mensaje en papel aparte, sello con la inicial',cl.marca.toLowerCase()==='essentialsstudio'&&/impecable/.test(cl.papel)&&/Camila/.test(cl.papel)&&cl.sello==='E',cl);
 if(SHOT) await p.screenshot({path:SHOT+'/regalo-6-local.png'});
 ok('Del local sin errores',errs.length===0,errs); await p.close();
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
