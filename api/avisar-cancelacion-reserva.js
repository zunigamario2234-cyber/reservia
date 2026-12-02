// Vercel Serverless Function: POST /api/avisar-cancelacion-reserva
// La llama un trigger de la base (trg_reserva_push_cambio) cuando una reserva
// pasa a "Cancelada", venga de donde venga (panel, Mi Agenda o el cliente).
//
// No confía en el request: relee la reserva, exige que esté cancelada y reclama
// el aviso con un PATCH condicional (cancelacion_avisada_at is null), así que
// repetir la llamada no manda correos de nuevo.
//
// Avisa por correo al profesional de la cita y al cliente (si dejó correo).
// Solo para citas de hoy en adelante: cancelar reservas viejas para ordenar la
// agenda no le escribe a nadie.

const { supabaseGet, supabasePatch, enviarEmail, emailShell, negocioParaEmail } = require('./_lib/resend');
const { resolverProfesional, esc } = require('./enviar-confirmacion');

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
function fechaLarga(f) {
  const d = new Date(String(f) + 'T12:00:00Z');
  if (isNaN(d)) return String(f || '');
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}
function hoyChile() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }); }

function bloque(reserva) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;border-radius:10px;margin:14px 0">
    <tr><td style="padding:14px 16px;font-size:14px;color:#444;line-height:1.7">
      <strong style="color:#111">${esc(fechaLarga(reserva.fecha))}, ${esc(String(reserva.hora || '').slice(0, 5))}</strong><br>
      ${reserva.servicio ? esc(reserva.servicio) + '<br>' : ''}${reserva.barbero_nombre ? 'Con ' + esc(reserva.barbero_nombre) : ''}
    </td></tr></table>`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método no permitido' }); return; }
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch (e) { return {}; } })() : (req.body || {});
  const reservaId = body.reservaId;
  if (!reservaId || !/^[0-9a-f-]{36}$/i.test(String(reservaId))) { res.status(400).json({ ok: false, error: 'Falta reservaId' }); return; }
  try {
    const reclamada = await supabasePatch(
      `reservas?id=eq.${encodeURIComponent(reservaId)}&estado=eq.Cancelada&cancelacion_avisada_at=is.null`,
      { cancelacion_avisada_at: new Date().toISOString() });
    const reserva = reclamada[0];
    if (!reserva) { res.status(200).json({ ok: true, motivo: 'ya_avisada_o_no_cancelada' }); return; }
    if (String(reserva.fecha) < hoyChile()) { res.status(200).json({ ok: true, motivo: 'cita_pasada' }); return; }

    const barberia = (await negocioParaEmail(`id=eq.${encodeURIComponent(reserva.barberia_id)}`, 'nombre,email,email_contacto,logo_url'))[0];
    const nombreNegocio = barberia?.nombre || 'tu negocio';
    const shell = (contenidoHtml) => emailShell({ nombreNegocio, logoUrl: barberia?.logo_url, contenidoHtml, negocio: barberia });
    const out = { profesional: { sent: false }, cliente: { sent: false } };

    const barberos = await supabaseGet(`barberos?barberia_id=eq.${encodeURIComponent(reserva.barberia_id)}&select=nombre,email,activo`);
    const rp = resolverProfesional(barberos, reserva.barbero_nombre);
    out.profesional.motivo = rp.motivo;
    if (rp.motivo === 'ok') {
      try {
        await enviarEmail({
          to: rp.profesional.email,
          subject: `Cita cancelada: ${reserva.nombre_cliente || 'cliente'} — ${nombreNegocio}`,
          html: shell(`<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#111">Se canceló una cita</p>
            <p style="margin:0;font-size:14px;color:#444;line-height:1.6">Hola ${esc(rp.profesional.nombre)}, <strong>${esc(reserva.nombre_cliente || 'el cliente')}</strong> ya no viene. Esa hora quedó libre en tu agenda.</p>${bloque(reserva)}`)
        });
        out.profesional.sent = true;
      } catch (e) { out.profesional.motivo = 'error_envio'; }
    }
    if (reserva.email_cliente) {
      try {
        await enviarEmail({
          to: reserva.email_cliente,
          replyTo: barberia?.email_contacto || barberia?.email || undefined,
          subject: `Tu reserva en ${nombreNegocio} fue cancelada`,
          html: shell(`<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#111">Tu reserva fue cancelada</p>
            <p style="margin:0;font-size:14px;color:#444;line-height:1.6">Hola ${esc(reserva.nombre_cliente || '')}, esta hora quedó cancelada. Si fue un error o quieres otra hora, escríbenos o reserva de nuevo.</p>${bloque(reserva)}`)
        });
        out.cliente.sent = true;
      } catch (e) { out.cliente.motivo = 'error_envio'; }
    } else out.cliente.motivo = 'sin_email';
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('avisar-cancelacion', e);
    res.status(500).json({ ok: false, error: 'No se pudo avisar' });
  }
};
