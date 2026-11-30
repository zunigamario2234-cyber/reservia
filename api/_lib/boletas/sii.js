// Robot del SII: emite en el sitio del SII como lo haría una persona.
//   · Boleta del LOCAL (39/41): E-Boleta, entrando con el usuario autorizado
//     del local (la clave guardada con titular 'local').
//   · Boleta de HONORARIOS (tipo 0): sitio de boletas de honorarios, entrando
//     con el RUT y la clave del profesional.
//
// INTERRUPTORES (variables de entorno en Vercel). Apagados por defecto:
//   SII_ROBOT_EBOLETA=1     activa la boleta del local
//   SII_ROBOT_HONORARIOS=1  activa la boleta de honorarios
// Apagado → la boleta queda "por emitir" (modo asistido): nadie pierde nada.
//
// NUNCA DOS VECES LA MISMA BOLETA
// El SII no tiene "Idempotency-Key". Por eso el robot distingue dos momentos:
//   - Falla ANTES de presionar "Emitir": no salió nada → se reintenta sola.
//   - Falla DESPUÉS de presionar "Emitir" sin leer el folio: puede haber
//     salido → NO se reintenta; queda "por emitir" con el aviso de revisarla en
//     el SII antes de emitirla a mano.
//
// LOS FLUJOS (pantallas, botones) se ajustan contra el sitio real del SII. Cada
// paso está en PASOS para cambiarlo sin tocar la lógica.

const URL_LOGIN = 'https://zeusr.sii.cl/AUT2000/InicioAutenticacion/IngresoRutClave.html';

const PASOS = {
  login: { rut: '#rutcntr', clave: '#clave', entrar: '#bt_ingresar' },
  // E-Boleta (local): login propio en clave.w.sii.cl (#inputRut, #inputPass,
  // botón INGRESAR) y calculadora con "Emitir". Falta ver la respuesta tras
  // emitir (se hará con el primer cobro real): mientras, queda apagado.
  eboleta: null,
  // Honorarios: mapeado y probado en el sitio real el 30-11-2026 (folio 799,
  // emitido y anulado). Ver flujoHonorarios().
  honorarios: { destino: 'https://loa.sii.cl/cgi_IMT/TMBECN_ValidaTimbrajeContrib.cgi?modo=1' },
  // Honorarios "por usuario autorizado" (TMBEUS_ValidaAutoriz.cgi): la
  // pantalla de elegir a nombre de quién se emite aparece recién cuando un
  // profesional autoriza. Se completa con la primera autorización real.
  honorariosAutorizado: null
};
const URL_HON_AUTORIZADORES = 'https://loa.sii.cl/cgi_IMT/TMBEUS_ValidaAutoriz.cgi?modo=1';
const URL_HON_INICIO = 'https://loa.sii.cl/cgi_IMT/TMBECN_ValidaTimbrajeContrib.cgi?modo=1';

// Fecha de hoy en Chile, para la boleta.
function hoyChile() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
  return { anio: p[0], mes: String(Number(p[1])), dia: p[2] };
}
// El SII acepta texto simple: sin tildes raras, sin comillas, máx. 60.
function detalleSii(t) {
  return String(t || 'Servicios de barberia').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ,.\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Servicios de barberia';
}

