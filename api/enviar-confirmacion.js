// Vercel Serverless Function: POST /api/enviar-confirmacion
// Recibe { reservaId }, busca los datos reales en Supabase (nunca confía en
// texto libre del cliente) y envía por Resend hasta dos correos por reserva:
// la confirmación al cliente y el aviso al profesional. RESEND_API_KEY solo
// vive en el servidor.
//
// Los dos envíos son independientes a propósito: cada uno tiene su try/catch
// y su motivo en la respuesta. El aviso al profesional es funcionalidad nueva
// y no puede, si falla, romper la confirmación al cliente, que ya funcionaba.

const { supabaseGet, enviarEmail, emailShell, negocioParaEmail } = require('./_lib/resend');

// Valor literal que ponen crear_reserva_publica() y crear_reserva_club_vip()
// cuando el cliente no eligió profesional. No es un nombre, es un placeholder:
// no hay a quién avisarle.
const SIN_ASIGNAR = 'Por asignar';

// Escapa texto libre antes de interpolarlo en el HTML del correo. nombre_cliente,
// servicio y notas los escribe el público en reservar.html sin validación, así
// que sin esto un "<" del usuario puede romper el markup del mail.
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizar(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

// Resuelve a qué profesional hay que avisarle a partir de reservas.barbero_nombre,
// que es TEXTO LIBRE y no una FK (deuda conocida, ver migration_mi_agenda.sql (7)).
//
// Reglas, en orden:
//  1. "Por asignar"/vacío -> no hay destinatario, no es un error.
//  2. El match es SIEMPRE normalizado (minúsculas + espacios), porque en
//     producción hay reservas guardadas con distinta capitalización que la
//     ficha del profesional.
//  3. Inactivos quedan fuera: activo=false significa que ya no atiende, y
//     mi-agenda.html ya le bloquea el acceso con el mismo criterio. Se filtran
//     ANTES de evaluar ambigüedad para que un homónimo dado de baja no impida
//     avisarle al que sí trabaja.
//  4. Si quedan DOS o más candidatos, no se envía nada. Con un vínculo por
//     texto no hay forma de desempatar, y equivocarse de persona es peor que
//     no avisar.
//
// Sobre por qué NO se privilegia el match exacto: si en el mismo negocio
// conviven "Mario" y "mario" como dos fichas, que la reserva diga "mario" no
// prueba a cuál se refiere. Todo el motivo por el que existe el match relajado
// es que la capitalización de este sistema no es confiable — así que usarla
// como criterio de desempate justo cuando hay empate sería contradictorio.
// Buscar primero los exactos y cortar ahí hacía que el resolver ni se enterara
// de que existía la otra ficha, y mandaba el correo a una de las dos personas
// al azar.
//
// IMPORTANTE: la lista de barberos que entra acá tiene que venir ya filtrada por
// el barberia_id de la reserva. Estas funciones corren con service_role, que
// bypasea RLS por completo — el scoping por negocio no lo garantiza la base, lo
// garantiza el llamador. Sin eso, dos negocios con un profesional del mismo
// nombre se cruzan los correos.
function resolverProfesional(barberosDelNegocio, barberoNombre) {
  const buscado = normalizar(barberoNombre);
  if (!buscado || buscado === normalizar(SIN_ASIGNAR)) {
    return { motivo: 'sin_profesional_asignado' };
  }

  const candidatos = barberosDelNegocio.filter(b => normalizar(b.nombre) === buscado);
  if (!candidatos.length) return { motivo: 'nombre_no_matchea' };

  // activo !== false (y no "=== true") para que una fila vieja con activo en
  // null no quede excluida sin querer.
  const activos = candidatos.filter(b => b.activo !== false);
  if (!activos.length) return { motivo: 'inactivo' };
  if (activos.length > 1) return { motivo: 'ambiguo' };

  const profesional = activos[0];
  if (!profesional.email) return { motivo: 'sin_email', profesional };
  return { motivo: 'ok', profesional };
}

// ── Confirmación al cliente ─────────────────────────────────────────
// Pensada para volver a mirarla el mismo día, como un recordatorio: el día y
// la hora en grande, qué y con quién, la dirección con "Cómo llegar", un botón
// para agregarla al calendario (y un .ics adjunto para iPhone/Outlook) y el
// enlace a su Club para cambiar la hora.
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fechaLarga(f) {
  const [y, m, d] = String(f || '').split('-').map(Number);
  if (!y || !m || !d) return String(f || '');
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  const t = `${DIAS[dt.getUTCDay()]} ${d} de ${MESES[m - 1]}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function bonito(n) { return String(n || '').trim().toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()); }
// Fecha y hora de pared de Chile a "YYYYMMDDTHHMMSS" (sin zona: va con ctz/TZID).
function sello(fecha, hhmm, sumarMin) {
  const [y, m, d] = String(fecha).split('-').map(Number);
  const [h, mi] = String(hhmm || '00:00').split(':').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, h, mi + (sumarMin || 0)));
  const p = n => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}${p(dt.getUTCMonth() + 1)}${p(dt.getUTCDate())}T${p(dt.getUTCHours())}${p(dt.getUTCMinutes())}00`;
}
function linkCalendarioGoogle({ titulo, fecha, hora, durMin, lugar, detalle }) {
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: titulo, dates: `${sello(fecha, hora)}/${sello(fecha, hora, durMin)}`,
    ctz: 'America/Santiago', location: lugar || '', details: detalle || ''
  });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
