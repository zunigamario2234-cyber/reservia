// Promociones en el link de agenda: tarjetas, "Ven con un amigo" y "2 cortes en el mes".
const { chromium } = require('playwright'); const fs=require('fs');
const BID='1f97f706-4fcc-4965-a49c-9d29c2b94bbe';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SV=[{id:'s1',barberia_id:BID,nombre:'Corte Essentials',precio:15000,duracion_min:60,activo:true,orden:1},{id:'s2',barberia_id:BID,nombre:'Essentials Plus',precio:26000,duracion_min:90,activo:true,orden:2}];
const BARB=['Felipe','Mario','Vicente'].map((n,i)=>({id:'b'+i,barberia_id:BID,nombre:n,activo:true}));
const HOR=[0,1,2,3,4,5,6].map(i=>({id:'h'+i,barberia_id:BID,sucursal_id:null,dia_semana:i,hora_apertura:'10:00',hora_cierre:'20:00',cerrado:false}));
const PROMOS=[{id:'pv',modo:'visitas',precio:24990,titulo:'2 cortes en el mes',metodos:['Transferencia'],visitas:2,servicio:'Corte Essentials',descripcion:'Agendas tus dos cortes del mes y pagas el valor especial en el primero.',precio_lista:15000},
 {id:'pg',modo:'grupo',precio:24990,titulo:'Ven con un amigo',metodos:['Efectivo','Transferencia'],visitas:2,servicio:'Corte Essentials',descripcion:'Reservan juntos y se atienden al mismo tiempo.',precio_lista:15000}];
