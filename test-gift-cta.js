// Botón "Regala una gift card" con color de marca, texto por fecha o del negocio.
const { chromium } = require('playwright'); const fs=require('fs');
const BID='b0000000-0000-4000-8000-000000000001', CID='c0000000-0000-0000-0000-000000000001';
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const SHOT='/tmp/claude-0/-home-claude/4d67f6db-2749-5f27-9259-d200e700f3a0/scratchpad';
const cdn=r=>{const u=r.request().url(); const m=/supabase-js/.test(u)?'/tmp/cdn/node_modules/@supabase/supabase-js/dist/umd/supabase.js':null; return m&&fs.existsSync(m)?r.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(m)}):r.fulfill({status:200,body:''});};
async function abrir(url,gift){
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:390,height:700},deviceScaleFactor:2}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|fonts\.)/, cdn);
  await p.route(/supabase\.co\/(rest|auth)\//, r=>{ const u=r.request().url(); const t=(u.match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/)||[])[1]; const j=o=>r.fulfill({status:200,contentType:'application/json',headers:{'content-range':'0-0/1'},body:JSON.stringify(o)});
    if(t==='gift_info_publico') return j(gift);
    if(t==='get_club_vip_publico') return j([{cliente_id:CID,barberia_id:BID,nombre:'Luis',total_visitas:2,nivel:'Miembro'}]);
    if(t==='barberias') return /club/.test(url)?j([{id:BID,nombre:'Essentials Studio',rubro:'Barbería',modo_tema:'claro',color_marca:'#1F4A3A'}]):j({id:BID,nombre:'Essentials Studio',slug:'essentials-studio',modo_tema:'claro',color_marca:'#1F4A3A',intervalo_min:30});
    j([]); });
  await p.goto(url); await p.waitForTimeout(1200);
  return {b,p,errs};
}
const G={activo:true,vence_dias:15,servicios:[{nombre:'Corte',precio:15000}]};
(async()=>{
 { const {b,p,errs}=await abrir('http://localhost:8765/reservar.html?id='+BID+'&temporada=off',G);
   const info=await p.evaluate(()=>{ const a=document.getElementById('gift-cta'); if(!a) return null; const cs=getComputedStyle(a);
     return {txt:a.innerText,bg:cs.backgroundColor,color:cs.color,acento:getComputedStyle(document.documentElement).getPropertyValue('--acento').trim(),anim:cs.animationName,href:a.getAttribute('href')}; });
   ok('aparece el botón con texto de la fecha',info&&/gift card/i.test(info.txt),info);
   ok('fondo con el color de marca y letra en contraste',info&&info.bg!=='rgba(0, 0, 0, 0)'&&info.bg!==info.color,info);
   ok('late (animación)',info&&/giftLatido/.test(info.anim),info);
   ok('lleva a regalar',info&&/regalar\.html\?id=/.test(info.href),info);
   const autos=await p.evaluate(()=>[[2026,12,4],[2026,12,28],[2027,2,10],[2027,5,5],[2027,6,15],[2027,6,25],[2027,3,10]].map(([y,m,d])=>GiftCta.textoAuto(new Date(y,m-1,d))[0]));
   ok('texto automático por fecha',/Navidad/.test(autos[0])&&/año/.test(autos[1])&&/San Valentín/.test(autos[2])&&/Madre/.test(autos[3])&&/Padre/.test(autos[4])&&autos[5]==='Regala una gift card'&&autos[6]==='Regala una gift card',autos);
   await p.waitForTimeout(1500);
   await p.locator('header, .header, #header-meta').first().evaluate(()=>window.scrollTo(0,0));
   await p.screenshot({path:SHOT+'/gift-cta.png',clip:{x:0,y:0,width:390,height:330}});
   ok('sin errores',errs.length===0,errs); await b.close(); }
 { const {b,p,errs}=await abrir('http://localhost:8765/reservar.html?id='+BID,{...G,cta_texto:'Regala un Essential Black'});
   ok('usa el texto del negocio',/Regala un Essential Black/.test(await p.innerText('#gift-cta')));
   ok('sin errores (texto propio)',errs.length===0,errs); await b.close(); }
 { const {b,p,errs}=await abrir('http://localhost:8765/reservar.html?id='+BID,{activo:false});
   ok('sin venta online no aparece',!(await p.$('#gift-cta')));
   await b.close(); }
 { const {b,p,errs}=await abrir('http://localhost:8765/club.html?id='+BID+'&cliente='+CID,G);
   ok('Club: aparece el botón',/gift card/i.test(await p.innerText('#gift-cta').catch(()=>'')));
   ok('Club sin errores',errs.length===0,errs); await b.close(); }
 console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
