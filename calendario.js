// Botones "Agregar a mi calendario" para la pantalla de reserva confirmada
// (reservar.html y club.html).
//  · Google Calendar: link de plantilla de Google, abre el evento listo para
//    guardar en la cuenta de Google del cliente (Android y computador).
//  · iPhone / Outlook: descarga un archivo .ics con aviso 1 hora antes.
// La hora va en hora de Chile (ctz / TZID America/Santiago), así el evento
// queda bien aunque el teléfono del cliente esté en otra zona.
(function(){
  const pad=n=>String(n).padStart(2,'0');
  // 'AAAA-MM-DD' + 'HH:MM' + minutos → ['AAAAMMDDTHHMM00', fin] en hora local
  function rango(fecha,hora,dur){
    const [y,m,d]=fecha.split('-').map(Number);
    const [hh,mm]=String(hora).slice(0,5).split(':').map(Number);
    const ini=new Date(Date.UTC(y,m-1,d,hh,mm));
    const fin=new Date(ini.getTime()+(Number(dur)>0?Number(dur):30)*60000);
    const f=x=>`${x.getUTCFullYear()}${pad(x.getUTCMonth()+1)}${pad(x.getUTCDate())}T${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}00`;
    return [f(ini),f(fin)];
  }
  function datosEvento(o){
    const [ini,fin]=rango(o.fecha,o.hora,o.duracionMin);
    const titulo=o.titulo||'Reserva';
    const detalle=o.detalle||'';
    const lugar=o.lugar||'';
    return {ini,fin,titulo,detalle,lugar};
  }
  function urlGoogle(o){
    const e=datosEvento(o);
    const q=new URLSearchParams({action:'TEMPLATE',text:e.titulo,dates:e.ini+'/'+e.fin,ctz:'America/Santiago',details:e.detalle,location:e.lugar});
    return 'https://calendar.google.com/calendar/render?'+q.toString();
  }
  const escIcs=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/([,;])/g,'\\$1');
  function textoIcs(o){
    const e=datosEvento(o);
    const ahora=new Date(); const sello=`${ahora.getUTCFullYear()}${pad(ahora.getUTCMonth()+1)}${pad(ahora.getUTCDate())}T${pad(ahora.getUTCHours())}${pad(ahora.getUTCMinutes())}00Z`;
    return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Reservia//Reserva//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH',
      'BEGIN:VTIMEZONE','TZID:America/Santiago','BEGIN:STANDARD','DTSTART:19700101T000000','TZOFFSETFROM:-0300','TZOFFSETTO:-0300','END:STANDARD','END:VTIMEZONE',
      'BEGIN:VEVENT','UID:'+(o.uid||('res-'+e.ini+'-'+Math.random().toString(36).slice(2)))+'@mireservia.cl','DTSTAMP:'+sello,
      'DTSTART;TZID=America/Santiago:'+e.ini,'DTEND;TZID=America/Santiago:'+e.fin,
      'SUMMARY:'+escIcs(e.titulo),'DESCRIPTION:'+escIcs(e.detalle),'LOCATION:'+escIcs(e.lugar),
      'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+escIcs(e.titulo),'TRIGGER:-PT1H','END:VALARM',
      'END:VEVENT','END:VCALENDAR'].join('\r\n');
  }
  function descargarIcs(o){
    const blob=new Blob([textoIcs(o)],{type:'text/calendar;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download=(o.archivo||'mi-reserva')+'.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  // Pinta los dos botones dentro de `host` (un elemento) para la reserva `o`:
  // {titulo, fecha:'AAAA-MM-DD', hora:'HH:MM', duracionMin, lugar, detalle, uid}
  function pintar(host,o){
    if(!host) return;
    if(!o||!o.fecha||!o.hora){ host.innerHTML=''; host.hidden=true; return; }
    host.hidden=false;
    host.innerHTML='';
    const t=document.createElement('div'); t.className='cal-add-t'; t.textContent='Agrégala a tu calendario';
    const fila=document.createElement('div'); fila.className='cal-add-fila';
    const g=document.createElement('a'); g.className='cal-add-btn'; g.href=urlGoogle(o); g.target='_blank'; g.rel='noopener';
    g.innerHTML='<span aria-hidden="true">📅</span> Google Calendar';
    const i=document.createElement('button'); i.type='button'; i.className='cal-add-btn';
    i.innerHTML='<span aria-hidden="true">🍎</span> iPhone / Outlook';
    i.onclick=()=>descargarIcs(o);
    fila.append(g,i); host.append(t,fila);
  }
  // Estilos mínimos, heredan colores del tema de la página.
  const css=document.createElement('style');
  css.textContent='.cal-add{margin:16px auto 16px;max-width:320px;text-align:center}.cal-add-t{font-size:12px;opacity:.75;margin-bottom:8px}.cal-add-fila{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}.cal-add-btn{flex:1 1 140px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 12px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:600;text-decoration:none;cursor:pointer;opacity:.9}.cal-add-btn:hover{opacity:1}';
  document.head.appendChild(css);
  window.Calendario={pintar,urlGoogle,textoIcs,descargarIcs};
})();