// Boleta de honorarios "sin datos del receptor", con retención a cargo del
// emisor (así funciona para clientes personas naturales, sin pedir su RUT).
// Tres pantallas: tipo de retención → datos (fecha, detalle, monto) →
// borrador → "Emitir Boleta de Honorarios Electrónica" → folio.
async function flujoHonorarios(page, b) {
  let enviada = false;
  try {
    await page.goto(URL_HON_INICIO, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('input[value=RETCONTRIBUYENTE]', { timeout: 20000 });
    await page.check('input[value=RETCONTRIBUYENTE]');
    await page.selectOption('select[name=TipoEmision]', 'SI');
    // El radio pone sin_destinatario = NO; con "sin datos" debe ir SI.
    await page.evaluate(() => { document.formulario.sin_destinatario.value = 'SI'; document.formulario.TipoEmision.disabled = false; });
    await Promise.all([page.waitForURL(/TMBECN_PresentaDatosBoleta/, { timeout: 25000 }), page.evaluate(() => presionaBoton('tipo_retencion'))]);
    const datos = await page.evaluate(() => ({ sin: (window.xml_values || {}).sin_destinatario, ult: (window.xml_values || {}).num_ult_boleta }));
    if (datos.sin !== 'SI') throw new Error('El SII no abrió el formulario sin datos del receptor.');
    const f = hoyChile();
    await page.selectOption('select[name=cbo_dia_boleta]', f.dia).catch(() => {});
    await page.selectOption('select[name=cbo_mes_boleta]', f.mes).catch(() => {});
    await page.selectOption('select[name=cbo_anio_boleta]', f.anio).catch(() => {});
    await page.fill('input[name=desc_prestacion_1]', detalleSii(b.detalle));
    await page.fill('input[name=valor_prestacion_1]', String(Math.round(Number(b.monto_total))));
    await page.evaluate(() => { window.__alertas = []; window.alert = m => window.__alertas.push(String(m)); window.confirm = m => { window.__alertas.push('C:' + m); return false; }; });
    await Promise.all([page.waitForURL(/TMBECN_ConfirmaTimbrajeContrib/, { timeout: 25000 }).catch(() => {}), page.evaluate(() => { GuardaNuevasFilasEnHidden(); presionaBoton('validar'); })]);
    const alertas = await page.evaluate(() => window.__alertas || []).catch(() => []);
    if (!/TMBECN_ConfirmaTimbrajeContrib/.test(page.url())) throw new Error('El SII no aceptó los datos: ' + (alertas.join(' ') || 'sin detalle'));
    const borrador = await page.textContent('body');
    const montoTxt = Math.round(Number(b.monto_total)).toLocaleString('es-CL');
    if (!/BORRADOR/i.test(borrador) || !borrador.includes(montoTxt)) throw new Error('El borrador del SII no coincide con el monto.');
    // Punto sin retorno.
    enviada = true;
    await Promise.all([page.waitForURL(/TMBECN_BoletaHonorariosElectronica/, { timeout: 40000 }), page.click('input[name=cmdconfirmar]')]);
    const r = await page.evaluate(() => ({ archivo: (window.xml_values || {}).nombre_archivo, barras: (window.xml_values || {}).cod_barras }));
    const m = /-(\d+)$/.exec(String(r.archivo || ''));
    if (!m) throw new Error('No se pudo leer el folio.');
    if (datos.ult && Number(m[1]) <= Number(datos.ult)) throw new Error('El folio leído no es nuevo.');
    return { folio: m[1], pdf_url: `https://loa.sii.cl/IMT/pdf/${r.archivo}.html`, codigo: r.barras || null };
  } catch (e) {
    if (e instanceof FallaRobot) throw e;
    throw new FallaRobot(enviada ? 'El SII pudo haberla emitido pero no alcanzamos a leer el folio.' : (e.message || 'Falla en el sitio del SII.'), { yaEnviada: enviada });
  }
}

class FallaRobot extends Error {
  constructor(mensaje, { yaEnviada = false } = {}) { super(mensaje); this.yaEnviada = yaEnviada; }
}

function activo(tipo) {
  if (tipo === 0) return process.env.SII_ROBOT_HONORARIOS === '1' && !!PASOS.honorarios;
  return process.env.SII_ROBOT_EBOLETA === '1' && !!PASOS.eboleta;
}

async function abrirNavegador() {
  // Se cargan solo cuando el robot está activo: así el resto de /api/boletas
  // no paga el peso del navegador.
  // Vercel corre sobre Amazon Linux 2023 pero no define las variables que
  // @sparticuz/chromium usa para detectarlo; sin esto no extrae sus librerías
  // (libnss3.so…) y Chromium no arranca. Ver node_modules/@sparticuz/chromium/build/helper.js.
  if (process.env.VERCEL && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
    process.env.AWS_LAMBDA_JS_RUNTIME = 'nodejs22.x';
  }
  const chromium = require('@sparticuz/chromium');
  const { chromium: pw } = require('playwright-core');
  return pw.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

async function iniciarSesion(page, rut, clave, destino) {
  const [num, dv] = rut.split('-');
  await page.goto(URL_LOGIN + (destino ? '?' + destino : ''), { waitUntil: 'domcontentloaded', timeout: 20000 });
  // Se escribe como una persona y se sale del campo: la página da formato al
  // RUT al perder el foco (formatoRut) y lo valida al enviar (validaAut).
  await page.click(PASOS.login.rut);
  await page.type(PASOS.login.rut, num + dv, { delay: 20 });
  await page.click(PASOS.login.clave);
  await page.type(PASOS.login.clave, clave, { delay: 20 });
  await page.evaluate(() => { window.alert = m => { window.__alerta = String(m); }; });
  await Promise.all([
    page.waitForURL(u => !/IngresoRutClave/.test(String(u)), { timeout: 25000 }).catch(() => {}),
    page.click(PASOS.login.entrar)
  ]);
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
  const url = page.url();
  const txt = ((await page.content().catch(() => '')) || '').toLowerCase();
  const alerta = await page.evaluate(() => window.__alerta || '').catch(() => '');
  if (/clave.{0,20}(incorrect|err[oó]ne)|rut.{0,20}inv[aá]lid|bloquead/.test(txt) || /clave|rut/i.test(alerta)) {
    throw new FallaRobot('El SII rechazó el RUT o la clave. Revisa la clave guardada.');
  }
  if (/IngresoRutClave|CAutInicio/.test(url)) {
    const titulo = await page.title().catch(() => '');
    throw new FallaRobot(`El SII no completó el inicio de sesión (${titulo || 'sin título'}${alerta ? ' · ' + alerta.slice(0, 80) : ''}).`);
  }
}

// Ejecuta una lista de pasos declarativos. El paso { emitir: true } marca el
// punto sin retorno: desde ahí, cualquier falla es "puede haber salido".
async function ejecutar(page, pasos, datos) {
  let enviada = false;
  try {
    for (const p of pasos) {
      if (p.ir) await page.goto(p.ir, { waitUntil: 'domcontentloaded', timeout: 20000 });
      if (p.llenar) await page.fill(p.llenar, String(datos[p.con] ?? p.valor ?? ''));
      if (p.elegir) await page.selectOption(p.elegir, String(datos[p.con] ?? p.valor ?? ''));
      if (p.click) {
        if (p.emitir) enviada = true;
        await Promise.all([page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {}), page.click(p.click)]);
      }
      if (p.esperar) await page.waitForSelector(p.esperar, { timeout: 30000 });
      if (p.folio) {
        const t = await page.textContent(p.folio);
        const m = /(\d{1,12})/.exec(String(t || ''));
        if (!m) throw new Error('No se pudo leer el folio.');
        return { folio: m[1] };
      }
    }
    throw new Error('El flujo terminó sin leer el folio.');
  } catch (e) {
    if (e instanceof FallaRobot) throw e;
    throw new FallaRobot(enviada ? 'El SII pudo haberla emitido pero no alcanzamos a leer el folio.' : (e.message || 'Falla en el sitio del SII.'), { yaEnviada: enviada });
  }
}

// b: fila de boletas · cred: { rut, clave } · emisorRut: RUT del local (E-Boleta)
async function emitir(b, cred, emisorRut) {
  const tipo = Number(b.tipo_dte);
  if (tipo === 0 && cred && cred.autorizadoPara && !PASOS.honorariosAutorizado) {
    return { estado: 'por_emitir', error: 'Emisión por usuario autorizado aún no activada: emítela en el SII y anota el folio.' };
  }
  if (!activo(tipo)) {
    return { estado: 'por_emitir', error: 'Emisión automática aún no activada: emítela en el SII y anota el folio.' };
  }
  let navegador;
  try {
    navegador = await abrirNavegador();
    const page = await navegador.newPage();
    const pasos = tipo === 0 ? PASOS.honorarios : PASOS.eboleta;
    await iniciarSesion(page, cred.rut, cred.clave, pasos.destino);
    let r;
    if (tipo === 0) r = await flujoHonorarios(page, b);
    else {
      const datos = {
        monto: String(b.monto_total), detalle: b.detalle || 'Servicios', emisor_rut: emisorRut || '',
        cliente_rut: b.cliente_rut || '', cliente_nombre: b.cliente_nombre || '', tipo: String(tipo)
      };
      r = await ejecutar(page, pasos.pasos, datos);
    }
    return { estado: 'emitida', folio: r.folio, pdf_url: r.pdf_url || null, proveedor_ref: `sii-${tipo}-${r.folio}`, emitida_por: 'robot' };
  } catch (e) {
    if (e instanceof FallaRobot && e.yaEnviada) {
      return { estado: 'por_emitir', error: 'Revisa en el SII si esta boleta ya salió antes de emitirla a mano. ' + e.message };
    }
    if (e instanceof FallaRobot && /rechazó el RUT o la clave/.test(e.message)) return { estado: 'por_emitir', error: e.message };
    console.error('robot sii:', String(e && e.message).slice(0, 2000));
    return { estado: 'error', error: String((e && e.message) || 'Falla en el sitio del SII.').split('\n')[0].slice(0, 200) };
  } finally {
    if (navegador) await navegador.close().catch(() => {});
  }
}

// Prueba sin emitir: inicia sesión y llega hasta el formulario de honorarios.
// Sirve para confirmar que el robot funciona desde el servidor (Vercel) y que
// la clave guardada es correcta, sin crear ninguna boleta.
async function probarHonorarios(cred) {
  let navegador;
  try {
    navegador = await abrirNavegador();
    const page = await navegador.newPage();
    await iniciarSesion(page, cred.rut, cred.clave, PASOS.honorarios.destino);
    await page.goto(URL_HON_INICIO, { waitUntil: 'domcontentloaded', timeout: 25000 });
    try { await page.waitForSelector('input[value=RETCONTRIBUYENTE]', { timeout: 20000 }); }
    catch (e) {
      const t = ((await page.textContent('body').catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new Error(`No apareció el formulario del SII. Página: ${page.url().split('?')[0].split('/').pop()} — ${t}`);
    }
    await page.check('input[value=RETCONTRIBUYENTE]');
    await page.selectOption('select[name=TipoEmision]', 'SI');
    await page.evaluate(() => { document.formulario.sin_destinatario.value = 'SI'; });
    await Promise.all([page.waitForURL(/TMBECN_PresentaDatosBoleta/, { timeout: 25000 }), page.evaluate(() => presionaBoton('tipo_retencion'))]);
    const x = await page.evaluate(() => ({ ult: (window.xml_values || {}).num_ult_boleta, nombre: (window.xml_values || {}).razon_social, sin: (window.xml_values || {}).sin_destinatario }));
    return { ok: x.sin === 'SI', ultimo_folio: x.ult || null, nombre: x.nombre || null };
  } catch (e) {
    console.error('robot sii prueba:', String(e && e.message).slice(0, 2000));
    const m = String((e && e.message) || '');
    return { ok: false, error: /browserType\.launch|chromium/i.test(m) ? 'El navegador del robot no pudo arrancar en el servidor.' : (m.split('\n')[0].slice(0, 160) || 'Falla en el sitio del SII.') };
  } finally {
    if (navegador) await navegador.close().catch(() => {});
  }
}

// Prueba sin emitir para el modo "usuario autorizado": entra con la clave del
// autorizado y revisa que el profesional (rutProfesional) aparezca en su
// lista de autorizadores del SII.
async function probarAutorizado(cred, rutProfesional) {
  let navegador;
  try {
    navegador = await abrirNavegador();
    const page = await navegador.newPage();
    await iniciarSesion(page, cred.rut, cred.clave, URL_HON_AUTORIZADORES);
    await page.goto(URL_HON_AUTORIZADORES, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const txt = (await page.textContent('body')).replace(/\./g, '');
    const num = String(rutProfesional || '').split('-')[0];
    if (/no tiene autorizadores/i.test(txt)) return { ok: false, error: 'Todavía nadie autorizó a este usuario en el SII.' };
    return num && txt.includes(num) ? { ok: true, autorizado: true } : { ok: false, error: 'El profesional todavía no autoriza a este usuario en el SII.' };
  } catch (e) {
    console.error('robot sii autorizado:', String(e && e.message).slice(0, 2000));
    const m = String((e && e.message) || '');
    return { ok: false, error: /browserType\.launch|chromium/i.test(m) ? 'El navegador del robot no pudo arrancar en el servidor.' : (m.split('\n')[0].slice(0, 160) || 'Falla en el sitio del SII.') };
  } finally {
    if (navegador) await navegador.close().catch(() => {});
  }
}

module.exports = { probarAutorizado, emitir, activo, PASOS, FallaRobot, probarHonorarios, detalleSii, _ejecutar: ejecutar, _flujoHonorarios: flujoHonorarios };
