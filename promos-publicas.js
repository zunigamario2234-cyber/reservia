// Promociones en el link de agenda (reservar.html).
//
// Arriba del paso 1 se muestran las promos activas que el negocio marcó como
// públicas (RPC promos_publicas). Al tomar una, el flujo de reserva de siempre
// sigue igual, con dos diferencias según el tipo:
//   · "grupo" (Ven con un amigo): una sola hora para los dos. En el paso 3 solo
//     salen las horas donde además de tu profesional hay OTRO libre, y ese
//     queda para tu amigo. En el paso 4 se pide el nombre del amigo.
//   · "visitas" (N cortes en el mes): en el paso 3 se eligen las N horas, una
//     tras otra, con el mismo profesional y dentro del mes.
// Al confirmar, reservar_promo_publica crea todas las reservas y la venta "Por
// pagar"; el total se cobra en la primera visita con el cobro de siempre.
(function(){
  const P={ lista:[], activa:null, amigo:null, visitas:[] };
  window.Promos=P;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const plata=n=>'$'+Math.round(Number(n)||0).toLocaleString('es-CL');
  const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'], MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const fechaLarga=f=>{ const d=new Date(f+'T12:00:00'); return DIAS[d.getDay()]+' '+d.getDate()+' de '+MESES[d.getMonth()]; };
  const sumar=(f,n)=>{ const d=new Date(f+'T12:00:00'); d.setDate(d.getDate()+n); return fmtDateLocal(d); };

  // ── Tarjetas ──────────────────────────────────────────────────────────────
  P.cargar=async function(){
    try{
      const {data,error}=await sb.rpc('promos_publicas',{p_barberia_id:BARBERIA_ID});
      if(error) return;
      P.lista=(data||[]).filter(p=>B.servicios.some(s=>s.nombre.trim().toLowerCase()===String(p.servicio).trim().toLowerCase()));
      P.pintar();
    }catch(e){}
  };
  P.pintar=function(){
    let sec=$('promos'); const card=document.querySelector('#sc-1 .card');
    if(!P.lista.length||!card){ if(sec) sec.remove(); return; }
    if(!sec){ sec=document.createElement('div'); sec.id='promos'; sec.className='promos'; card.insertBefore(sec,card.querySelector('.card-title')); }
    sec.innerHTML=`<div class="promos-h"><b>Promociones activas</b>${P.lista.length>1?'<span>Desliza →</span>':''}</div>
      <div class="promos-fila${P.lista.length===1?' sola':''}">${P.lista.map((p,i)=>{
        const lista=Number(p.precio_lista||0)*Number(p.visitas||1), ahorro=lista-Number(p.precio);
        const grupo=p.modo==='grupo';
        const etq=grupo?(p.visitas>2?'Ven con amigos':'Ven con un amigo'):'Para ti este mes';
        const pago=(p.metodos||[]).length?' · '+(p.metodos.length===1?'Pago por '+p.metodos[0].toLowerCase():p.metodos.join(' o ').toLowerCase().replace(/^./,c=>c.toUpperCase())):'';
        return `<div class="promo${i%2?' clara':''}"><div class="arco"></div><span class="etq">${etq}</span><h3>${esc(p.titulo)}</h3>
          ${p.descripcion?`<p>${esc(p.descripcion)}</p>`:''}
          <div class="precio"><b>${plata(p.precio)}</b>${lista>Number(p.precio)?`<s>${plata(lista)}</s><em>${grupo?'Ahorran':'Ahorras'} ${plata(ahorro)}</em>`:`<em>${p.visitas} ${grupo?'personas':'cortes'}</em>`}</div>
          <button type="button" onclick="Promos.tomar('${p.id}')">${grupo?(p.visitas>2?'Reservar con mis amigos':'Reservar con un amigo'):'Tomar promo'}</button>
          <span class="cond">${esc(p.servicio)}${grupo?' · '+p.visitas+' personas':' · '+p.visitas+' cortes'}${esc(pago)}</span></div>`; }).join('')}</div>`;
  };

  // ── Tomar / quitar ────────────────────────────────────────────────────────
  P.tomar=function(id){
    const p=P.lista.find(x=>x.id===id); if(!p) return;
    const sv=B.servicios.find(s=>s.nombre.trim().toLowerCase()===String(p.servicio).trim().toLowerCase()); if(!sv) return;
    P.activa=p; P.amigo=null; P.visitas=[];
    P.banner(); P.camposAmigo();
    P._tomando=true; try{ selServicio(sv.id); } finally { P._tomando=false; }
  };
  P.quitar=function(){ P.activa=null; P.amigo=null; P.visitas=[]; P.banner(); P.camposAmigo(); irPaso(1); };
  P.banner=function(){
    let b=$('promo-banner');
    if(!P.activa){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement('div'); b.id='promo-banner'; b.className='promo-banner'; const st=document.querySelector('.steps'); st.parentNode.insertBefore(b,st.nextSibling); }
    const p=P.activa;
    b.innerHTML=`<span><b>${esc(p.titulo)}</b> · ${plata(p.precio)}${p.modo==='grupo'?' por los '+p.visitas:' por '+p.visitas+' cortes'}</span><button type="button" onclick="Promos.quitar()">Quitar</button>`;
  };

  // ── Paso 3 ────────────────────────────────────────────────────────────────
  // Profesionales que podrían atender al amigo a esa hora (no el tuyo).
  function libresOtros(hMin,dur,dow){
    const yo=SEL.profesional&&SEL.profesional.nombre;
    return (typeof profesionalesDeSucursal==='function'?profesionalesDeSucursal():B.profesionals).filter(b=>b.nombre!==yo&&profesionalCalifica(b,SEL.servicio)
      &&!B.reservasOcupadas.some(r=>r.barbero_nombre===b.nombre&&seSolapan(hMin,dur,timeToMin(r.hora),r.duracion_min||30))
      &&!B.bloqueos.some(x=>x.profesional_id===b.id&&bloqueoChocaCon(x,hMin,dur,SEL.fecha,dow)));
  }
  P.despuesHorarios=function(lista){
    const p=P.activa; if(!p||!lista) return;
    const dow=new Date(SEL.fecha+'T12:00:00').getDay(), dur=SEL.servicio?.duracion_min||30;
    if(p.modo==='grupo'){
      const falta=p.visitas-1;
      lista.querySelectorAll('.horario-btn').forEach(btn=>{
        if(btn.disabled) return;
        const h=btn.textContent.trim(), otros=libresOtros(timeToMin(h),dur,dow);
        if(otros.length<falta){ btn.disabled=true; return; }
        btn.dataset.amigos=otros.slice(0,falta).map(b=>b.nombre).join('|');
        btn.dataset.con='+ '+otros.slice(0,falta).map(b=>b.nombre).join(', '); btn.classList.add('con-amigo');
      });
    } else {
      // N cortes: los siguientes, otro día y dentro del mes desde el primero.
      const n=P.visitas.length;
      if(n>0){
        const f1=P.visitas[0].fecha, ok=SEL.fecha>P.visitas[n-1].fecha&&SEL.fecha<=sumar(f1,31);
        if(!ok){ lista.innerHTML=`<div class="no-horarios">Elige un día entre el ${fechaLarga(sumar(P.visitas[n-1].fecha,1))} y el ${fechaLarga(sumar(f1,31))}.</div>`; }
      }
    }
  };
  P.alElegirHora=function(btn){
    if(P.activa&&P.activa.modo==='grupo') P.amigo={profesionales:(btn&&btn.dataset.amigos||'').split('|').filter(Boolean)};
  };
  // Antes de pasar al paso 4. Devuelve false si todavía falta elegir otra hora.
  P.antesDeDatos=function(){
    const p=P.activa; if(!p) return true;
    if(p.modo==='grupo') return !!(P.amigo&&P.amigo.profesionales.length>=p.visitas-1);
    // Se guarda la hora elegida; si faltan cortes, se pide el siguiente.
    P.visitas=P.visitas.filter(v=>v.fecha!==SEL.fecha||v.hora!==SEL.hora);
    P.visitas.push({fecha:SEL.fecha,hora:SEL.hora,barbero:SEL.profesional.nombre});
    if(P.visitas.length<p.visitas){
      SEL.fecha=null; SEL.hora=null; $('btn-s3').disabled=true;
      $('card-horarios').style.display='none';
      P.tituloPaso3();
      renderCalendario();
      window.scrollTo(0,0);
      return false;
    }
    // Para el resto del flujo (resumen, validaciones) SEL queda en el primero.
    SEL.fecha=P.visitas[0].fecha; SEL.hora=P.visitas[0].hora;
    return true;
  };
  P.tituloPaso3=function(){
    const t=document.querySelector('#sc-3 .card-title'); if(!t) return;
    if(!t.dataset.orig) t.dataset.orig=t.textContent;
    const p=P.activa, n=P.visitas.length;
    if(p&&p.modo==='visitas'){
      t.innerHTML=`${n===0?'¿Cuándo es tu 1er corte?':'¿Y tu '+(n+1)+'º corte?'}`+(n?`<small class="promo-elegidos">${P.visitas.map((v,i)=>`${i+1}º: ${fechaLarga(v.fecha)} a las ${v.hora}`).join(' · ')} <button type="button" onclick="Promos.reiniciarVisitas()">Cambiar</button></small>`:'');
    } else if(p&&p.modo==='grupo') t.textContent='¿Cuándo vienen?';
    else t.textContent=t.dataset.orig;
  };
  P.reiniciarVisitas=function(){ P.visitas=[]; SEL.fecha=null; SEL.hora=null; $('btn-s3').disabled=true; $('card-horarios').style.display='none'; P.tituloPaso3(); renderCalendario(); };

  // ── Paso 4: el amigo ──────────────────────────────────────────────────────
  P.camposAmigo=function(){
    let c=$('promo-amigo');
    const p=P.activa;
    if(!p||p.modo!=='grupo'){ if(c) c.remove(); const pc=$('para-otro')?.closest('.card'); if(pc&&!(B.barberia.funciones_off||[]).includes('familia')) pc.style.display=''; return; }
    // Con amigos no hay "para quién": cada uno tiene su hora.
    const pc=$('para-otro')?.closest('.card'); if(pc){ pc.style.display='none'; if(typeof paraElegir==='function') paraElegir('yo'); }
    if(!c){ c=document.createElement('div'); c.id='promo-amigo'; c.className='card'; const sc=$('sc-4'); sc.insertBefore(c,sc.querySelector('.card:nth-of-type(2)')); }
    const n=p.visitas-1;
    c.innerHTML=`<div class="card-title">${n>1?'¿Quiénes vienen contigo?':'¿Quién viene contigo?'}</div>`+
      Array.from({length:n},(_,i)=>`<div class="fr"><div class="form-group"><label>Nombre ${n>1?'de tu amigo '+(i+1):'de tu amigo'} *</label><input type="text" id="pa-nom-${i}" maxlength="60" placeholder="Ej: Tomás"></div>
        <div class="form-group"><label>Su WhatsApp (opcional)</label><input type="tel" id="pa-wsp-${i}" inputmode="numeric" placeholder="+56 9 XXXX XXXX"></div></div>`).join('')+
      `<div class="para-ayuda">Si dejas su WhatsApp, le llegan sus propios avisos. Si no, te llegan a ti.</div>`;
  };
  P.validarDatos=function(){
    const p=P.activa; if(!p||p.modo!=='grupo') return true;
    for(let i=0;i<p.visitas-1;i++){
      const nom=$('pa-nom-'+i).value.trim(), w=$('pa-wsp-'+i).value.trim();
      if(!nom){ alert('Escribe el nombre de quien viene contigo.'); return false; }
      if(w&&!normCelCl(w)){ alert('Revisa el WhatsApp de '+nom+': 9 dígitos que empiezan en 9, o déjalo vacío.'); return false; }
    }
    return true;
  };

  // ── Paso 5 ────────────────────────────────────────────────────────────────
  P.resumen=function(){
    const p=P.activa; if(!p) return;
    const r=$('resumen-reserva'); if(!r) return;
    const val=[...r.querySelectorAll('.resumen-row')].find(x=>/Valor/.test(x.textContent));
    if(val) val.querySelector('.resumen-val').textContent=plata(p.precio)+(p.modo==='grupo'?' por los '+p.visitas:' por los '+p.visitas+' cortes');
    let h=`<div class="resumen-row"><span class="resumen-label">Promoción</span><span class="resumen-val">${esc(p.titulo)}</span></div>`;
    if(p.modo==='grupo') (P.amigo?.profesionales||[]).forEach((b,i)=>{ const nom=$('pa-nom-'+i)?.value.trim()||'Tu amigo'; h+=`<div class="resumen-row"><span class="resumen-label">${esc(nom)}</span><span class="resumen-val">con ${esc(b)}, misma hora</span></div>`; });
    else P.visitas.slice(1).forEach((v,i)=>{ h+=`<div class="resumen-row"><span class="resumen-label">${i+2}º corte</span><span class="resumen-val">${fechaLarga(v.fecha)} · ${v.hora} hrs</span></div>`; });
    h+=`<div class="resumen-row"><span class="resumen-label">Pago</span><span class="resumen-val">${p.metodos&&p.metodos.length===1?p.metodos[0]:'En el local'} · en ${p.modo==='grupo'?'su visita':'tu 1er corte'}</span></div>`;
    r.insertAdjacentHTML('beforeend',h);
    const ab=$('resumen-abono'); if(ab) ab.style.display='none';
  };
  P.confirmar=async function(){
    const p=P.activa;
    const nombre=($('cl-nombre').value.trim()+' '+$('cl-apellido').value.trim()).trim();
    const vis=p.modo==='grupo'
      ? [{fecha:SEL.fecha,hora:SEL.hora,barbero:SEL.profesional.nombre}].concat((P.amigo.profesionales||[]).map((b,i)=>({fecha:SEL.fecha,hora:SEL.hora,barbero:b,nombre:$('pa-nom-'+i).value.trim(),whatsapp:$('pa-wsp-'+i).value.trim()})))
      : P.visitas;
    const {data,error}=await sb.rpc('reservar_promo_publica',{p_barberia_id:BARBERIA_ID,p_promo_id:p.id,p_nombre:nombre,p_whatsapp:$('cl-wsp').value.trim(),
      p_email:$('cl-email').value.trim(),p_visitas:vis,p_cumpleanos:$('cl-cumple').value||null,p_notas:$('cl-notas').value.trim()||null});
    if(error) throw error;
    const ids=(data&&data.reservas)||[];
    ids.forEach(id=>fetch('/api/enviar-confirmacion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reservaId:id})}).catch(()=>{}));
    return {ids,vis,precio:data&&data.precio};
  };
  P.mensajeExito=function(r){
    const p=P.activa;
    const lineas=p.modo==='grupo'
      ? `📅 ${fechaLarga(SEL.fecha)} a las ${SEL.hora} hrs<br>✂️ Tú con ${esc(SEL.profesional.nombre)}`+r.vis.slice(1).map(v=>`<br>✂️ ${esc(v.nombre)} con ${esc(v.barbero)}`).join('')
      : r.vis.map((v,i)=>`📅 ${i+1}º corte: ${fechaLarga(v.fecha)} a las ${v.hora} hrs`).join('<br>')+`<br>✂️ ${esc(p.servicio)} con ${esc(SEL.profesional.nombre)}`;
    return `Tu promo <b>${esc(p.titulo)}</b> quedó reservada.<br><br>${lineas}<br><br>💳 ${plata(p.precio)} en total, se paga en ${p.modo==='grupo'?'la visita':'tu primer corte'}${p.metodos&&p.metodos.length===1?' por '+p.metodos[0].toLowerCase():''}.<br><br>¡Los esperamos en ${esc(B.barberia.nombre)}!`;
  };
  P.reset=function(){ P.activa=null; P.amigo=null; P.visitas=[]; P.banner(); P.camposAmigo(); P.tituloPaso3(); };
})();
