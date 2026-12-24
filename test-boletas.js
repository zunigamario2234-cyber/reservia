// Boletas electrónicas: reparto, endpoint /api/boletas y proveedores, con
// Supabase, Resend, Emisso y Boleteados simulados. Correr: node test-boletas.js
process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.RESEND_API_KEY = 're_test'; process.env.EMISSO_API_KEY = 'connect_sk_test';
process.env.BOLETEADOS_URL = 'https://api.boleteados.test'; process.env.BOLETEADOS_API_KEY = 'bol_test';
process.env.BOLETEADOS_WEBHOOK_SECRET = 'whsec_test'; process.env.BOLETAS_CRON_SECRET = 'cron_test';
process.env.BOLETAS_BOVEDA_KEY = 'llave-de-prueba-de-la-boveda-0123456789';
const crypto = require('crypto');
const { repartir, parteProfesional, medioPago } = require('./api/_lib/boletas/reparto');
const handler = require('./api/boletas.js');

const res = []; const ok = (n, c, d) => res.push((c ? 'OK    ' : 'FALLO ') + n + (c ? '' : '  -> ' + JSON.stringify(d)));

// ── 1. Reparto (puro) ────────────────────────────────────────────────────────
const NEG = { boletas_modo: 'una', boletas_tipo_dte: 39, boletas_emisor_ref: 'conn_local', modo_comision: 'total', iva_pct: 19 };
const BARB = [{ id: 'm1', nombre: 'Mario', boletas_emisor_ref: 'conn_mario', boletas_tipo_dte: null }, { id: 'f1', nombre: 'Felipe', boletas_emisor_ref: null }];
const V1 = { id: 'v1', valor: 15000, comision_monto: 9000, barbero_id: 'm1', servicio: 'Corte y barba', metodo_pago: 'Débito', estado: 'Atendida' };
let r = repartir({ origen: { tipo: 'cobro', id: 'c1' }, negocio: NEG, barberos: BARB, visitas: [V1], productos: [] });
ok('A: una sola boleta del local por el total', r.length === 1 && r[0].emisor === 'local' && r[0].monto_total === 15000 && r[0].emisor_ref === 'conn_local', r);
ok('A: medio de pago débito = PAGO_ELECTRONICO', r[0].medio_pago === 'PAGO_ELECTRONICO', r[0]);
r = repartir({ origen: { tipo: 'cobro', id: 'c1' }, negocio: { ...NEG, boletas_modo: 'dos' }, barberos: BARB, visitas: [V1], productos: [{ valor: 8000 }] });
const loc = r.find(x => x.emisor === 'local'), pro = r.find(x => x.emisor === 'profesional');
ok('B: barbero $9.000 y local $6.000 + producto $8.000', pro && pro.monto_total === 9000 && loc && loc.monto_total === 14000, r);
ok('B: las llaves distinguen emisor', pro.llave === 'cobro:c1|profesional|m1|39' && loc.llave === 'cobro:c1|local|-|39', r);
r = repartir({ origen: { tipo: 'cobro', id: 'c2' }, negocio: { ...NEG, boletas_modo: 'dos' }, barberos: BARB, visitas: [{ ...V1, barbero_id: 'f1' }], productos: [] });
ok('B: profesional sin emisor → su parte va al local', r.length === 1 && r[0].emisor === 'local' && r[0].monto_total === 15000, r);
ok('Comisión sobre neto se lleva a bruto', parteProfesional({ valor: 11900, comision_monto: 5000 }, { modo_comision: 'neto_iva', iva_pct: 19 }) === 5950);
ok('La parte del profesional nunca supera lo cobrado', parteProfesional({ valor: 1000, comision_monto: 5000 }, { modo_comision: 'total' }) === 1000);
r = repartir({ origen: { tipo: 'cobro', id: 'c3' }, negocio: { ...NEG, boletas_modo: 'dos' }, barberos: BARB, visitas: [{ ...V1, comision_monto: 15000 }], productos: [] });
ok('B: si el local no tiene monto, no se emite boleta del local', r.length === 1 && r[0].emisor === 'profesional', r);
r = repartir({ origen: { tipo: 'cobro', id: 'c4' }, negocio: NEG, barberos: BARB, visitas: [{ ...V1, estado: 'Cancelada' }], productos: [] });
ok('Visitas canceladas no generan boleta', r.length === 0, r);
ok('Medios de pago', medioPago('Efectivo') === 'EFECTIVO' && medioPago('Transferencia') === 'TRANSFERENCIA' && medioPago('Gift card') === 'OTRO');

