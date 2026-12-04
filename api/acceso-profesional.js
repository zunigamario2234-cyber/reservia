// Vercel Serverless Function: POST /api/acceso-profesional
//
// El dueño le reenvía el acceso a Mi Agenda a un profesional que ya tiene
// cuenta (se le olvidó la contraseña, borró la app, cambió de celular...).
//   body: { barberoId }   · Authorization: Bearer <JWT del dueño>
//
// Genera un enlace de un solo uso para que el profesional elija una contraseña
// nueva y entre (Supabase "recovery"), se lo manda por correo y lo devuelve
// para enviarlo también por WhatsApp. El enlace no lleva la contraseña: la
// elige él. Usa el token_hash con verifyOtp en mi-agenda.html (?acceso=...),
// así no depende de las URL de redirección configuradas en Supabase.

const { SUPABASE_URL, supabaseGet, enviarEmail, emailShell, escaparHtml, negocioParaEmail } = require('./_lib/resend');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Falla extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function dueno(req) {
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const jwt = /^Bearer\s+(.+)$/i.exec(h);
  if (!jwt) throw new Falla(401, 'Inicia sesión de nuevo.');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Falla(500, 'El servidor no está configurado.');
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${jwt[1]}` } });
  if (!r.ok) throw new Falla(401, 'Inicia sesión de nuevo.');
  const u = await r.json();
  if (!u || !UUID.test(String(u.id || ''))) throw new Falla(401, 'Inicia sesión de nuevo.');
  const p = (await supabaseGet(`perfiles?id=eq.${u.id}&select=barberia_id,rol`))[0];
  if (!p || p.rol !== 'dueno' || !p.barberia_id) throw new Falla(403, 'Solo el dueño puede reenviar accesos.');
  return { barberia_id: p.barberia_id };
}

function base(req) {
  const host = (req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || 'mireservia.cl';
  const proto = (req.headers && req.headers['x-forwarded-proto']) || 'https';
  return `${proto}://${host}`;
}

// Administración (admin.html): "¿Olvidaste tu contraseña?". Sin sesión: solo
// recibe el correo. Si es de un superadmin, le manda un enlace de un solo uso a
// admin.html?acceso=...; si no, no hace nada. La respuesta es siempre la misma,
// así nadie puede averiguar qué correos son de administrador.
async function accesoAdmin(req, res, body) {
  const email = String(body.email || '').trim().toLowerCase();
  const respuesta = () => res.status(200).json({ ok: true });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return respuesta();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return respuesta();
  try {
    const rg = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'recovery', email }) });
    const gen = await rg.json().catch(() => ({}));
    const hash = gen.hashed_token || (gen.properties && gen.properties.hashed_token);
    const uid = gen.id || (gen.user && gen.user.id);
    if (!rg.ok || !hash || !UUID.test(String(uid || ''))) return respuesta();
    const esAdmin = (await supabaseGet(`superadmins?user_id=eq.${uid}&select=user_id`)).length > 0;
    if (!esAdmin) return respuesta();
    const link = `${base(req)}/admin.html?acceso=${encodeURIComponent(hash)}`;
    await enviarEmail({
      to: email,
      subject: 'Tu acceso a la administración de Reservia',
      html: emailShell({ nombreNegocio: 'Reservia', contenidoHtml: `
        <p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#111">Elige tu contraseña</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#444">Pediste entrar a la administración de Reservia. Toca el botón, elige una contraseña nueva y entras directo.</p>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#1d211c;border-radius:8px">
          <a href="${link}" style="display:inline-block;padding:13px 28px;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Elegir contraseña</a></td></tr></table>
        <p style="margin:16px 0 0;font-size:12px;color:#888;line-height:1.6">El botón sirve una sola vez y vence en unas horas. Si no lo pediste, ignora este correo.</p>` })
    });
  } catch (e) { console.error('acceso-admin', e.message); }
  return respuesta();
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método no permitido' }); return; }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (body.admin === true) { await accesoAdmin(req, res, body); return; }
    const u = await dueno(req);
    if (!UUID.test(String(body.barberoId || ''))) throw new Falla(400, 'Datos inválidos.');
    const b = (await supabaseGet(`barberos?id=eq.${body.barberoId}&barberia_id=eq.${u.barberia_id}&select=nombre,email,auth_user_id,activo`))[0];
    if (!b) throw new Falla(404, 'Profesional no encontrado.');
    if (!b.auth_user_id) throw new Falla(409, 'Todavía no tiene cuenta: créasela primero.');
    // El correo de la cuenta es el de auth (puede diferir del anotado en la ficha).
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const ru = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${b.auth_user_id}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!ru.ok) throw new Falla(404, 'No encontramos su cuenta.');
    const email = (await ru.json()).email;
    if (!email) throw new Falla(409, 'Su cuenta no tiene correo.');
    const rg = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'recovery', email }) });
    const gen = await rg.json().catch(() => ({}));
    const hash = gen.hashed_token || (gen.properties && gen.properties.hashed_token);
    if (!rg.ok || !hash) throw new Falla(502, 'No pudimos generar el acceso. Intenta de nuevo.');
    const link = `${base(req)}/mi-agenda.html?acceso=${encodeURIComponent(hash)}`;

    const n = (await negocioParaEmail(`id=eq.${u.barberia_id}`, 'nombre,email,logo_url'))[0] || { nombre: 'Reservia' };
    let correo = false;
    try {
      const e = escaparHtml;
      await enviarEmail({
        to: email,
        subject: `Tu acceso a Mi Agenda — ${n.nombre}`,
        html: emailShell({ nombreNegocio: n.nombre, logoUrl: n.logo_url, negocio: n, contenidoHtml: `
          <p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#111">Hola ${e(b.nombre)} 👋</p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#444">${e(n.nombre)} te reenvió el acceso a Mi Agenda. Toca el botón, elige una contraseña nueva y entras directo a tu agenda.</p>
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#6f5cf0;border-radius:8px">
            <a href="${link}" style="display:inline-block;padding:13px 28px;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Entrar a Mi Agenda</a></td></tr></table>
          <p style="margin:16px 0 0;font-size:12px;color:#888;line-height:1.6">El botón sirve una sola vez y vence en unas horas. Si no funciona, pídele al dueño uno nuevo. Tu correo para entrar es ${e(email)}.</p>` })
      });
      correo = true;
    } catch (e) { console.error('acceso-profesional correo', e.message); }
    res.status(200).json({ ok: true, link, email, correo });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.status ? e.message : 'No pudimos reenviar el acceso.' });
    if (!e.status) console.error('acceso-profesional', e);
  }
};
