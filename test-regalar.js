// regalar.html: elegir servicio y diseño, crear compra, datos para transferir, subir comprobante.
const { chromium } = require('playwright'); const fs=require('fs');
const SHOT=process.env.SHOT_DIR||null;
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const BID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe', GID='11111111-1111-4111-8111-111111111111', TOK='22222222-2222-4222-8222-222222222222';
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:SHOT?2:1}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const llamadas=[]; let estado='Pendiente pago';
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|fonts\.)/, r=>{const m='/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js';return /supabase-js/.test(r.request().url())&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});});
 await p.route(/supabase\.co\//, async r=>{ const u=r.request().url(); const body=r.request().postData(); const j=o=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)});
   if(/\/rest\/v1\/barberias/.test(u)) return j({id:BID,nombre:'Essentials Studio',logo_url:null,slug:'essentials',modo_tema:'oscuro',color_marca:'#222222'});
   if(/rpc\/gift_info_publico/.test(u)) return j({activo:true,vence_meses:6,servicios:[{nombre:'Corte Essentials',precio:15000},{nombre:'Essential Kids',precio:13000,descripcion:'Hasta 12 años'}]});
   if(/rpc\/crear_gift_online/.test(u)){ llamadas.push(['crear',JSON.parse(body)]); return j({id:GID,token:TOK}); }
   if(/rpc\/get_gift_publico/.test(u)) return j({estado,servicio:'Corte Essentials',valor:15000,de:'Camila',para:'Diego',banco:'Banco Estado',tipo_cuenta:'Cuenta RUT',numero_cuenta:'12345678',titular:'Essentials Studio SpA',rut:'78.267.664-4',negocio:'Essentials Studio',barberia_id:BID});
   if(/storage\/v1\/object\/comprobantes-gift/.test(u)){ llamadas.push(['subir',u]); return j({Key:'x'}); }
   if(/rpc\/gift_marcar_transferido/.test(u)){ llamadas.push(['marcar',JSON.parse(body)]); estado='Por confirmar'; return j({ok:true}); }
   j([]); });
 await p.route(/\/api\/gift-card$/, r=>{ llamadas.push(['aviso',JSON.parse(r.request().postData())]); r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'}); });
 await p.goto('http://localhost:8765/regalar.html?b=essentials'); await p.waitForTimeout(800);
 const t1=await p.evaluate(()=>({vis:getComputedStyle(document.getElementById('armar')).display,servs:document.querySelectorAll('.serv').length,dis:document.querySelector('.dis.on')?.dataset.d}));
 ok('Muestra servicios y diseño de temporada',t1.vis!=='none'&&t1.servs===2&&['navidad','anio_nuevo','clasica'].includes(t1.dis),t1);
 await p.click('#btn-crear'); 
 ok('Pide elegir servicio',/Elige el servicio/.test(await p.textContent('#err1')));
 await p.click('.serv[data-i="1"]');
 ok('Total cambia al elegir',(await p.textContent('#total'))==='$13.000');
 await p.click('.dis[data-d="navidad"]');
 await p.fill('#f-de','Camila'); await p.fill('#f-para','Diego'); await p.fill('#f-msg','Feliz Navidad'); await p.fill('#f-correo','cami@x.cl'); await p.fill('#f-wsp','+56 9 1234 5678');
 if(SHOT) await p.screenshot({path:SHOT+'/regalar-1.png',fullPage:true});
 await p.click('#btn-crear'); await p.waitForTimeout(700);
 const cr=llamadas.find(x=>x[0]==='crear');
 ok('Crea la compra con lo elegido',cr&&cr[1].p_servicio==='Essential Kids'&&cr[1].p_diseno==='navidad'&&cr[1].p_comprador_correo==='cami@x.cl',cr);
 const t2=await p.evaluate(()=>({vis:getComputedStyle(document.getElementById('pagar')).display,datos:document.getElementById('pg-datos').textContent,url:location.search}));
 ok('Paso pagar con datos bancarios y link guardado',t2.vis!=='none'&&/12345678/.test(t2.datos)&&/Essentials Studio SpA/.test(t2.datos)&&t2.url.includes('g='+'11111111'),t2);
 if(SHOT) await p.screenshot({path:SHOT+'/regalar-2.png',fullPage:true});
 await p.click('#btn-enviar'); ok('Exige comprobante',/Adjunta el comprobante/.test(await p.textContent('#err2')));
 await p.setInputFiles('#archivo',{name:'comprobante.png',mimeType:'image/png',buffer:Buffer.from('89504e47','hex')});
 await p.click('#btn-enviar'); await p.waitForTimeout(800);
 const mk=llamadas.find(x=>x[0]==='marcar');
 ok('Sube comprobante, marca transferido y avisa al dueño',llamadas.some(x=>x[0]==='subir')&&mk&&mk[1].p_path.startsWith(BID+'/'+GID+'/'+TOK)&&llamadas.some(x=>x[0]==='aviso'&&x[1].accion==='aviso'),llamadas.map(x=>x[0]));
 ok('Pantalla de espera',await p.isVisible('#espera')&&/Recibimos tu comprobante/.test(await p.textContent('#espera')));
 if(SHOT) await p.screenshot({path:SHOT+'/regalar-3.png'});
 const w=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,vw:innerWidth}));
 ok('Sin desborde',w.sw<=w.vw+1,w);
 ok('sin errores',errs.length===0,errs);
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length); await b.close();
})();
