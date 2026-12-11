// Vercel Serverless Function: POST /api/gift-card
//
// Correos de las gift cards compradas online (ver migration_gift_online.sql).
//   · { accion: 'aviso', id, token }  → público. El cliente subió el
//     comprobante: se le avisa al dueño por correo que hay una compra por
//     confirmar. Solo si la gift card está "Por confirmar".
//   · { accion: 'enviar', id }        → solo el dueño (JWT). La gift card ya
//     está Activa: se manda a quien compró y, si dejó su correo, a quien la
//     recibe, con el link a regalo.html donde se abre el sobre. Sirve también
//     para reenviar, y para gift cards creadas en el panel (les crea el link).

const crypto = require('crypto');
const { SUPABASE_URL, supabaseGet, supabasePatch, enviarEmail, emailShell, escaparHtml, negocioParaEmail } = require('./_lib/resend');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Falla extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const money = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');
const CAMPOS = 'id,barberia_id,codigo,servicio,valor,estado,para_nombre,de_nombre,mensaje,vence,token,diseno,comprador_correo,para_correo,comprador_whatsapp,para_whatsapp,origen';

async function usuario(req) {
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const jwt = /^Bearer\s+(.+)$/i.exec(h);
  if (!jwt) throw new Falla(401, 'Inicia sesión de nuevo.');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Falla(500, 'El servidor no está configurado.');
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${jwt[1]}` } });
  if (!r.ok) throw new Falla(401, 'Inicia sesión de nuevo.');
  const u = await r.json();
  if (!u || !UUID.test(String(u.id || ''))) throw new Falla(401, 'Inicia sesión de nuevo.');
  const p = await supabaseGet(`perfiles?id=eq.${u.id}&select=barberia_id,rol`);
  if (!p[0] || !p[0].barberia_id) throw new Falla(403, 'Tu cuenta no tiene un negocio asociado.');
  return { id: u.id, barberia_id: p[0].barberia_id, rol: p[0].rol };
}

function base(req) {
  const host = (req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || 'mireservia.cl';
  const proto = (req.headers && req.headers['x-forwarded-proto']) || 'https';
  return `${proto}://${host}`;
}

function fechaLarga(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const M = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  return `${d} de ${M[m - 1]} de ${y}`;
}

function correoRegalo({ g, negocio, link, paraQuien }) {
  const e = escaparHtml;
  const saludo = paraQuien === 'recibe'
    ? `<strong>${e(g.de_nombre)}</strong> te regaló una gift card en <strong>${e(negocio.nombre)}</strong>.`
    : `Tu gift card para <strong>${e(g.para_nombre)}</strong> ya está lista. Puedes reenviarle este correo o mandarle el link por WhatsApp.`;
  return `
    <p style="margin:0 0 6px;font-size:22px;font-weight:700;color:#111">🎁 ${paraQuien === 'recibe' ? `Hola ${e(g.para_nombre)}` : 'Gift card confirmada'}</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#444">${saludo}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;border-radius:10px;margin:0 0 20px">
      <tr><td style="padding:16px 18px;font-size:14px;color:#444;line-height:1.7">
        <strong style="font-size:17px;color:#111">${e(g.servicio)}</strong><br>
        De: ${e(g.de_nombre)} · Para: ${e(g.para_nombre)}<br>
        ${g.mensaje ? `<em>“${e(g.mensaje)}”</em><br>` : ''}
        Código: <strong style="letter-spacing:1px">${e(g.codigo)}</strong>${g.vence ? `<br>Válida hasta el ${e(fechaLarga(g.vence))}` : ''}
      </td></tr></table>
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#6f5cf0;border-radius:8px">
      <a href="${link}" style="display:inline-block;padding:13px 30px;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Abrir el regalo</a>
    </td></tr></table>
    <p style="margin:18px 0 0;font-size:13px;color:#666;line-height:1.6">Para usarla, reserva tu hora y muestra el código al pagar.</p>
    <p style="margin:14px 0 0;font-size:12px;color:#999">Si el botón no funciona, copia este link: ${link}</p>`;
}

async function aviso(body) {
  if (!UUID.test(String(body.id || '')) || !UUID.test(String(body.token || ''))) throw new Falla(400, 'Datos inválidos.');
  const g = (await supabaseGet(`gift_cards?id=eq.${body.id}&token=eq.${body.token}&select=${CAMPOS}`))[0];
  if (!g) throw new Falla(404, 'Compra no encontrada.');
  if (g.estado !== 'Por confirmar') return { ok: true, avisado: false };
  await pushDueno(g);
  const n = (await negocioParaEmail(`id=eq.${g.barberia_id}`, 'nombre,email,email_contacto,logo_url'))[0];
  const para = n && (n.email || n.email_contacto);
  if (!para) return { ok: true, avisado: false };
  const e = escaparHtml;
  await enviarEmail({
    to: para,
    subject: `Gift card por confirmar: ${g.servicio} (${money(g.valor)})`,
    html: emailShell({ nombreNegocio: n.nombre, logoUrl: n.logo_url, negocio: n, contenidoHtml: `
      <p style="margin:0 0 12px;font-size:18px;font-weight:700;color:#111">Compraron una gift card 🎁</p>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#444"><strong>${e(g.de_nombre)}</strong> compró <strong>${e(g.servicio)}</strong> por <strong>${money(g.valor)}</strong> para ${e(g.para_nombre)} y subió el comprobante de la transferencia.</p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#444">Revisa en tu banco que llegó la plata y confírmala en Reservia → <strong>Gift cards</strong>. Al confirmar se le envía la gift card.</p>` })
  });
  return { ok: true, avisado: true };
}

