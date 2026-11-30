// Robot de E-Boleta (boleta del local) contra una copia de la app real (misma
// estructura Vuetify y el folio en modal-boleta.compartirData, registrado el 30-11-2026).
const { chromium } = require('playwright');
const robot = require('./api/_lib/boletas/sii');
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const HTML=op=>`<html><body><div id="app">
<div class="v-select"><div class="v-select__selections">${op.empresa||'78.267.664-4 ESSENTIALS STUDIO SPA'}</div></div>
<div id="disp">$ 0</div>
<button>delete</button>${[7,8,9,4,5,6,1,2,3,0].map(d=>`<button class="dig">${d}</button>`).join('')}<button id="emk">EMITIR</button>
<div id="dlgc" class="v-dialog__content"></div></div>
<script>
let m='';const disp=document.getElementById('disp');const fmt=n=>'$ '+Number(n||0).toLocaleString('es-CL');
document.querySelector('button').onclick=()=>{m='';disp.textContent=fmt(m)};
document.querySelectorAll('.dig').forEach(b=>b.onclick=()=>{m+=b.textContent;disp.textContent=fmt(m)});
window.__emitidas=0;
document.getElementById('emk').onclick=()=>{
  const d=document.getElementById('dlgc'); d.innerHTML='<div class="v-dialog v-dialog--active"><div>Emitir e-Boleta</div><div>'+fmt(m)+'</div><div>Boleta afecta</div><div class="v-input" id="pago"><label>Elija método de pago</label></div><button id="em">Emitir</button></div>';
  document.getElementById('pago').onclick=()=>{ const mm=document.createElement('div'); mm.className='menuable__content__active'; mm.innerHTML=['Efectivo','Pago Electrónico','Transferencia Electrónica','Cheque','Otro'].map(x=>'<div class="v-list-item">'+x+'</div>').join(''); document.body.appendChild(mm);
    mm.querySelectorAll('.v-list-item').forEach(it=>it.onclick=()=>{ document.getElementById('pago').innerHTML='<label>Elija método de pago</label><span>'+it.textContent+'</span>'; mm.remove(); }); };
  document.getElementById('em').onclick=()=>{ window.__emitidas++; ${op.sinFolio?'':`setTimeout(()=>{ document.getElementById('app').__vue__={ $data:{}, $children:[{ $options:{name:'modal-boleta'}, $data:{ compartirData:{ dte:39, folio:5003, monto:Number(m) } }, $children:[] }] }; },600);`} };
};
document.getElementById('app').__vue__={ $data:{}, $children:[] };
</script></body></html>`;
async function correr(op, b){
  const br=await chromium.launch(); const page=await br.newPage();
  await page.setContent(HTML(op));
  let out, err;
  try{ out=await robot._flujoEboleta(page, b||{monto_total:7500, medio_pago:'PAGO_ELECTRONICO'}, op.rut||'78267664-4'); }catch(e){ err=e; }
  const emitidas=await page.evaluate(()=>window.__emitidas).catch(()=>null);
  await br.close(); return {out,err,emitidas};
}
(async()=>{
  let r=await correr({});
  ok('emite $7.500 con pago electrónico y lee el folio 5003',r.out&&r.out.folio==='5003'&&r.emitidas===1,r);
  r=await correr({}, {monto_total:12000, medio_pago:'EFECTIVO'});
  ok('efectivo $12.000',r.out&&r.out.folio==='5003',r);
  r=await correr({empresa:'76.111.111-1 OTRA SPA'});
  ok('si la empresa no es la del local, no emite',r.err&&r.err.yaEnviada===false&&r.emitidas===0,r.err&&r.err.message);
  r=await correr({sinFolio:true});
  ok('si no aparece el folio tras emitir: "puede haber salido" (no se repite)',r.err&&r.err.yaEnviada===true&&r.emitidas===1,r.err&&r.err.message);
  console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
