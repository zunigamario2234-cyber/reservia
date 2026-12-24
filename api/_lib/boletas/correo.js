// Correo de boletas al cliente: con la identidad del negocio (logo, color de
// marca, modo claro/oscuro que ya tiene configurados), el detalle de la
// atención, el total pagado y una explicación clara de cada boleta.
// Reservia aparece solo como una línea chica al pie.
//
// Es HTML de correo: tablas y estilos en línea, nada de CSS externo.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');

function fechaLarga(f, h) {
  if (!f) return '';
  const [y, m, d] = String(f).slice(0, 10).split('-').map(Number);
  const dia = DIAS[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
  const t = `${dia} ${d} de ${MESES[m - 1]}${h ? ' · ' + String(h).slice(0, 5) + ' hrs' : ''}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Colores: los del negocio si tiene marca configurada; si no, una paleta
// neutra y sobria (nada del morado genérico).
// Mezcla dos colores #rrggbb (p = peso del primero).
function mezclar(a, b, p) {
  const h = x => /^#?[0-9a-f]{6}$/i.test(String(x || '')) ? String(x).replace('#', '') : null;
  const A = h(a), B = h(b); if (!A || !B) return b;
  const c = i => Math.round(parseInt(A.substr(i, 2), 16) * p + parseInt(B.substr(i, 2), 16) * (1 - p)).toString(16).padStart(2, '0');
  return '#' + c(0) + c(2) + c(4);
}
function paleta(t) {
  if (t) {
    const tarjeta = t['--tarjeta'];
    let pagina = t['--fondo-suave'] || t['--fondo'];
    let caja = t['--fondo-suave'] || t['--fondo'];
    // Con fondo y tarjeta del mismo color (marca sobre blanco), se tiñe apenas
    // con el color de marca para que la tarjeta y el resumen se distingan.
    if (String(pagina).toLowerCase() === String(tarjeta).toLowerCase()) pagina = mezclar(t['--acento'], tarjeta, 0.08);
    if (String(caja).toLowerCase() === String(tarjeta).toLowerCase()) caja = mezclar(t['--acento'], tarjeta, 0.06);
    return {
      acento: t['--acento'], sobreAcento: t['--texto-sobre-acento'], tinte: t['--acento-tinte'] || t['--fondo-suave'],
      pagina, tarjeta, caja,
      texto: t['--texto'], suave: t['--texto-suave'], debil: t['--texto-debil'], borde: t['--borde'], fondoLogo: t['--fondo-logo']
    };
  }
  return { acento: '#2b2a27', sobreAcento: '#ffffff', tinte: '#efece6', pagina: '#f4f2ee', tarjeta: '#ffffff', caja: '#f7f5f1',
    texto: '#1c1b19', suave: '#55524c', debil: '#8a867e', borde: '#e4e0d8', fondoLogo: '#ffffff' };
}

const TIPO = { 0: 'Boleta de honorarios', 39: 'Boleta electrónica', 41: 'Boleta exenta' };

/**
 * @param o.negocio  {nombre, logo_url, direccion, instagram, whatsapp}
 * @param o.tema     superficies de tema.js o null
 * @param o.cliente  nombre del cliente
 * @param o.lineas   [{servicio, profesional, valor, propina}] de la atención
 * @param o.productos [{nombre, cantidad, valor}]
 * @param o.fecha, o.hora, o.medioPago
 * @param o.boletas  [{emisorNombre, esProfesional, tipo_dte, folio, monto_total, pdf_url}]
 */
function correoBoletasHtml(o) {
  const c = paleta(o.tema);
  const n = o.negocio || {};
  const nombre = esc(n.nombre || '');
  const logo = n.logo_url && /^https?:\/\//i.test(n.logo_url) ? esc(n.logo_url) : '';
  const primer = String(o.cliente || '').trim().split(/\s+/)[0];
  const lineas = o.lineas || [];
  const productos = o.productos || [];
  const boletas = o.boletas || [];
  const propina = lineas.reduce((a, l) => a + (Number(l.propina) || 0), 0);
  const totalServ = lineas.reduce((a, l) => a + (Number(l.valor) || 0), 0) + productos.reduce((a, p) => a + (Number(p.valor) || 0), 0);
  const totalPagado = totalServ + propina;
  const totalBoletas = boletas.reduce((a, b) => a + (Number(b.monto_total) || 0), 0);
  const fila = (izq, sub, der, fuerte) => `<tr>
      <td style="padding:10px 0;border-bottom:1px solid ${c.borde};font-size:14px;color:${c.texto};${fuerte ? 'font-weight:700;' : ''}">${izq}${sub ? `<div style="font-size:12px;color:${c.debil};font-weight:400;margin-top:2px">${sub}</div>` : ''}</td>
      <td style="padding:10px 0;border-bottom:1px solid ${c.borde};font-size:14px;color:${c.texto};text-align:right;white-space:nowrap;vertical-align:top;${fuerte ? 'font-weight:700;' : ''}">${der}</td></tr>`;

  const detalle = [
    ...lineas.map(l => fila(esc(l.servicio || 'Atención'), l.profesional ? 'con ' + esc(l.profesional) : '', fmt(l.valor))),
    ...productos.map(p => fila(esc(p.nombre) + (p.cantidad > 1 ? ' × ' + p.cantidad : ''), 'Producto', fmt(p.valor))),
    propina > 0 ? fila('Propina', 'Va directo al profesional', fmt(propina)) : ''
  ].join('');

  const tarjetasBoleta = boletas.map(b => {
    const tipo = TIPO[b.tipo_dte] || 'Boleta electrónica';
    const quien = b.esProfesional ? `${esc(b.emisorNombre)}` : nombre;
    const explica = b.esProfesional
      ? `Es por la parte del servicio que recibe ${esc(b.emisorNombre)}, que trabaja como profesional independiente.`
      : `Emitida por ${nombre} y registrada en el SII con el folio ${esc(b.folio || '—')}.`;
    const boton = b.pdf_url && /^https?:\/\//i.test(b.pdf_url)
      ? `<a href="${esc(b.pdf_url)}" style="display:inline-block;margin-top:10px;padding:9px 16px;border-radius:8px;background:${c.acento};color:${c.sobreAcento};font-size:13px;font-weight:600;text-decoration:none">Ver boleta en el SII</a>`
      : '';
    return `<tr><td style="padding:0 0 10px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${c.borde};border-radius:10px">
        <tr><td style="padding:14px 16px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="font-size:14px;font-weight:700;color:${c.texto}">${quien}<div style="font-size:12px;font-weight:400;color:${c.debil};margin-top:2px">${tipo} · folio ${esc(b.folio || '—')}</div></td>
            <td style="font-size:15px;font-weight:700;color:${c.texto};text-align:right;white-space:nowrap;vertical-align:top">${fmt(b.monto_total)}</td>
          </tr></table>
          <div style="font-size:12px;color:${c.suave};line-height:1.55;margin-top:8px">${explica}</div>
          ${boton}
        </td></tr>
      </table>
    </td></tr>`;
  }).join('');

  const hayDos = boletas.length > 1 && boletas.some(b => b.esProfesional) && boletas.some(b => !b.esProfesional);
  const porQue = hayDos
    ? `<p style="margin:4px 0 0;font-size:12px;color:${c.suave};line-height:1.6"><b style="color:${c.texto}">¿Por qué ${boletas.length === 2 ? 'dos boletas' : 'varias boletas'}?</b> Tu atención se divide entre ${nombre} y el profesional que te atendió, que emite su propia boleta. Juntas suman ${fmt(totalBoletas)}.${propina > 0 ? ' La propina no lleva boleta.' : ''}</p>`
    : (propina > 0 ? `<p style="margin:4px 0 0;font-size:12px;color:${c.suave}">La propina no lleva boleta.</p>` : '');

  const contacto = [n.direccion && esc(n.direccion), n.instagram && esc('@' + String(n.instagram).replace(/^@/, '')), n.whatsapp && esc(n.whatsapp)].filter(Boolean).join(' · ');

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${boletas.length > 1 ? 'Tus boletas' : 'Tu boleta'} de ${nombre}</title></head>
<body style="margin:0;padding:0;background:${c.pagina};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.pagina};padding:28px 14px">
<tr><td align="center">
  <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:100%;background:${c.tarjeta};border-radius:14px;overflow:hidden">
    <tr><td style="height:4px;background:${c.acento};font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="padding:26px 28px 6px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        ${logo ? `<td style="padding-right:14px;vertical-align:middle"><img src="${logo}" alt="${nombre}" width="52" height="52" style="display:block;width:52px;height:52px;border-radius:12px;object-fit:cover;background:${c.fondoLogo}"></td>` : ''}
        <td style="vertical-align:middle"><div style="font-size:20px;font-weight:800;color:${c.texto};letter-spacing:-0.01em">${nombre}</div>
          <div style="font-size:12px;color:${c.debil};margin-top:2px">Comprobante de tu atención</div></td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:18px 28px 0">
      <p style="margin:0 0 6px;font-size:17px;color:${c.texto};font-weight:600">Hola${primer ? ' ' + esc(primer) : ''},</p>
      <p style="margin:0;font-size:14px;color:${c.suave};line-height:1.6">Gracias por venir a ${nombre}. Aquí va el resumen de tu atención y ${boletas.length > 1 ? 'tus boletas' : 'tu boleta'}.</p>
    </td></tr>
    <tr><td style="padding:20px 28px 0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.caja};border-radius:12px"><tr><td style="padding:16px 18px">
        <div style="font-size:12px;color:${c.debil};margin-bottom:4px">${esc(fechaLarga(o.fecha, o.hora))}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detalle}
          <tr><td style="padding:12px 0 0;font-size:15px;font-weight:800;color:${c.texto}">Total pagado${o.medioPago ? `<div style="font-size:12px;font-weight:400;color:${c.debil};margin-top:2px">${esc(o.medioPago)}</div>` : ''}</td>
              <td style="padding:12px 0 0;font-size:18px;font-weight:800;color:${c.acento};text-align:right;white-space:nowrap;vertical-align:top">${fmt(totalPagado || totalBoletas)}</td></tr>
        </table>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:24px 28px 0">
      <div style="font-size:15px;font-weight:700;color:${c.texto};margin-bottom:10px">${boletas.length > 1 ? 'Tus boletas' : 'Tu boleta'}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${tarjetasBoleta}</table>
      ${porQue}
    </td></tr>
    <tr><td style="padding:22px 28px 24px">
      <div style="border-top:1px solid ${c.borde};padding-top:16px;font-size:12px;color:${c.debil};line-height:1.6">
        ${contacto ? `<div style="color:${c.suave}">${nombre} · ${contacto}</div>` : `<div style="color:${c.suave}">${nombre}</div>`}
        <div style="margin-top:2px">Puedes revisar cualquier boleta en sii.cl con su folio.</div>
      </div>
    </td></tr>
  </table>
  <div style="font-size:11px;color:${c.debil};margin-top:14px">Agenda y boletas con Reservia</div>
</td></tr></table>
</body></html>`;
}

module.exports = { correoBoletasHtml, fechaLarga };
