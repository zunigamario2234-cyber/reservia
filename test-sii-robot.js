// Robot de honorarios contra una copia local de las 3 pantallas del SII (mismos
// nombres de campos y funciones que el sitio real, registrados el 30-11-2026).
const { chromium } = require('playwright');
const robot = require('./api/_lib/boletas/sii');
const res=[]; const ok=(n,c,x)=>res.push((c?'OK    ':'FALLO ')+n+(c?'':'  -> '+JSON.stringify(x)));
const P1=`<html><body><form name="formulario" method="post" action="TMBECN_PresentaDatosBoleta.cgi">
<input type="hidden" name="sin_destinatario" value="SI"><input type="radio" name="OptTipoRetencion" value="RETRECEPTOR" onclick="ComboTipoLlenado(1)">
<input type="radio" name="OptTipoRetencion" value="RETCONTRIBUYENTE" onclick="ComboTipoLlenado(0)">
<select name="TipoEmision"><option value="NO">con</option><option value="SI">sin</option></select></form>
<script>var xml_values={sin_destinatario:'SI'};function ComboTipoLlenado(v){document.formulario.sin_destinatario.value='NO';}
function presionaBoton(b){document.formulario.action='TMBECN_PresentaDatosBoleta.cgi';document.formulario.submit();}</script></body></html>`;
const P2=(sin,falla)=>`<html><body><form name="formulario" method="post" action="x"><input type="hidden" name="sin_destinatario" value="${sin}">
<select name="cbo_dia_boleta">${Array.from({length:31},(_,i)=>`<option value="${String(i+1).padStart(2,'0')}">${i+1}</option>`).join('')}</select>
<select name="cbo_mes_boleta">${Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select>
<select name="cbo_anio_boleta"><option>2026</option><option>2027</option></select>
<input name="desc_prestacion_1"><input name="valor_prestacion_1"></form>
<script>var xml_values={sin_destinatario:'${sin}',num_ult_boleta:'798'};function GuardaNuevasFilasEnHidden(){}
function presionaBoton(b){ if(${falla?'true':'false'}){alert('Monto invalido');return;} document.formulario.action='TMBECN_ConfirmaTimbrajeContrib.cgi'; document.formulario.method='post'; document.formulario.submit(); }</script></body></html>`;
const P3=monto=>`<html><body>ESTE ES UN BORRADOR, NO TIENE NINGUNA VALIDEZ Total Honorarios $: ${monto}
<form name="formulario" method="post" action="TMBECN_BoletaHonorariosElectronica.cgi"><input type="button" name="cmdconfirmar" value="Emitir" onclick="document.formulario.submit()"></form></body></html>`;
const P4=(archivo)=>`<html><body><script>var xml_values={nombre_archivo:'${archivo}',cod_barras:'X'};</script>BOLETA</body></html>`;
async function correr(op){
  const b=await chromium.launch(); const page=await b.newPage(); const log={posts:[]};
  await page.route(/loa\.sii\.cl/, async r=>{ const u=r.request().url(); const html=t=>r.fulfill({status:200,contentType:'text/html',body:t});
    if(r.request().method()==='POST') log.posts.push({u:u.split('/').pop(), body:r.request().postData()});
    if(/ValidaTimbrajeContrib/.test(u)) return html(P1);
    if(/PresentaDatosBoleta/.test(u)) return html(P2(op.sin||'SI',op.fallaDatos));
    if(/ConfirmaTimbrajeContrib/.test(u)) return html(P3(op.montoBorrador||'9.300'));
    if(/BoletaHonorariosElectronica/.test(u)) return op.muereAlEmitir? r.abort() : html(P4(op.archivo||'bhe_20425824-799'));
    html('');
  });
  let out, err;
  try{ out=await robot._flujoHonorarios(page,{monto_total:9300,detalle:'Corte & Barba'}); }catch(e){ err=e; }
  await b.close(); return {out,err,log};
}
(async()=>{
  let r=await correr({});
  ok('emite y lee el folio 799',r.out&&r.out.folio==='799'&&/bhe_20425824-799\.html$/.test(r.out.pdf_url),r);
  const datos=r.log.posts.find(p=>p.u.startsWith('TMBECN_ConfirmaTimbrajeContrib'));
  ok('manda monto y detalle limpio',datos&&/valor_prestacion_1=9300/.test(datos.body)&&/desc_prestacion_1=Corte\+Barba/.test(datos.body),datos);
  const p1=r.log.posts.find(p=>p.u.startsWith('TMBECN_PresentaDatosBoleta'));
  ok('pide "sin datos del receptor" y retención del emisor',p1&&/sin_destinatario=SI/.test(p1.body)&&/OptTipoRetencion=RETCONTRIBUYENTE/.test(p1.body)&&/TipoEmision=SI/.test(p1.body),p1);
  r=await correr({sin:'NO'});
  ok('si el SII no abre "sin datos", no emite (se puede reintentar)',r.err&&r.err.yaEnviada===false&&!r.log.posts.some(p=>/BoletaHonorariosElectronica/.test(p.u)),r.err&&r.err.message);
  r=await correr({fallaDatos:true});
  ok('si el SII rechaza los datos, no emite',r.err&&r.err.yaEnviada===false&&/Monto invalido/.test(r.err.message),r.err&&r.err.message);
  r=await correr({montoBorrador:'1.000'});
  ok('si el borrador no calza con el monto, no emite',r.err&&r.err.yaEnviada===false&&!r.log.posts.some(p=>/BoletaHonorariosElectronica/.test(p.u)),r.err&&r.err.message);
  r=await correr({muereAlEmitir:true});
  ok('si se corta al emitir: "puede haber salido" (no se reintenta)',r.err&&r.err.yaEnviada===true,r.err&&r.err.message);
  r=await correr({archivo:'bhe_20425824-798'});
  ok('si el folio no es nuevo, no se da por emitida',r.err&&r.err.yaEnviada===true,r.err&&r.err.message);
  console.log(res.join('\n')); console.log(res.filter(x=>x.startsWith('FALLO')).length+' fallos de '+res.length);
})();