// Aviso al celular del dueño (y recepción) — los mismos equipos que reciben
// "Nueva reserva" y "Abono por confirmar". Nunca frena el correo: si algo
// falla, se anota y sigue.
async function pushDueno(g) {
  try {
    const neg = (await supabaseGet(`barberias?id=eq.${g.barberia_id}&select=nombre,logo_url,funciones_off`))[0] || {};
    if (Array.isArray(neg.funciones_off) && neg.funciones_off.includes('push')) return 0;
    const subs = await supabaseGet(`push_suscripciones?barberia_id=eq.${g.barberia_id}&barbero_id=is.null&select=id,endpoint,p256dh,auth`);
    if (!subs.length) return 0;
    const cfg = await supabaseGet('push_config?select=clave,valor');
    const pub = (cfg.find(c => c.clave === 'vapid_public') || {}).valor;
    const priv = (cfg.find(c => c.clave === 'vapid_private') || {}).valor;
    if (!pub || !priv) return 0;
    const webpush = require('web-push');
    webpush.setVapidDetails('mailto:soporte@mireservia.cl', pub, priv);
    const payload = JSON.stringify({
      title: (neg.nombre ? neg.nombre + ' · ' : '') + 'Gift card por confirmar',
      body: `${g.de_nombre || 'Un cliente'} compró ${g.servicio} (${money(g.valor)}). Revisa la transferencia y confírmala.`,
      tag: 'gift-' + g.id, url: '/app.html#gift',
      icon: /^https:\/\//.test(neg.logo_url || '') ? neg.logo_url : undefined
    });
    let n = 0;
    await Promise.all(subs.map(async s => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high' }); n++; }
      catch (e) { console.error('push gift', e && e.statusCode); }
    }));
    return n;
  } catch (e) { console.error('push gift', e && e.message); return 0; }
}

async function enviar(req, body) {
  const u = await usuario(req);
  if (u.rol !== 'dueno') throw new Falla(403, 'Solo el dueño puede enviar gift cards.');
  if (!UUID.test(String(body.id || ''))) throw new Falla(400, 'Datos inválidos.');
  let g = (await supabaseGet(`gift_cards?id=eq.${body.id}&barberia_id=eq.${u.barberia_id}&select=${CAMPOS}`))[0];
  if (!g) throw new Falla(404, 'Gift card no encontrada.');
  if (g.estado !== 'Activa') throw new Falla(409, 'Solo se envían gift cards activas (pagadas y sin canjear).');
  if (!g.token) { const t = crypto.randomUUID(); await supabasePatch(`gift_cards?id=eq.${g.id}`, { token: t }); g = { ...g, token: t }; }
  const n = (await negocioParaEmail(`id=eq.${g.barberia_id}`, 'nombre,email,email_contacto,logo_url'))[0] || { nombre: 'Reservia' };
  const link = `${base(req)}/regalo.html?g=${g.id}&t=${g.token}`;
  const correoNegocio = n.email_contacto || n.email || undefined;
  // canal 'link': solo se asegura el link (para mandarlo por WhatsApp), sin correos.
  // correo: el dueño eligió a qué correo mandarla (p. ej. una gift card creada en
  // el panel, que no trae correos).
  const destinos = [];
  const otro = String(body.correo || '').trim().toLowerCase();
  if (body.canal === 'link') { /* sin correos */ }
  else if (otro) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(otro) || otro.length > 120) throw new Falla(400, 'Ese correo no es válido.');
    destinos.push([otro, otro === g.comprador_correo ? 'compra' : 'recibe']);
    if (!g.para_correo && otro !== g.comprador_correo) await supabasePatch(`gift_cards?id=eq.${g.id}`, { para_correo: otro });
  } else {
    if (g.para_correo) destinos.push([g.para_correo, 'recibe']);
    if (g.comprador_correo && g.comprador_correo !== g.para_correo) destinos.push([g.comprador_correo, 'compra']);
  }
  for (const [to, quien] of destinos) {
    await enviarEmail({
      to, replyTo: correoNegocio,
      subject: quien === 'recibe' ? `${g.de_nombre} te regaló una gift card 🎁` : `Tu gift card para ${g.para_nombre} está lista 🎁`,
      html: emailShell({ nombreNegocio: n.nombre, logoUrl: n.logo_url, negocio: n, contenidoHtml: correoRegalo({ g, negocio: n, link, paraQuien: quien }) })
    });
  }
  await supabasePatch(`gift_cards?id=eq.${g.id}`, { enviada_at: new Date().toISOString() });
  return { ok: true, link, enviados: destinos.length };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método no permitido' }); return; }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (body.accion === 'aviso') return res.status(200).json(await aviso(body));
    if (body.accion === 'enviar') return res.status(200).json(await enviar(req, body));
    res.status(400).json({ ok: false, error: 'Acción desconocida' });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : 'No pudimos completar la acción. Intenta de nuevo.' });
    if (!e.status) console.error('gift-card', e);
  }
};

module.exports._correoRegalo = correoRegalo;