function icsEscapar(t) { return String(t || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
function archivoIcs({ uid, titulo, fecha, hora, durMin, lugar, detalle }) {
  const ahora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Reservia//Reservas//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@mireservia.cl`, `DTSTAMP:${ahora}`,
    `DTSTART;TZID=America/Santiago:${sello(fecha, hora)}`,
    `DTEND;TZID=America/Santiago:${sello(fecha, hora, durMin)}`,
    `SUMMARY:${icsEscapar(titulo)}`,
    lugar ? `LOCATION:${icsEscapar(lugar)}` : null,
    detalle ? `DESCRIPTION:${icsEscapar(detalle)}` : null,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscapar(titulo)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].filter(Boolean).join('\r\n');
}
const BOTON = 'display:inline-block;padding:13px 22px;border-radius:10px;background:linear-gradient(135deg,#7c6af7,#5b8def);color:#fff;text-decoration:none;font-size:14px;font-weight:700';
const BOTON2 = 'display:inline-block;padding:12px 20px;border-radius:10px;border:1px solid #888;color:#111;text-decoration:none;font-size:14px;font-weight:600';

function construirContenidoCliente({ nombreCliente, paraQuien, fecha, hora, servicio, profesional, direccion, linkMapa, linkCalendario, linkClub, linkWhatsapp, nombreNegocio, pendienteAbono }) {
  const quien = profesional ? bonito(profesional) : '';
  return `
    <p style="margin:0 0 6px;font-size:15px;color:#444">Hola ${esc(String(nombreCliente || '').split(' ')[0])},</p>
    <p style="margin:0 0 22px;font-size:20px;font-weight:700;color:#111;line-height:1.3">${pendienteAbono ? 'Tu hora está reservada' : 'Tu hora está confirmada'}${paraQuien ? ' para ' + esc(paraQuien) : ''}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;border-radius:12px;margin-bottom:22px">
      <tr><td style="padding:22px 22px 20px">
        <div style="font-size:14px;color:#666;margin-bottom:4px">${esc(fechaLarga(fecha))}</div>
        <div style="font-size:40px;font-weight:800;color:#111;line-height:1.05;letter-spacing:-0.5px">${esc(hora)} <span style="font-size:15px;font-weight:600;color:#666">hrs</span></div>
        <div style="font-size:15px;color:#333;margin-top:10px">${esc(servicio || 'Servicio')}${quien ? ' · con ' + esc(quien) : ''}</div>
        ${direccion ? `<div style="font-size:13px;color:#666;margin-top:12px;line-height:1.5">${esc(direccion)}</div>` : ''}
      </td></tr>
    </table>
    ${pendienteAbono ? `<p style="margin:0 0 18px;font-size:13px;color:#444;line-height:1.6">Para dejarla confirmada falta el abono. Si ya transferiste, ${esc(nombreNegocio)} lo confirma apenas lo revise.</p>` : ''}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:10px"><tr>
      <td style="padding:0 8px 10px 0"><a href="${esc(linkCalendario)}" style="${BOTON}">Agregar a mi calendario</a></td>
      ${linkMapa ? `<td style="padding:0 0 10px 0"><a href="${esc(linkMapa)}" style="${BOTON2}">Cómo llegar</a></td>` : ''}
    </tr></table>
    <p style="margin:0 0 24px;font-size:12px;color:#888;line-height:1.5">En iPhone o Outlook abre el archivo adjunto para agregarla a tu calendario.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #f4f4f7"><tr><td style="padding-top:18px">
      <div style="font-size:14px;font-weight:700;color:#111;margin-bottom:4px">¿Necesitas cambiar la hora?</div>
      ${linkClub
        ? `<div style="font-size:13px;color:#666;line-height:1.6;margin-bottom:12px">Puedes cambiarla tú mismo desde tu Club hasta 2 horas antes.</div>
           <a href="${esc(linkClub)}" style="${BOTON2}">Cambiar mi hora</a>`
        : `<div style="font-size:13px;color:#666;line-height:1.6;margin-bottom:12px">Escríbenos y la movemos a otro horario.</div>
           ${linkWhatsapp ? `<a href="${esc(linkWhatsapp)}" style="${BOTON2}">Escribir por WhatsApp</a>` : ''}`}
    </td></tr></table>
    <p style="margin:22px 0 0;font-size:13px;color:#888">¡Te esperamos en ${esc(nombreNegocio)}!</p>`;
}

// esRegistroPropio: la reserva la creó el propio profesional desde Mi Agenda,
// así que el correo no le está avisando nada que no sepa — es un comprobante
// para que le quede registro por fuera del panel.
function construirContenidoProfesional({ nombreProfesional, nombreCliente, whatsappCliente, fecha, hora, servicio, esRegistroPropio }) {
  const intro = esRegistroPropio
    ? 'Queda registro de la cita que acabas de agendar:'
    : 'Te agendaron una cita nueva:';
  return `
    <p style="margin:0 0 12px;font-size:16px;color:#111">Hola ${esc(nombreProfesional)} 👋</p>
    <p style="margin:0 0 20px;font-size:14px;color:#444;line-height:1.6">${intro}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;border-radius:8px;margin-bottom:20px">
      <tr><td style="padding:16px 20px;font-size:14px;color:#333;line-height:1.9">
        📅 <strong>${esc(fecha)}</strong> a las <strong>${esc(hora)}</strong> hrs<br>
        ✂️ ${esc(servicio || 'Servicio')}<br>
        👤 ${esc(nombreCliente || 'Cliente')}${whatsappCliente ? '<br>📱 ' + esc(whatsappCliente) : ''}
      </td></tr>
    </table>
    <p style="margin:0;font-size:12px;color:#999">Puedes ver el detalle completo en Mi Agenda.</p>`;
}

// Respaldo al dueño: solo se usa cuando el lado del negocio no se enteró por
// ningún otro canal. Lleva el motivo real para que el dueño pueda corregir la
// causa (un profesional sin correo cargado, un nombre que no matchea) y no solo
// enterarse de la reserva suelta.
function construirContenidoDueno({ barberoNombre, motivo, nombreCliente, whatsappCliente, fecha, hora, servicio }) {
  const explicacion = {
    sin_profesional_asignado: 'La reserva no tiene profesional asignado.',
    nombre_no_matchea: `La reserva figura a nombre de "${esc(barberoNombre)}", que no coincide con ningún profesional del equipo.`,
    ambiguo: `Hay más de un profesional que coincide con "${esc(barberoNombre)}", así que no se pudo determinar a cuál avisarle.`,
    inactivo: `El profesional "${esc(barberoNombre)}" está marcado como inactivo.`,
    sin_email: `El profesional "${esc(barberoNombre)}" no tiene correo cargado en su ficha.`,
    error_envio: `No se pudo entregar el correo al profesional "${esc(barberoNombre)}".`
  }[motivo] || 'No se pudo avisar al profesional.';

  return `
    <p style="margin:0 0 12px;font-size:16px;color:#111">Nueva reserva sin aviso al profesional</p>
    <p style="margin:0 0 20px;font-size:14px;color:#444;line-height:1.6">${explicacion}<br>Te la reenviamos para que no pase desapercibida.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;border-radius:8px;margin-bottom:20px">
      <tr><td style="padding:16px 20px;font-size:14px;color:#333;line-height:1.9">
        📅 <strong>${esc(fecha)}</strong> a las <strong>${esc(hora)}</strong> hrs<br>
        ✂️ ${esc(servicio || 'Servicio')}<br>
        👤 ${esc(nombreCliente || 'Cliente')}${whatsappCliente ? '<br>📱 ' + esc(whatsappCliente) : ''}
      </td></tr>
    </table>`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido' });
    return;
  }

  const { reservaId } = req.body || {};
  if (!reservaId) {
    res.status(400).json({ ok: false, error: 'Falta reservaId' });
    return;
  }

  try {
    const reservas = await supabaseGet(`reservas?id=eq.${encodeURIComponent(reservaId)}&select=*`);
    const reserva = reservas[0];
    if (!reserva) {
      res.status(404).json({ ok: false, error: 'Reserva no encontrada' });
      return;
    }

    const barberias = await negocioParaEmail(`id=eq.${encodeURIComponent(reserva.barberia_id)}`, 'id,nombre,email,logo_url,direccion,whatsapp');
    const barberia = barberias[0];
    const nombreNegocio = barberia?.nombre || 'tu negocio';
    // El logo va en los TRES correos de este endpoint, igual que en los otros
    // dos: un encabezado distinto por correo se ve como sistemas distintos.
    const logoNegocio = barberia?.logo_url;
    const fecha = reserva.fecha;
    const hora = (reserva.hora || '').slice(0, 5);

    // ── Correo al cliente ────────────────────────────────────────────
    const cliente = { sent: false, motivo: 'sin_email' };
    if (reserva.email_cliente) {
      try {
        const base = 'https://www.mireservia.cl';
        const profesionalNombre = reserva.barbero_nombre === SIN_ASIGNAR ? null : reserva.barbero_nombre;
        // Duración del servicio para el calendario (si no se encuentra, 45 min).
        let durMin = 45;
        try {
          const sv = await supabaseGet(`servicios?barberia_id=eq.${encodeURIComponent(reserva.barberia_id)}&select=nombre,duracion_min`);
          const m = (sv || []).find(x => normalizar(x.nombre) === normalizar(reserva.servicio));
          if (m && +m.duracion_min > 0) durMin = +m.duracion_min;
        } catch (e) { /* sin duración: queda la de respaldo */ }
        // Su Club, para que pueda cambiar la hora (se ubica por el WhatsApp).
        let linkClub = null;
        try {
          if (reserva.whatsapp_norm) {
            const cl = await supabaseGet(`clientes?barberia_id=eq.${encodeURIComponent(reserva.barberia_id)}&whatsapp_norm=eq.${encodeURIComponent(reserva.whatsapp_norm)}&titular_id=is.null&select=id&order=created_at.asc&limit=1`);
            if (cl && cl[0]) linkClub = `${base}/club.html?id=${encodeURIComponent(reserva.barberia_id)}&cliente=${encodeURIComponent(cl[0].id)}`;
          }
        } catch (e) { /* sin Club: se ofrece WhatsApp */ }
        const direccion = barberia?.direccion || '';
        const titulo = `${reserva.servicio || 'Hora'} en ${nombreNegocio}`;
        const detalle = [profesionalNombre ? 'Con ' + bonito(profesionalNombre) : '', linkClub ? 'Cambiar la hora: ' + linkClub : ''].filter(Boolean).join('\n');
        const wspDigitos = String(barberia?.whatsapp || '').replace(/\D/g, '');
        await enviarEmail({
          to: reserva.email_cliente,
          subject: `${fechaLarga(fecha)} a las ${hora} · ${nombreNegocio}`,
          html: emailShell({
            nombreNegocio,
            logoUrl: logoNegocio,
            negocio: barberia,
            contenidoHtml: construirContenidoCliente({
              nombreCliente: reserva.nombre_cliente,
              paraQuien: reserva.para_nombre || null,
              fecha,
              hora,
              servicio: reserva.servicio,
              profesional: profesionalNombre,
              direccion,
              linkMapa: direccion ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(direccion + (nombreNegocio ? ', ' + nombreNegocio : '')) : null,
              linkCalendario: linkCalendarioGoogle({ titulo, fecha, hora, durMin, lugar: direccion, detalle }),
              linkClub,
              linkWhatsapp: wspDigitos ? 'https://wa.me/' + wspDigitos : null,
              nombreNegocio,
              pendienteAbono: reserva.estado === 'Pendiente de abono'
            })
          }),
          attachments: [{
            filename: 'reserva.ics',
            content: Buffer.from(archivoIcs({ uid: reserva.id, titulo, fecha, hora, durMin, lugar: direccion, detalle })).toString('base64')
          }]
        });
        cliente.sent = true;
        cliente.motivo = 'ok';
      } catch (e) {
        cliente.motivo = 'error_envio';
        cliente.error = e.message;
      }
    }

    // ── Correo al profesional ────────────────────────────────────────
    // El origen se lee de reservas.fuente (lo escriben las RPC server-side),
    // nunca de un parámetro del navegador.
    const esRegistroPropio = reserva.fuente === 'Mi Agenda';
    const profesional = { sent: false, motivo: null };

    // Sin filtrar por activo en la query: se trae el equipo del negocio y el
    // filtro lo hace resolverProfesional(), que así puede distinguir "está
    // inactivo" de "no existe" y devolver un motivo útil.
    const barberosDelNegocio = await supabaseGet(
      `barberos?barberia_id=eq.${encodeURIComponent(reserva.barberia_id)}&select=nombre,email,activo`
    );
    const resuelto = resolverProfesional(barberosDelNegocio, reserva.barbero_nombre);
    profesional.motivo = resuelto.motivo;

    if (resuelto.motivo === 'ok') {
      try {
        await enviarEmail({
          to: resuelto.profesional.email,
          subject: esRegistroPropio
            ? `Registro de cita creada — ${nombreNegocio}`
            : `Te agendaron una cita en ${nombreNegocio}`,
          html: emailShell({
            nombreNegocio,
            logoUrl: logoNegocio,
            negocio: barberia,
            contenidoHtml: construirContenidoProfesional({
              nombreProfesional: resuelto.profesional.nombre,
              nombreCliente: reserva.nombre_cliente,
              whatsappCliente: reserva.whatsapp_cliente,
              fecha,
              hora,
              servicio: reserva.servicio,
              esRegistroPropio
            })
          })
        });
        profesional.sent = true;
      } catch (e) {
        profesional.motivo = 'error_envio';
        profesional.error = e.message;
      }
    }

    // ── Respaldo al dueño ────────────────────────────────────────────
    // Solo si el lado del NEGOCIO se quedó sin enterarse. El correo al cliente
    // no cuenta para esto: el cliente ya sabía que reservó.
    //
    // Se excluye a propósito el caso Mi Agenda: ahí la reserva la creó el propio
    // profesional, así que ya está enterado por definición y su correo era un
    // comprobante. Molestar al dueño porque falló un comprobante sería ruido.
    const dueno = { sent: false, motivo: 'no_corresponde' };
    const mismoDestinatarioQueProfesional =
      resuelto.profesional?.email &&
      normalizar(resuelto.profesional.email) === normalizar(barberia?.email);

    if (!profesional.sent && !esRegistroPropio && barberia?.email && !mismoDestinatarioQueProfesional) {
      try {
        await enviarEmail({
          to: barberia.email,
          subject: `Nueva reserva sin avisar en ${nombreNegocio}`,
          html: emailShell({
            nombreNegocio,
            logoUrl: logoNegocio,
            negocio: barberia,
            contenidoHtml: construirContenidoDueno({
              barberoNombre: reserva.barbero_nombre,
              motivo: profesional.motivo,
              nombreCliente: reserva.nombre_cliente,
              whatsappCliente: reserva.whatsapp_cliente,
              fecha,
              hora,
              servicio: reserva.servicio
            })
          })
        });
        dueno.sent = true;
        dueno.motivo = 'ok';
      } catch (e) {
        dueno.motivo = 'error_envio';
        dueno.error = e.message;
      }
    }

    res.status(200).json({ ok: true, cliente, profesional, dueno });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message || 'Error interno' });
  }
};

// Los helpers de arriba los reutiliza api/avisar-modificacion-reserva.js.
module.exports.resolverProfesional = resolverProfesional;
module.exports.esc = esc;
module.exports.normalizar = normalizar;
module.exports.construirContenidoCliente = construirContenidoCliente;
module.exports.archivoIcs = archivoIcs;
module.exports.linkCalendarioGoogle = linkCalendarioGoogle;
module.exports.fechaLarga = fechaLarga;
