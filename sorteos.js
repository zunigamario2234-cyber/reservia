// ─── SORTEOS ───────────────────────────────────────────────────────────
// El negocio sortea premios entre los clientes que se atendieron en un
// período: de toda la barbería o de un profesional, de cualquier servicio o
// de uno en particular. Premios: servicios (se agendan y se cobran en $0) o
// productos (se entregan en $0 y se descuentan del inventario).
// El azar corre en la base (sorteo_realizar); acá solo se muestra.
// Ver migration_sorteos.sql.
(function(){
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const fFecha=f=>{ if(!f) return ''; const [y,m,d]=f.split('-').map(Number); return `${d} de ${MESES[m-1]}${y!==new Date().getFullYear()?' de '+y:''}`; };
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const puedeCrear=()=>!(typeof esRecepcion==='function'&&esRecepcion());
  let LISTA=[];
  let EDIT=null; // {id?, premios:[...]}

  async function recargar(){
    if(!S.barberia?.id) return;
    const b=S.barberia.id;
    const [s,p,g]=await Promise.all([
      sb.from('sorteos').select('*').eq('barberia_id',b).order('created_at',{ascending:false}).limit(60),
      sb.from('sorteo_premios').select('*').eq('barberia_id',b).order('orden'),
      sb.from('sorteo_ganadores').select('*').eq('barberia_id',b).order('puesto')
    ]);
    LISTA=(s.data||[]).map(x=>({...x,premios:(p.data||[]).filter(r=>r.sorteo_id===x.id),ganadores:(g.data||[]).filter(r=>r.sorteo_id===x.id)}));
    if($('p-sorteos')?.classList.contains('active')) pintar();
  }

  // Participantes calculados en el navegador para la vista previa (la base
  // vuelve a calcularlos al sortear, que es lo que vale).
  function participantesLocal(o){
    const m=new Map();
    (S.visitas||[]).forEach(v=>{
      if(!v.cliente_id||!v.fecha||v.fecha<o.desde||v.fecha>o.hasta) return;
      if(['Cancelada','No asistió'].includes(v.estado)) return;
      if(o.alcance==='profesional'&&String(v.barbero_nombre||'').trim().toLowerCase()!==String(o.barbero_nombre||'').trim().toLowerCase()) return;
      if(o.servicio&&String(v.servicio||'').trim().toLowerCase()!==o.servicio.trim().toLowerCase()) return;
      m.set(v.cliente_id,(m.get(v.cliente_id)||0)+1);
    });
    return {clientes:m.size,atenciones:[...m.values()].reduce((a,b)=>a+b,0)};
  }
  const quien=s=>s.alcance==='profesional'?`Clientes de ${esc(s.barbero_nombre)}`:'Todos los clientes de la barbería';
  const premioTxt=p=>p.tipo==='producto'?`${esc(p.producto_nombre||'Producto')}`:`${esc(p.servicio)}`;
  const premioIco=p=>p.tipo==='producto'?'📦':'✂️';

  function pintar(){
    const cont=$('sorteos-lista'); if(!cont) return;
    $('sorteo-nuevo-btn').hidden=!puedeCrear();
    if(!LISTA.length){
      cont.innerHTML=`<div class="card sorteo-vacio"><div class="sv-ico">🎁</div><div class="sv-t">Todavía no hay sorteos</div>
        <div class="sv-s">Sortea un corte o un producto entre los clientes que se atendieron en un mes, de toda la barbería o de un profesional.</div>
        ${puedeCrear()?'<button class="btn btn-primary" onclick="Sorteos.nuevo()">Crear el primer sorteo</button>':''}</div>`;
      return;
    }
    cont.innerHTML=LISTA.map(s=>{
      const est={Borrador:'b-orange',Realizado:'b-green',Anulado:'b-red'}[s.estado]||'';
      const prev=s.estado==='Borrador'?participantesLocal(s):null;
      const premios=s.premios.map(p=>`<span class="sorteo-premio">${premioIco(p)} ${p.cantidad>1?p.cantidad+' × ':''}${premioTxt(p)}</span>`).join('');
      const meta=`${quien(s)} · del ${fFecha(s.desde)} al ${fFecha(s.hasta)}${s.servicio?' · solo '+esc(s.servicio):''} · ${s.chances==='atencion'?'una oportunidad por cada atención':'una oportunidad por cliente'}`;
      let cuerpo='';
      if(s.estado==='Borrador'){
        cuerpo=`<div class="sorteo-part"><b>${prev.clientes}</b> cliente${prev.clientes===1?'':'s'} participa${prev.clientes===1?'':'n'}${s.chances==='atencion'?` · ${prev.atenciones} oportunidades`:''}</div>
          ${puedeCrear()?`<div class="sorteo-acc"><button class="btn btn-primary" onclick="Sorteos.sortear('${s.id}')">Sortear ahora</button>
          <button class="btn btn-ghost btn-sm" onclick="Sorteos.verParticipantes('${s.id}')">Ver participantes</button>
          <button class="btn btn-ghost btn-sm" onclick="Sorteos.editar('${s.id}')">Editar</button>
          <button class="btn btn-ghost btn-sm" onclick="Sorteos.anular('${s.id}')">Eliminar</button></div>`:''}`;
      } else {
        const filas=s.ganadores.map(g=>{
          const p=s.premios.find(x=>x.id===g.premio_id)||{};
          const eb={Pendiente:'b-orange',Agendado:'b-blue',Canjeado:'b-green',Anulado:'b-red'}[g.estado]||'';
          const etq={Pendiente:p.tipo==='producto'?'Por entregar':'Por agendar',Agendado:'Agendado',Canjeado:p.tipo==='producto'?'Entregado':'Canjeado',Anulado:'Anulado'}[g.estado]||g.estado;
          const acc=[];
          if(g.estado!=='Anulado') acc.push(`<button class="btn btn-ghost btn-sm" onclick="Sorteos.avisar('${g.id}')">Avisar por WhatsApp</button>`);
          if(g.estado==='Pendiente'&&p.tipo==='servicio') acc.push(`<button class="btn btn-primary btn-sm" onclick="Sorteos.agendar('${g.id}')">Agendar premio</button>`);
          if(g.estado==='Pendiente'&&p.tipo==='producto') acc.push(`<button class="btn btn-primary btn-sm" onclick="Sorteos.entregar('${g.id}')">Entregar producto</button>`);
          return `<div class="sorteo-gan"><div class="sg-n">${g.puesto}</div>
            <div class="sg-d"><div class="sg-nom">${esc(g.nombre)}</div><div class="sg-pre">${premioIco(p)} ${premioTxt(p)} <span class="badge ${eb}">${etq}</span></div></div>
            <div class="sg-acc">${acc.join('')}</div></div>`;
        }).join('')||'<div class="sorteo-part">Sin ganadores.</div>';
        cuerpo=`<div class="sorteo-part">${s.participantes||0} participantes · sorteado el ${fFecha(String(s.realizado_at||'').slice(0,10))}</div>${filas}
          ${s.estado==='Realizado'&&puedeCrear()?`<div class="sorteo-acc"><button class="btn btn-ghost btn-sm" onclick="Sorteos.anular('${s.id}')">Anular sorteo</button></div>`:''}`;
      }
      return `<div class="card sorteo-card"><div class="sorteo-top"><div><div class="sorteo-tit">${esc(s.titulo)}</div><div class="sorteo-meta">${meta}</div></div><span class="badge ${est}">${s.estado}</span></div>
        <div class="sorteo-premios">${premios}</div>${cuerpo}</div>`;
    }).join('');
  }

  // ── Crear / editar ──
  function rangoMes(off){ const h=new Date(); const a=new Date(h.getFullYear(),h.getMonth()+off,1); const z=new Date(h.getFullYear(),h.getMonth()+off+1,0); return [iso(a),iso(z)]; }
  function abrir(s){
    EDIT={id:s?.id||null,premios:s?s.premios.map(p=>({tipo:p.tipo,servicio:p.servicio||'',producto_id:p.producto_id||'',cantidad:p.cantidad})):[{tipo:'servicio',servicio:(S.servicios||[])[0]?.nombre||'',producto_id:'',cantidad:1}]};
    const [d,h]=s?[s.desde,s.hasta]:rangoMes(-1);
    $('so-titulo').value=s?.titulo||`Sorteo de ${MESES[new Date(d+'T12:00').getMonth()]}`;
    document.querySelector(`input[name="so-alcance"][value="${s?.alcance||'barberia'}"]`).checked=true;
    $('so-barbero').innerHTML=(S.barberos||[]).map(b=>`<option>${esc(b.nombre)}</option>`).join('');
    if(s?.barbero_nombre) $('so-barbero').value=s.barbero_nombre;
    $('so-desde').value=d; $('so-hasta').value=h;
    $('so-servicio').innerHTML='<option value="">Cualquier servicio</option>'+(S.servicios||[]).map(x=>`<option>${esc(x.nombre)}</option>`).join('');
    $('so-servicio').value=s?.servicio||'';
    document.querySelector(`input[name="so-chances"][value="${s?.chances||'cliente'}"]`).checked=true;
    $('so-modal-t').textContent=s?'Editar sorteo':'Nuevo sorteo';
    pintarPremios(); alcance(); openM('m-sorteo');
  }
  function alcance(){ $('so-barbero-wrap').hidden=document.querySelector('input[name="so-alcance"]:checked').value!=='profesional'; previa(); }
  function periodo(off){ const [d,h]=rangoMes(off); $('so-desde').value=d; $('so-hasta').value=h; previa(); }
  function leer(){
    return {id:EDIT?.id||null,titulo:$('so-titulo').value.trim(),alcance:document.querySelector('input[name="so-alcance"]:checked').value,
      barbero_nombre:$('so-barbero').value,desde:$('so-desde').value,hasta:$('so-hasta').value,servicio:$('so-servicio').value,
      chances:document.querySelector('input[name="so-chances"]:checked').value,premios:EDIT.premios};
  }
  function previa(){
    const o=leer(); const el=$('so-previa'); if(!el) return;
    if(!o.desde||!o.hasta||o.hasta<o.desde){ el.textContent='Revisa las fechas del período.'; return; }
    const p=participantesLocal(o);
    const nP=EDIT.premios.reduce((a,x)=>a+(Number(x.cantidad)||0),0);
    el.innerHTML=`<b>${p.clientes}</b> cliente${p.clientes===1?'':'s'} participa${p.clientes===1?'':'n'}${o.chances==='atencion'?` (${p.atenciones} oportunidades)`:''} · ${nP} premio${nP===1?'':'s'}`+(nP>p.clientes&&p.clientes>0?' · <span style="color:var(--warn,#d4a853)">hay más premios que participantes</span>':'');
  }
  function pintarPremios(){
    const prods=(S.inventario||[]);
    $('so-premios').innerHTML=EDIT.premios.map((p,i)=>`<div class="so-premio">
      <select onchange="Sorteos._p(${i},'tipo',this.value)"><option value="servicio"${p.tipo==='servicio'?' selected':''}>Servicio</option><option value="producto"${p.tipo==='producto'?' selected':''}>Producto</option></select>
      ${p.tipo==='servicio'
        ?`<select onchange="Sorteos._p(${i},'servicio',this.value)">${(S.servicios||[]).map(x=>`<option${x.nombre===p.servicio?' selected':''}>${esc(x.nombre)}</option>`).join('')}</select>`
        :`<select onchange="Sorteos._p(${i},'producto_id',this.value)"><option value="">Elige un producto…</option>${prods.map(x=>`<option value="${x.id}"${x.id===p.producto_id?' selected':''}>${esc(x.nombre)} (${x.stock??0} en stock)</option>`).join('')}</select>`}
      <input type="number" min="1" max="50" value="${p.cantidad}" title="Cuántos ganadores" oninput="Sorteos._p(${i},'cantidad',this.value)">
      <button type="button" class="xbtn" title="Quitar" onclick="Sorteos._quitar(${i})"${EDIT.premios.length<2?' disabled':''}>×</button></div>`).join('');
    previa();
  }
  function setPremio(i,k,v){
    const p=EDIT.premios[i]; if(!p) return;
    if(k==='cantidad') p.cantidad=Math.max(1,Math.min(50,parseInt(v,10)||1));
    else p[k]=v;
    if(k==='tipo'){ if(v==='servicio'&&!p.servicio) p.servicio=(S.servicios||[])[0]?.nombre||''; pintarPremios(); } else previa();
  }
  function agregarPremio(){ EDIT.premios.push({tipo:'servicio',servicio:(S.servicios||[])[0]?.nombre||'',producto_id:'',cantidad:1}); pintarPremios(); }
  function quitarPremio(i){ if(EDIT.premios.length>1){ EDIT.premios.splice(i,1); pintarPremios(); } }
  async function guardar(){
    const o=leer();
    if(!o.titulo) return notify('Ponle un nombre al sorteo','warn');
    if(!o.desde||!o.hasta||o.hasta<o.desde) return notify('Revisa las fechas del período','warn');
    if(o.premios.some(p=>p.tipo==='producto'&&!p.producto_id)) return notify('Elige el producto de cada premio','warn');
    if(o.premios.some(p=>p.tipo==='servicio'&&!p.servicio)) return notify('Elige el servicio de cada premio','warn');
    const btn=$('so-guardar'); btn.disabled=true;
    const {error}=await sb.rpc('sorteo_guardar',{p:o});
    btn.disabled=false;
    if(error) return notify(error.message,'err');
    closeM('m-sorteo'); notify('Sorteo guardado'); recargar();
  }

  // ── Sortear (con un momento de suspenso) ──
  async function sortear(id){
    const s=LISTA.find(x=>x.id===id); if(!s) return;
    const ov=$('m-sorteo-ruleta'); const nom=$('sr-nombre'); const est=$('sr-estado');
    est.textContent='Sorteando…'; $('sr-ganadores').innerHTML=''; $('sr-cerrar').hidden=true; nom.textContent='🎁';
    openM('m-sorteo-ruleta');
    const pool=[...new Set((S.visitas||[]).filter(v=>v.cliente_id&&v.fecha>=s.desde&&v.fecha<=s.hasta).map(v=>v.cliente_id))]
      .map(cid=>{ const c=(S.clientes||[]).find(x=>x.id===cid); return c?`${c.nombre||''} ${c.apellido||''}`.trim():''; }).filter(Boolean);
    const reducir=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t=null;
    if(pool.length&&!reducir){ let i=0; t=setInterval(()=>{ nom.textContent=pool[(i++*7)%pool.length]; },70); }
    const [res]=await Promise.all([sb.rpc('sorteo_realizar',{p_sorteo:id}),new Promise(r=>setTimeout(r,reducir?0:2200))]);
    if(t) clearInterval(t);
    if(res.error){ closeM('m-sorteo-ruleta'); return notify(res.error.message,'err'); }
    await recargar();
    const s2=LISTA.find(x=>x.id===id);
    nom.textContent='🎉'; est.textContent=`¡Listo! ${s2?.ganadores.length||0} ganador${(s2?.ganadores.length||0)===1?'':'es'}`;
    $('sr-ganadores').innerHTML=(s2?.ganadores||[]).map(g=>{ const p=s2.premios.find(x=>x.id===g.premio_id)||{}; return `<div class="sr-g"><b>${esc(g.nombre)}</b><span>${premioIco(p)} ${premioTxt(p)}</span></div>`; }).join('');
    $('sr-cerrar').hidden=false;
  }
  async function verParticipantes(id){
    const {data,error}=await sb.rpc('sorteo_participantes',{p_sorteo:id});
    if(error) return notify(error.message,'err');
    const s=LISTA.find(x=>x.id===id);
    $('sp-titulo').textContent=`Participantes (${(data||[]).length})`;
    $('sp-lista').innerHTML=(data||[]).map(p=>`<div class="sp-f"><span>${esc(p.nombre)}</span><span>${p.atenciones} atención${p.atenciones===1?'':'es'}${s?.chances==='atencion'?' · '+p.atenciones+' oportunidad'+(p.atenciones===1?'':'es'):''}</span></div>`).join('')||'<div class="sorteo-part">Nadie se atendió en ese período.</div>';
    openM('m-sorteo-part');
  }
  async function anular(id){
    const s=LISTA.find(x=>x.id===id); if(!s) return;
    const txt=s.estado==='Borrador'?`¿Eliminar el sorteo "${s.titulo}"?`:`¿Anular el sorteo "${s.titulo}"? Los premios que no se han canjeado quedan anulados.`;
    if(!confirm(txt)) return;
    const {error}=await sb.rpc('sorteo_anular',{p_sorteo:id});
    if(error) return notify(error.message,'err');
    notify(s.estado==='Borrador'?'Sorteo eliminado':'Sorteo anulado'); recargar();
  }

  // ── Ganadores ──
  function ganador(id){ for(const s of LISTA){ const g=s.ganadores.find(x=>x.id===id); if(g) return {s,g,p:s.premios.find(x=>x.id===g.premio_id)||{}}; } return null; }
  function avisar(id){
    const o=ganador(id); if(!o) return;
    const premio=o.p.tipo==='producto'?(o.p.producto_nombre||'un producto'):o.p.servicio;
    const como=o.p.tipo==='producto'?'Pasa a retirarlo cuando quieras':'Escríbenos para agendar tu hora';
    const msg=`¡Hola ${o.g.nombre.split(' ')[0]}! 🎉 Ganaste el sorteo "${o.s.titulo}" de ${S.barberia?.nombre||''}. Tu premio: ${premio}, de regalo. ${como}.`;
    if(!o.g.whatsapp) return notify('Este cliente no tiene WhatsApp registrado','warn');
    abrirWA(o.g.whatsapp,msg);
  }
  function agendar(id){
    const o=ganador(id); if(!o) return;
    const c=(S.clientes||[]).find(x=>x.id===o.g.cliente_id);
    openM('m-reserva');
    if(typeof setModoClienteReserva==='function') setModoClienteReserva('existente');
    $('r-nombre').value=c?`${c.nombre||''} ${c.apellido||''}`.trim():o.g.nombre;
    $('r-wsp').value=c?.whatsapp||o.g.whatsapp||'';
    $('r-email').value=c?.email||'';
    $('r-cliente-id').value=c?.id||'';
    $('r-servicio').value=o.p.servicio||'';
    if(o.s.alcance==='profesional') $('r-profesional').value=o.s.barbero_nombre;
    $('r-precio').value='0';
    $('r-estado').value='Confirmada';
    $('r-notas').value=`🎁 Premio del sorteo "${o.s.titulo}"`;
    SORTEO_GANADOR_RES=id;
    try{ reservaFichaActualizar(); }catch(e){}
    try{ reservaAjustesPintar(); $('r-precio').value='0'; }catch(e){}
    notify('Elige el día y la hora del premio','ok');
  }
  function entregar(id){
    const o=ganador(id); if(!o) return;
    $('se-txt').innerHTML=`Se entrega <b>${esc(o.p.producto_nombre||'el producto')}</b> a <b>${esc(o.g.nombre)}</b> en $0 y se descuenta 1 del inventario, anotado como premio del sorteo.`;
    $('se-quien').innerHTML=(S.barberos||[]).map(b=>`<option>${esc(b.nombre)}</option>`).join('');
    if(o.s.alcance==='profesional') $('se-quien').value=o.s.barbero_nombre;
    $('se-ok').onclick=async()=>{
      $('se-ok').disabled=true;
      const {error}=await sb.rpc('sorteo_entregar_producto',{p_ganador:id,p_barbero:$('se-quien').value});
      $('se-ok').disabled=false;
      if(error) return notify(error.message,'err');
      closeM('m-sorteo-entrega'); notify('Premio entregado · se descontó del inventario');
      try{ await loadInventario(); }catch(e){}
      recargar();
    };
    openM('m-sorteo-entrega');
  }

  async function entrar(){ pintar(); await recargar(); pintar(); }
  window.Sorteos={entrar,recargar,nuevo:()=>abrir(null),editar:id=>abrir(LISTA.find(x=>x.id===id)),guardar,sortear,verParticipantes,anular,avisar,agendar,entregar,
    alcance,periodo,previa,_p:setPremio,_quitar:quitarPremio,agregarPremio,_lista:()=>LISTA};
})();