// ── 2. Endpoint con todo simulado ────────────────────────────────────────────
const U_DUENO = 'aaaaaaaa-0000-4000-8000-000000000001', U_PROF = 'aaaaaaaa-0000-4000-8000-000000000002';
const B1 = 'bbbbbbbb-0000-4000-8000-000000000001', B2 = 'bbbbbbbb-0000-4000-8000-000000000002';
const COBRO = 'cccccccc-0000-4000-8000-000000000001', COBRO_B2 = 'cccccccc-0000-4000-8000-000000000002';
const M = 'dddddddd-0000-4000-8000-000000000001', CLI = 'eeeeeeee-0000-4000-8000-000000000001';
const PERFIL = { [U_DUENO]: { barberia_id: B1, rol: 'dueno' }, [U_PROF]: { barberia_id: B1, rol: 'profesional' } };
let DB, LOG;
function reset(neg) {
  LOG = { correos: [], emisso: [], boleteados: [] };
  DB = {
    barberias: [{ id: B1, nombre: 'Essentials Studio', boletas_proveedor: 'simulado', boletas_modo: 'dos', boletas_tipo_dte: 39, boletas_emisor_ref: 'conn_local', boletas_enviar_correo: true, modo_comision: 'total', iva_pct: 19, ...(neg || {}) }],
    barberos: [{ id: M, barberia_id: B1, nombre: 'Mario Zúñiga', boletas_emisor_ref: 'conn_mario', boletas_tipo_dte: null, auth_user_id: U_PROF, puede_procesar_pagos: false }],
    visitas: [
      { id: 'ffffffff-0000-4000-8000-000000000001', cobro_id: COBRO, barberia_id: B1, valor: 15000, comision_monto: 9000, barbero_id: M, servicio: 'Corte y barba', metodo_pago: 'Efectivo', cliente_id: CLI, estado: 'Atendida', fecha: '2026-11-20' },
      { id: 'ffffffff-0000-4000-8000-000000000002', cobro_id: COBRO_B2, barberia_id: B2, valor: 5000, comision_monto: 0, barbero_id: null, servicio: 'Otro', metodo_pago: 'Efectivo', estado: 'Atendida', fecha: '2026-11-20' }
    ],
    cobro_productos: [],
    clientes: [{ id: CLI, barberia_id: B1, nombre: 'Juan', apellido: 'Pérez', email: 'juan@correo.cl' }],
    boletas: [],
    sii_credenciales: []
  };
}
const json = (o, st = 200) => ({ ok: st < 400, status: st, json: async () => o, text: async () => JSON.stringify(o) });
function coincide(row, q) {
  for (const [k, v] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    const cell = row[k];
    if (op === 'eq' && String(cell) !== decodeURIComponent(val)) return false;
    if (op === 'in' && !val.replace(/^\(|\)$/g, '').split(',').includes(String(cell))) return false;
    if (op === 'lte' && !(String(cell) <= val)) return false;
    if (op === 'lt' && !(String(cell) < val)) return false;
  }
  return true;
}
let EMISSO_FALLA_RED = false, BOLETEADOS_ESTADO = 'aceptada';
global.fetch = async (url, opt = {}) => {
  const m = (opt.method || 'GET').toUpperCase(); const body = opt.body ? JSON.parse(opt.body) : null; const h = opt.headers || {};
  if (url.includes('/auth/v1/user')) { const t = (h.Authorization || '').replace('Bearer ', ''); return PERFIL[t] ? json({ id: t }) : json({}, 401); }
  if (url.startsWith('https://api.resend.com')) { LOG.correos.push(body); return json({ id: 'em_1' }); }
  if (url.startsWith('https://connect.emisso.ai')) {
    LOG.emisso.push({ url, h, body });
    if (url.includes('previsualizar')) return json({ data: { previewRef: 'pref_' + LOG.emisso.length } });
    if (EMISSO_FALLA_RED) { EMISSO_FALLA_RED = false; throw new Error('socket hang up'); }
    return json({ data: { resultado: { estado: 'emitida', tipoDte: '39', folio: '1287', pdfUrl: 'https://eboleta.s3.amazonaws.com/prod/pdf/x.pdf' } } });
  }
  if (url.startsWith('https://api.boleteados.test')) {
    LOG.boleteados.push({ url, h, body });
    return json({ id: 'bol_' + LOG.boleteados.length, estado: BOLETEADOS_ESTADO, folio: BOLETEADOS_ESTADO === 'aceptada' ? '501' : null }, 201);
  }
  if (url.includes('/rest/v1/')) {
    const p = url.split('/rest/v1/')[1]; const tabla = p.split('?')[0]; const q = new URLSearchParams(p.split('?')[1] || '');
    if (tabla === 'perfiles') { const id = q.get('id').replace('eq.', ''); return json(PERFIL[id] ? [PERFIL[id]] : []); }
    const t = DB[tabla] || [];
    if (m === 'GET') { let out = t.filter(x => coincide(x, q)); if (q.get('limit')) out = out.slice(0, Number(q.get('limit'))); return json(out.map(x => ({ ...x }))); }
    if (m === 'POST') {
      for (const f of (Array.isArray(body) ? body : [body])) {
        if (tabla === 'boletas' && t.some(x => x.barberia_id === f.barberia_id && x.llave === f.llave)) continue;
        t.push({ id: crypto.randomUUID(), idem_key: crypto.randomUUID(), estado: 'pendiente', intentos: 0, proximo_intento: new Date(0).toISOString(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), correo_enviado_at: null, folio: null, pdf_url: null, proveedor_ref: null, error: null, ...f });
      }
      return json([], 201);
    }
    if (m === 'DELETE') { DB[tabla] = t.filter(x => !coincide(x, q)); return json([], 204); }
    if (m === 'PATCH') { const hits = t.filter(x => coincide(x, q)); hits.forEach(x => Object.assign(x, body)); return json(hits.map(x => ({ ...x }))); }
  }
  throw new Error('fetch no simulado: ' + url);
};
async function llamar(body, user, headers) {
  let status = 0, out = null;
  const rq = { method: 'POST', body, headers: { ...(user ? { authorization: 'Bearer ' + user } : {}), ...(headers || {}) } };
  await handler(rq, { setHeader() {}, status(s) { status = s; return { json(o) { out = o; } }; } });
  return { status, ...out };
}