let LLAMADA=null;
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
async function abrir(ocupadas){
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
 await p.route(/\/api\//, r=>r.fulfill({status:200,body:'{}'}));
 await p.route(/supabase\.co\/(rest|auth|storage)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const acc=r.request().headers()['accept']||'';
   const j=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
   const neg={id:BID,nombre:'Essentials studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#7B8D76',intervalo_min:60,whatsapp:'+56993550397'};
   if(t==='barberias') return /pgrst\.object/.test(acc)?j(neg):j([neg]);
   if(t==='servicios') return j(SV); if(t==='barberos') return j(BARB); if(t==='horario_negocio') return j(HOR);
   if(t==='barbero_servicios') return j(BARB.flatMap(b=>SV.map(s=>({barbero_id:b.id,servicio_id:s.id,activo:true}))));
   if(t==='reservas_disponibilidad') return j(ocupadas||[]);
   if(t==='promos_publicas') return j(PROMOS);
   if(t==='reservar_promo_publica'){ LLAMADA=JSON.parse(r.request().postData()); return j({venta_id:'v1',reservas:['r1','r2'],precio:24990}); }
   if(t==='buscar_o_crear_cliente_club') return j('c1');
   j([]); });
 await p.goto('http://localhost:8765/reservar.html?id='+BID); await p.waitForTimeout(1500);
 return {b,p,errs};
}
const manana=new Date(Date.now()+86400000*2).toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
(async()=>{
 // Felipe y Mario ocupados a las 11:00; Vicente libre todo el día.
 const {b,p,errs}=await abrir([{fecha:manana,hora:'11:00:00',barbero_nombre:'Mario',duracion_min:60},{fecha:manana,hora:'11:00:00',barbero_nombre:'Vicente',duracion_min:60}]);
 const t=await p.evaluate(()=>({n:document.querySelectorAll('.promo').length,txt:document.getElementById('promos')?.innerText||''}));
 ok('Muestra las 2 promociones arriba de los servicios',t.n===2&&/Ven con un amigo/.test(t.txt)&&/2 cortes en el mes/.test(t.txt)&&/Ahorran \$5\.010/.test(t.txt),t);
 await p.screenshot({path:'/tmp/promos-1.png'});
 // ── Con un amigo
 await p.click('.promo:has-text("Ven con un amigo") button'); await p.waitForTimeout(300);
 ok('Al tomarla pasa a elegir profesional con el aviso de la promo',await p.evaluate(()=>document.getElementById('sc-2').classList.contains('active')&&/Ven con un amigo/.test(document.getElementById('promo-banner')?.innerText||'')));
 await p.click('#lista-profesionals >> text=Felipe'); await p.waitForTimeout(200);
 await p.evaluate(()=>{ const b=document.getElementById('btn-s2'); if(!b.disabled) b.click(); }); await p.waitForTimeout(400);
 await p.evaluate(f=>selFecha(f),manana); await p.waitForTimeout(600);
 const h=await p.evaluate(()=>[...document.querySelectorAll('#lista-horarios .horario-btn')].map(x=>({t:x.textContent.trim(),d:x.disabled,con:x.dataset.con})));
 const h11=h.find(x=>/^11:00/.test(x.t)), h12=h.find(x=>/^12:00/.test(x.t));
 ok('A las 11 no hay otro profesional libre: no se ofrece',h11&&h11.d,h11);
 ok('A las 12 ofrece la hora con el profesional del amigo',h12&&!h12.d&&h12.con==='+ Mario',h12);
 await p.screenshot({path:'/tmp/promos-2.png'});
 await p.click('#lista-horarios .horario-btn:not([disabled]) >> text=12:00'); await p.click('#btn-s3'); await p.waitForTimeout(300);
 const a=await p.evaluate(()=>({amigo:!!document.getElementById('promo-amigo'),para:document.getElementById('para-otro').closest('.card').style.display}));
 ok('Pide el nombre del amigo y esconde «para quién»',a.amigo&&a.para==='none',a);
 await p.fill('#cl-nombre','Luis'); await p.fill('#cl-apellido','Soto'); await p.fill('#cl-wsp','912345678'); await p.fill('#cl-email','luis@x.cl'); await p.fill('#pa-nom-0','Tomás');
 await p.evaluate(()=>document.querySelectorAll('#cons-reserva input[type=checkbox]').forEach(c=>c.checked=true));
 await p.evaluate(()=>irPaso(5)); await p.waitForTimeout(300);
 const rs=await p.evaluate(()=>document.getElementById('resumen-reserva').innerText);
 ok('Resumen: total $24.990 por los 2 y Tomás con Mario',/\$24\.990 por los 2/.test(rs)&&/Tomás/.test(rs)&&/con Mario/.test(rs),rs);
 await p.evaluate(()=>confirmarReserva()); await p.waitForTimeout(600);
 const v=LLAMADA&&LLAMADA.p_visitas;
 ok('Reserva las 2 horas a la misma hora, cada uno con su profesional',LLAMADA&&LLAMADA.p_promo_id==='pg'&&v.length===2&&v[0].barbero==='Felipe'&&v[1].barbero==='Mario'&&v[1].nombre==='Tomás'&&v[0].hora===v[1].hora,LLAMADA);
 const ex=await p.evaluate(()=>document.getElementById('success-msg').innerText);
 ok('Éxito con los dos y el total',/Tomás con Mario/.test(ex)&&/\$24\.990/.test(ex),ex);
 await p.screenshot({path:'/tmp/promos-3.png'});
 ok('Sin errores (amigo)',!errs.length,errs); await b.close();
 // ── 2 cortes en el mes
 { LLAMADA=null; const {b,p,errs}=await abrir([]);
   await p.click('.promo:has-text("2 cortes en el mes") button'); await p.waitForTimeout(300);
   await p.click('#lista-profesionals >> text=Mario'); await p.waitForTimeout(200);
   await p.evaluate(()=>{ const b=document.getElementById('btn-s2'); if(!b.disabled) b.click(); }); await p.waitForTimeout(400);
   const t1=await p.evaluate(()=>document.querySelector('#sc-3 .card-title').innerText);
   ok('Pide el 1er corte',/1er corte/.test(t1),t1);
   await p.evaluate(f=>selFecha(f),manana); await p.waitForTimeout(400);
   await p.click('#lista-horarios .horario-btn:not([disabled]) >> text=15:00'); await p.click('#btn-s3'); await p.waitForTimeout(300);
   const t2=await p.evaluate(()=>({t:document.querySelector('#sc-3 .card-title').innerText,paso3:document.getElementById('sc-3').classList.contains('active')}));
   ok('Sigue en el paso 3 pidiendo el 2º corte',t2.paso3&&/2º corte/.test(t2.t)&&/1º:/.test(t2.t),t2);
   await p.evaluate(f=>selFecha(f),manana); await p.waitForTimeout(300);
   ok('El mismo día no se puede para el 2º',await p.evaluate(()=>/Elige un día entre/.test(document.getElementById('lista-horarios').innerText)));
   const f2=new Date(Date.now()+86400000*12).toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
   await p.evaluate(f=>selFecha(f),f2); await p.waitForTimeout(300);
   await p.click('#lista-horarios .horario-btn:not([disabled]) >> text=16:00'); await p.click('#btn-s3'); await p.waitForTimeout(300);
   ok('Con los 2 cortes pasa a tus datos',await p.evaluate(()=>document.getElementById('sc-4').classList.contains('active')&&!document.getElementById('promo-amigo')));
   await p.fill('#cl-nombre','Ana'); await p.fill('#cl-wsp','912345678'); await p.fill('#cl-email','ana@x.cl');
   await p.evaluate(()=>document.querySelectorAll('#cons-reserva input[type=checkbox]').forEach(c=>c.checked=true));
   await p.evaluate(()=>irPaso(5)); await p.waitForTimeout(300);
   const rs=await p.evaluate(()=>document.getElementById('resumen-reserva').innerText);
   ok('Resumen con el 2º corte y pago por transferencia',/2º corte/.test(rs)&&/16:00/.test(rs)&&/Transferencia/.test(rs),rs);
   await p.evaluate(()=>confirmarReserva()); await p.waitForTimeout(600);
   const v=LLAMADA&&LLAMADA.p_visitas;
   ok('Reserva los 2 cortes con Mario',LLAMADA&&LLAMADA.p_promo_id==='pv'&&v.length===2&&v[0].hora==='15:00'&&v[1].hora==='16:00'&&v[1].fecha===f2&&v.every(x=>x.barbero==='Mario'),LLAMADA);
   ok('Sin errores (2 cortes)',!errs.length,errs); await b.close(); }
 // ── Elegir un servicio normal quita la promo
 { const {b,p,errs}=await abrir([]);
   await p.click('.promo:has-text("Ven con un amigo") button'); await p.waitForTimeout(200);
   await p.evaluate(()=>irPaso(1)); await p.click('#sv-s2'); await p.waitForTimeout(200);
   ok('Elegir otro servicio quita la promo',await p.evaluate(()=>!Promos.activa&&!document.getElementById('promo-banner')));
   ok('Sin errores (quitar)',!errs.length,errs); await b.close(); }
 console.log(res.join('\n')); process.exit(res.some(x=>x.startsWith('FALLO'))?1:0);
})();