(async () => {
  // Simulado, camino B
  reset();
  let a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Emitir: responde ok con 2 boletas', a.status === 200 && a.boletas.length === 2, a);
  ok('Emitir: ambas emitidas con folio', a.boletas.every(b => b.estado === 'emitida' && /^SIM-/.test(b.folio)), a.boletas);
  ok('Emitir: montos $6.000 local y $9.000 barbero', a.boletas.find(b => b.emisor === 'local').monto_total === 6000 && a.boletas.find(b => b.emisor === 'profesional').monto_total === 9000, a.boletas);
  ok('Correo al cliente: uno solo, con las 2 boletas', LOG.correos.length === 1 && LOG.correos[0].to[0] === 'juan@correo.cl' && /Tus boletas/.test(LOG.correos[0].subject), LOG.correos);
  ok('Correo con la identidad del negocio, sin explicar el reparto y Reservia solo al pie', /Comprobante de tu atención/.test(LOG.correos[0].html) && !/¿Por qué|recibe|independiente/.test(LOG.correos[0].html) && /Total pagado/.test(LOG.correos[0].html) && /Agenda y boletas con Reservia/.test(LOG.correos[0].html), LOG.correos[0].html.slice(0, 300));
  const folios = a.boletas.map(b => b.folio).join();
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Mismo cobro otra vez: no crea boletas nuevas', DB.boletas.length === 2 && a.boletas.length === 2, DB.boletas.length);
  ok('Mismo cobro otra vez: mismos folios, sin segundo correo', a.boletas.map(b => b.folio).join() === folios && LOG.correos.length === 1, LOG.correos.length);

  // Permisos y aislamiento
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_PROF);
  ok('Profesional sin permiso de cobro: 403', a.status === 403, a);
  a = await llamar({ accion: 'emitir', cobroId: COBRO_B2 }, U_DUENO);
  ok('Cobro de otro negocio: 404', a.status === 404, a);
  a = await llamar({ accion: 'emitir', cobroId: COBRO });
  ok('Sin sesión: 401', a.status === 401, a);
  reset({ boletas_proveedor: 'ninguno' });
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Proveedor "ninguno": no emite nada', a.status === 200 && a.omitido === true && DB.boletas.length === 0, a);

  // Emisso
  reset({ boletas_proveedor: 'emisso', boletas_modo: 'una' });
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  const em = LOG.emisso.find(x => x.url.includes('sii.boleta.emitir'));
  ok('Emisso: vista previa con total y tipo', LOG.emisso[0].body.input.candidato.montoTotal === 15000 && LOG.emisso[0].body.input.candidato.tipoDte === '39', LOG.emisso[0]);
  ok('Emisso: conexión del local y Idempotency-Key = idem_key', em.h['X-Connect-Connection'] === 'conn_local' && em.h['Idempotency-Key'] === DB.boletas[0].idem_key, em.h);
  ok('Emisso: queda emitida con folio y PDF', a.boletas[0].estado === 'emitida' && a.boletas[0].folio === '1287' && /^https:/.test(a.boletas[0].pdf_url), a.boletas);
  reset({ boletas_proveedor: 'emisso', boletas_modo: 'una' });
  EMISSO_FALLA_RED = true;
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Emisso: red cortada al emitir → desconocido (no se sabe si salió)', a.status === 200 && a.boletas[0].estado === 'desconocido', a.boletas);
  ok('El cobro no se bloquea: respondió igual y sin correo', LOG.correos.length === 0);
  const key1 = DB.boletas[0].idem_key; DB.boletas[0].proximo_intento = new Date(0).toISOString();
  a = await llamar({ accion: 'reintentar' }, U_DUENO);
  const emitidos = LOG.emisso.filter(x => x.url.includes('sii.boleta.emitir'));
  ok('Reintento: misma Idempotency-Key, no una nueva', emitidos.length === 2 && emitidos.every(x => x.h['Idempotency-Key'] === key1), emitidos.map(x => x.h['Idempotency-Key']));
  ok('Reintento: queda emitida y sale el correo', DB.boletas[0].estado === 'emitida' && LOG.correos.length === 1, DB.boletas[0]);
  a = await llamar({ accion: 'reintentar' }, U_PROF);
  ok('Reintentar: profesional no puede', a.status === 403, a);

  // Boleteados (asíncrono + webhook)
  reset({ boletas_proveedor: 'boleteados', boletas_modo: 'una' });
  BOLETEADOS_ESTADO = 'en_cola';
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Boleteados: en cola → en_proceso', a.boletas[0].estado === 'en_proceso' && DB.boletas[0].proveedor_ref === 'bol_1', a.boletas);
  ok('Boleteados: manda emisor, referencia y no pide que ellos envíen correo', LOG.boleteados[0].body.emisor_id === 'conn_local' && LOG.boleteados[0].body.enviar_correo === false && LOG.boleteados[0].h['Idempotency-Key'] === DB.boletas[0].idem_key, LOG.boleteados[0]);
  const cuerpo = { accion: 'webhook', id: 'bol_1', estado: 'aceptada', folio: '777', pdf_url: 'https://boleteados.cl/pdf/777' };
  const t = Math.floor(Date.now() / 1000);
  const firma = crypto.createHmac('sha256', 'whsec_test').update(`${t}.bol_1.aceptada.777`).digest('hex');
  a = await llamar(cuerpo, null, { 'x-boleteados-firma': 'firma-falsa' });
  ok('Webhook con firma inválida: 401 y no cambia nada', a.status === 401 && DB.boletas[0].estado === 'en_proceso', a);
  a = await llamar(cuerpo, null, { 'x-boleteados-firma': `t=${t},v1=${firma}` });
  ok('Webhook válido: queda emitida con folio', a.status === 200 && DB.boletas[0].estado === 'emitida' && DB.boletas[0].folio === '777', DB.boletas[0]);
  ok('Webhook válido: sale el correo', LOG.correos.length === 1, LOG.correos.length);
  const viejo = t - 600, firmaVieja = crypto.createHmac('sha256', 'whsec_test').update(`${viejo}.bol_1.aceptada.777`).digest('hex');
  a = await llamar(cuerpo, null, { 'x-boleteados-firma': `t=${viejo},v1=${firmaVieja}` });
  ok('Webhook con más de 5 minutos: 401', a.status === 401, a);

  // Cron
  a = await llamar({ accion: 'cron' }, null, { 'x-cron-secret': 'otro' });
  ok('Cron sin el secreto correcto: 401', a.status === 401, a);
  a = await llamar({ accion: 'cron' }, null, { 'x-cron-secret': 'cron_test' });
  ok('Cron con secreto: ok', a.status === 200 && typeof a.procesadas === 'number', a);

  // ── Honorarios + modo asistido (manual) ──────────────────────────────────
  r = repartir({ origen: { tipo: 'cobro', id: 'h1' }, negocio: { ...NEG, boletas_modo: 'dos', modo_comision: 'neto_iva' }, barberos: [{ id: 'm1', boletas_emisor_ref: '11111111-1', boletas_tipo_dte: 0 }], visitas: [V1], productos: [] });
  const hon = r.find(x => x.emisor === 'profesional'), hloc = r.find(x => x.emisor === 'local');
  ok('Honorarios: la comisión va tal cual, sin llevarla a bruto', hon && hon.tipo_dte === 0 && hon.monto_total === 9000 && hloc.monto_total === 6000 && hloc.tipo_dte === 39, r);
  ok('Honorarios: llave con tipo 0', hon.llave === 'cobro:h1|profesional|m1|0', hon);

  // Visitas que guardan al profesional solo por nombre (caso real de Essentials)
  r = repartir({ origen: { tipo: 'cobro', id: 'n1' }, negocio: { ...NEG, boletas_modo: 'dos', modo_comision: 'neto_iva' },
    barberos: [{ id: 'm1', nombre: 'MARIO', boletas_emisor_ref: '20425824-4', boletas_tipo_dte: 0 }, { id: 'f1', nombre: 'FELIPE', boletas_emisor_ref: '19211674-0', boletas_tipo_dte: 0 }],
    visitas: [{ valor: 14000, comision_monto: 5882, barbero_id: null, barbero_nombre: ' Mario ', servicio: 'Essential Beard', metodo_pago: 'Débito', estado: 'Atendida' }], productos: [] });
  ok('Por nombre: honorarios $5.882 de Mario y local $8.118', r.length === 2 && r.find(x => x.emisor === 'profesional').barbero_id === 'm1' && r.find(x => x.emisor === 'profesional').monto_total === 5882 && r.find(x => x.emisor === 'local').monto_total === 8118, r);
  r = repartir({ origen: { tipo: 'cobro', id: 'n2' }, negocio: { ...NEG, boletas_modo: 'dos' },
    barberos: [{ id: 'm1', nombre: 'Mario', boletas_emisor_ref: 'x', boletas_tipo_dte: 0 }, { id: 'm2', nombre: 'MARIO', boletas_emisor_ref: 'y', boletas_tipo_dte: 0 }],
    visitas: [{ valor: 10000, comision_monto: 5000, barbero_nombre: 'Mario', servicio: 'Corte', estado: 'Atendida' }], productos: [] });
  ok('Por nombre repetido: no adivina, va al local', r.length === 1 && r[0].emisor === 'local' && r[0].monto_total === 10000, r);

  reset({ boletas_proveedor: 'manual', boletas_emisor_ref: '76123456-0' });
  DB.barberos[0].boletas_tipo_dte = 0; DB.barberos[0].boletas_emisor_ref = '11111111-1';
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('Manual: dos boletas por emitir, con montos', a.status === 200 && a.boletas.length === 2 && a.boletas.every(b => b.estado === 'por_emitir') && a.boletas.find(b => b.tipo_dte === 0).monto_total === 9000, a.boletas);
  ok('Manual: sin correo todavía', LOG.correos.length === 0);
  await llamar({ accion: 'reintentar' }, U_DUENO);
  ok('Manual: reintentar no las toca', DB.boletas.every(b => b.estado === 'por_emitir' && b.intentos === 1), DB.boletas);
  const bHon = DB.boletas.find(b => b.tipo_dte === 0), bLoc = DB.boletas.find(b => b.emisor === 'local');
  a = await llamar({ accion: 'anotar_folio', boletaId: bLoc.id, folio: '55' }, U_PROF);
  ok('Anotar: profesional no puede anotar la del local', a.status === 403, a);
  a = await llamar({ accion: 'anotar_folio', boletaId: bHon.id, folio: '12a' }, U_PROF);
  ok('Anotar: folio con letras → 400', a.status === 400, a);
  a = await llamar({ accion: 'anotar_folio', boletaId: bHon.id, folio: '345' }, U_PROF);
  ok('Anotar: el profesional anota su honorario', a.status === 200 && bHon.estado === 'emitida' && bHon.folio === '345' && bHon.emitida_por === 'manual', bHon);
  a = await llamar({ accion: 'anotar_folio', boletaId: bHon.id, folio: '999' }, U_PROF);
  ok('Anotar: no se puede anotar dos veces', a.status === 409 && bHon.folio === '345', a);
  a = await llamar({ accion: 'anotar_folio', boletaId: bLoc.id, folio: '1201' }, U_DUENO);
  ok('Anotar: el dueño anota la del local y sale el correo con ambas', a.status === 200 && LOG.correos.length === 1 && /honorarios/.test(LOG.correos[0].html), LOG.correos);

  // Cobro en Mi Agenda (por visita): el profesional ve y anota la boleta del local de SU corte.
  reset({ boletas_proveedor: 'manual', boletas_emisor_ref: '76123456-0' });
  const VIS = 'ffffffff-0000-4000-8000-000000000001';
  DB.visitas[0].barbero_id = null; DB.visitas[0].barbero_nombre = 'mario zúñiga ';
  DB.barberos.push({ id: 'dddddddd-0000-4000-8000-000000000009', barberia_id: B1, nombre: 'Felipe', auth_user_id: 'otro' });
  a = await llamar({ accion: 'emitir', visitaId: VIS }, U_DUENO);
  const bLocV = DB.boletas.find(b => b.emisor === 'local' && b.visita_id === VIS);
  ok('Mi Agenda: boleta del local por emitir, con medio de pago', bLocV && bLocV.estado === 'por_emitir' && a.boletas[0].medio_pago === 'EFECTIVO', a.boletas);
  a = await llamar({ accion: 'locales_mias' }, U_PROF);
  ok('Mi Agenda: el profesional ve la del local de su corte', a.status === 200 && a.boletas.length === 1 && a.boletas[0].id === bLocV.id && a.boletas[0].monto_total === 6000, a);
  DB.visitas[0].barbero_nombre = 'Felipe';
  a = await llamar({ accion: 'locales_mias' }, U_PROF);
  ok('Mi Agenda: no ve la de un corte de otro', a.status === 200 && a.boletas.length === 0, a);
  a = await llamar({ accion: 'anotar_folio', boletaId: bLocV.id, folio: '5003' }, U_PROF);
  ok('Mi Agenda: no anota la del local de otro', a.status === 403, a);
  DB.visitas[0].barbero_nombre = 'Mario Zúñiga';
  a = await llamar({ accion: 'anotar_folio', boletaId: bLocV.id, folio: '5003' }, U_PROF);
  ok('Mi Agenda: anota la del local de su corte', a.status === 200 && bLocV.estado === 'emitida' && bLocV.folio === '5003', bLocV);

  // Folio sugerido: el siguiente al último anotado del local.
  const VIS2 = 'ffffffff-0000-4000-8000-000000000003', VIS3 = 'ffffffff-0000-4000-8000-000000000004';
  DB.visitas.push({ ...DB.visitas[0], id: VIS2, cobro_id: null }, { ...DB.visitas[0], id: VIS3, cobro_id: null });
  a = await llamar({ accion: 'emitir', visitaId: VIS2 }, U_DUENO);
  ok('Folio sugerido: siguiente al 5003', a.boletas.find(b => b.emisor === 'local').folio_sugerido === '5004', a.boletas);
  ok('Folio sugerido: no en la de honorarios', !a.boletas.find(b => b.emisor === 'profesional').folio_sugerido, a.boletas);
  a = await llamar({ accion: 'folio_sugerido', tipo: 39 }, U_DUENO);
  ok('Panel: último folio del local', a.status === 200 && a.ultimo === '5003', a);
  a = await llamar({ accion: 'folio_sugerido', tipo: 39 }, U_PROF);
  ok('Panel: profesional no consulta folios', a.status === 403, a);
  reset({ boletas_proveedor: 'manual', boletas_emisor_ref: '76123456-0' });
  a = await llamar({ accion: 'emitir', visitaId: VIS }, U_DUENO);
  ok('Folio sugerido: sin folios anteriores no sugiere', !a.boletas.find(b => b.emisor === 'local').folio_sugerido, a.boletas);

  // ── Bóveda de claves ─────────────────────────────────────────────────────
  const { cifrar, descifrar, normalizarRut } = require('./api/_lib/boletas/boveda');
  ok('RUT: normaliza y valida dígito', normalizarRut('12.345.678-5') === '12345678-5' && normalizarRut('12345678-9') === null && normalizarRut('11111111-1') === '11111111-1');
  const c1 = cifrar('MiClave#1');
  ok('Bóveda: cifra distinto cada vez y descifra', c1 !== cifrar('MiClave#1') && descifrar(c1) === 'MiClave#1' && !c1.includes('MiClave'));
  reset({ boletas_proveedor: 'sii', boletas_emisor_ref: '76123456-0' });
  a = await llamar({ accion: 'guardar_credencial', titular: 'profesional', rut: '11.111.111-1', clave: 'secreta123' }, U_PROF);
  const cr = DB.sii_credenciales[0];
  ok('Credencial: el profesional guarda la suya, cifrada', a.status === 200 && cr && cr.barbero_id === M && cr.rut === '11111111-1' && !JSON.stringify(cr).includes('secreta123') && descifrar(cr.clave_cifrada) === 'secreta123', cr);
  ok('Credencial: la respuesta no trae la clave', !JSON.stringify(a).includes('secreta123') && a.rut_visible === '•••111-1', a);
  a = await llamar({ accion: 'guardar_credencial', titular: 'profesional', rut: '11111111-1', clave: 'otra4567' }, U_PROF);
  ok('Credencial: guardar de nuevo reemplaza (no duplica)', DB.sii_credenciales.length === 1 && descifrar(DB.sii_credenciales[0].clave_cifrada) === 'otra4567', DB.sii_credenciales.length);
  a = await llamar({ accion: 'guardar_credencial', titular: 'local', rut: '11111111-1', clave: 'x12345' }, U_PROF);
  ok('Credencial: el profesional no puede guardar la del local', a.status === 403, a);
  a = await llamar({ accion: 'guardar_credencial', titular: 'local', rut: '12345678-9', clave: 'x12345' }, U_DUENO);
  ok('Credencial: RUT inválido → 400', a.status === 400, a);
  a = await llamar({ accion: 'guardar_credencial', titular: 'local', rut: '12345678-5', clave: 'x12345' }, U_DUENO);
  ok('Credencial: el dueño guarda la del local', a.status === 200 && DB.sii_credenciales.some(c => c.titular === 'local' && c.barberia_id === B1), DB.sii_credenciales);

  // ── SII directo con el robot apagado → por emitir (respaldo) ─────────────
  DB.barberos[0].boletas_tipo_dte = 0; DB.barberos[0].boletas_emisor_ref = '11111111-1';
  a = await llamar({ accion: 'emitir', cobroId: COBRO }, U_DUENO);
  ok('SII con robot apagado: quedan por emitir con aviso', a.boletas.length === 2 && a.boletas.every(b => b.estado === 'por_emitir' && /no activada/.test(b.error)), a.boletas);
  const siiProv = require('./api/_lib/boletas/proveedores').proveedor('sii');
  const rc = await siiProv.consultar({});
  ok('SII: si no se sabe si salió, jamás reemite (queda por emitir)', rc.estado === 'por_emitir' && /Revisa en el SII/.test(rc.error), rc);
  const robot = require('./api/_lib/boletas/sii');
  const pageFalsa = { goto: async () => {}, fill: async () => {}, click: async () => {}, waitForLoadState: async () => {}, textContent: async () => 'sin número', waitForSelector: async () => {} };
  let fr = null; try { await robot._ejecutar(pageFalsa, [{ click: '#emitir', emitir: true }, { folio: '#folio' }], {}); } catch (e) { fr = e; }
  ok('Robot: falla después de "Emitir" → marcada como posiblemente enviada', fr && fr.yaEnviada === true, fr && fr.message);
  fr = null; try { await robot._ejecutar({ ...pageFalsa, fill: async () => { throw new Error('no está el campo'); } }, [{ llenar: '#monto', con: 'monto' }, { click: '#emitir', emitir: true }], { monto: 1 }); } catch (e) { fr = e; }
  ok('Robot: falla antes de "Emitir" → se puede reintentar', fr && fr.yaEnviada === false, fr && fr.message);
  const ro = await robot._ejecutar({ ...pageFalsa, textContent: async () => 'Folio N° 4521' }, [{ llenar: '#m', con: 'monto' }, { click: '#e', emitir: true }, { folio: '#f' }], { monto: 1 });
  ok('Robot: lee el folio', ro.folio === '4521', ro);

  console.log(res.join('\n'));
  const f = res.filter(x => x.startsWith('FALLO')).length;
  console.log(`\n${res.length - f}/${res.length} OK`);
  process.exit(f ? 1 : 0);
})();
