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
  // E-Boleta (local): mapeado y probado el 30-11-2026 (boleta 5.002 emitida y
  // anulada con NC N° 1). Ver flujoEboleta().
  eboleta: { url: 'https://eboleta.sii.cl/' },  // entrar por la raíz: /emitir/ directo arma mal el OAuth ("No se encontró la página")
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

// ── E-Boleta (boleta del local) ─────────────────────────────────────────────
// App Vue: login propio (clave.w.sii.cl), selector de empresa, calculadora,
// "EMITIR" → ventana "Emitir e-Boleta" (tipo, método de pago) → "Emitir" →
// el folio queda en el componente modal-boleta: compartirData.folio.
const MEDIO_EBOLETA = { EFECTIVO: 'Efectivo', PAGO_ELECTRONICO: 'Pago Electrónico', TRANSFERENCIA: 'Transferencia Electrónica', CHEQUE: 'Cheque' };

async function loginEboleta(page, rut, clave) {
  await page.goto(PASOS.eboleta.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (/clave\.w\.sii\.cl|oauth/i.test(page.url()) || await page.locator('input[name=rut]').count()) {
    // La página tiene campos repetidos (ventanas ocultas): se usa el visible.
    const campoRut = page.locator('input[name=rut]:visible, #inputRut:visible').first();
    const campoClave = page.locator('#inputPass:visible, input[type=password]:visible').first();
    try { await campoRut.waitFor({ state: 'visible', timeout: 20000 }); }
    catch (e) {
      const t = ((await page.textContent('body').catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new FallaRobot(`E-Boleta no mostró el inicio de sesión (${page.url().split('?')[0]}${page.url().includes('client_id') ? ' con parámetros' : ' sin parámetros'} — ${t}).`);
    }
    await campoRut.click(); await campoRut.type(rut, { delay: 20 });
    await campoClave.click(); await campoClave.type(clave, { delay: 20 });
    await Promise.all([
      page.waitForURL(/eboleta\.sii\.cl/, { timeout: 30000 }).catch(() => {}),
      page.locator('button', { hasText: /ingresar/i }).first().click()
    ]);
    if (!/eboleta\.sii\.cl/.test(page.url())) {
      const t = ((await page.textContent('body').catch(() => '')) || '').toLowerCase();
      if (/incorrect|inv[aá]lid|bloquead/.test(t)) throw new FallaRobot('El SII rechazó el RUT o la clave. Revisa la clave guardada.');
      throw new FallaRobot('E-Boleta no completó el inicio de sesión.');
    }
  }
  // Espera a que cargue la calculadora (y los emisores).
  await page.waitForSelector('button:has-text("EMITIR")', { timeout: 30000 });
  await page.waitForFunction(() => !/Cargando Emisores/i.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
}

async function elegirEmpresa(page, rutEmpresa) {
  const num = String(rutEmpresa || '').split('-')[0];
  const conPuntos = num.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const actual = await page.evaluate(() => (document.querySelector('.v-select__selections, .v-select') || {}).innerText || '');
  if (actual.includes(conPuntos) || actual.includes(num)) return;
  await page.locator('.v-select').first().click();
  const op = page.locator('.menuable__content__active .v-list-item', { hasText: conPuntos });
  if (!(await op.count())) throw new Error('Tu usuario no tiene acceso a emitir para el RUT ' + rutEmpresa + ' en E-Boleta.');
  await op.first().click();
  await page.waitForTimeout(800);
}

async function flujoEboleta(page, b, rutEmpresa) {
  let enviada = false;
  try {
    await elegirEmpresa(page, rutEmpresa);
    const monto = String(Math.round(Number(b.monto_total)));
    // Limpia y marca el monto en la calculadora.
    await page.locator('button:has-text("delete")').first().click().catch(() => {});
    for (const d of monto) await page.locator('button', { hasText: new RegExp('^\\s*' + d + '\\s*$') }).first().click();
    const visto = await page.evaluate(() => (document.body.innerText.match(/\$\s*([\d.]+)/) || [])[1] || '');
    if (visto.replace(/\./g, '') !== monto) throw new Error('La calculadora de E-Boleta no muestra el monto correcto.');
    await page.locator('button:has-text("EMITIR")').first().click();
    const dlg = page.locator('.v-dialog--active');
    await dlg.waitFor({ timeout: 15000 });
    // Método de pago.
    const medio = MEDIO_EBOLETA[b.medio_pago] || 'Otro';
    await dlg.getByText('Elija método de pago').first().click();
    await page.locator('.menuable__content__active .v-list-item', { hasText: medio }).first().click();
    await page.waitForTimeout(500);
    const resumen = await dlg.innerText();
    if (!resumen.includes(Number(monto).toLocaleString('es-CL')) || !/Boleta afecta/i.test(resumen) || !resumen.includes(medio)) {
      throw new Error('La ventana de E-Boleta no coincide con la boleta a emitir.');
    }
    // Punto sin retorno.
    enviada = true;
    await dlg.locator('button', { hasText: /^\s*emitir\s*$/i }).first().click();
    const folio = await page.waitForFunction(() => {
      const raiz = document.querySelector('#app') && document.querySelector('#app').__vue__;
      const pila = raiz ? [raiz] : [];
      while (pila.length) {
        const vm = pila.pop();
        const c = vm && vm.$data && vm.$data.compartirData;
        if (c && c.folio) return { folio: String(c.folio), monto: c.monto, dte: c.dte };
        (vm.$children || []).forEach(x => pila.push(x));
      }
      return null;
    }, null, { timeout: 45000, polling: 500 }).then(h => h.jsonValue());
    if (Number(folio.monto) !== Number(monto)) throw new Error('El folio leído no corresponde al monto.');
    return { folio: folio.folio };
  } catch (e) {
    if (e instanceof FallaRobot) throw e;
    throw new FallaRobot(enviada ? 'E-Boleta pudo haberla emitido pero no alcanzamos a leer el folio.' : (e.message || 'Falla en E-Boleta.'), { yaEnviada: enviada });
  }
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
  const nav = await pw.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
  // E-Boleta (clave.w.sii.cl/oauthsii-v1) responde "NO SE ENCONTRÓ LA PÁGINA"
  // a HeadlessChrome. Con agente de Chrome normal y idioma de Chile muestra el login.
  nav.newPage = async () => (await nav.newContext(CONTEXTO)).newPage();
  return nav;
}
const CONTEXTO = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'es-CL', timezoneId: 'America/Santiago', viewport: { width: 1280, height: 900 }
};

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
    // Se muestra lo que dice el SII (clave errónea, cambio de clave obligatorio,
    // actualización de datos…), sin repetir el intento: varios intentos fallidos
    // pueden bloquear la clave.
    const visible = ((await page.textContent('body').catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    const motivo = (visible.match(/[^.]{0,80}(clave|contrase[ñn]a|bloque|actualiz|correo|verific|intent)[^.]{0,100}/i) || [visible.slice(0, 160)])[0];
    throw new FallaRobot(`El SII no completó el inicio de sesión: ${motivo || 'sin mensaje'}${alerta ? ' · ' + alerta.slice(0, 80) : ''}`);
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
    let r;
    if (tipo === 0) {
      await iniciarSesion(page, cred.rut, cred.clave, PASOS.honorarios.destino);
      r = await flujoHonorarios(page, b);
    } else {
      if (tipo !== 39) return { estado: 'por_emitir', error: 'La boleta exenta aún no se emite sola: emítela en E-Boleta.' };
      if (!emisorRut) return { estado: 'por_emitir', error: 'Falta el RUT del local en Impuestos.' };
      await loginEboleta(page, cred.rut, cred.clave);
      r = await flujoEboleta(page, b, emisorRut);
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

// Prueba sin emitir de la boleta del local: entra a E-Boleta y deja elegida la
// empresa del local.
async function probarEboleta(cred, rutEmpresa) {
  let navegador;
  try {
    navegador = await abrirNavegador();
    const page = await navegador.newPage();
    await loginEboleta(page, cred.rut, cred.clave);
    await elegirEmpresa(page, rutEmpresa);
    const sel = await page.evaluate(() => (document.querySelector('.v-select__selections, .v-select') || {}).innerText || '');
    return { ok: true, empresa: sel.replace(/\s+/g, ' ').replace(/^refresh\s*/i, '').trim().slice(0, 80) };
  } catch (e) {
    console.error('robot sii eboleta prueba:', String(e && e.message).slice(0, 2000));
    const m = String((e && e.message) || '');
    return { ok: false, error: /browserType\.launch|chromium/i.test(m) ? 'El navegador del robot no pudo arrancar en el servidor.' : (m.split('\n')[0].slice(0, 160) || 'Falla en E-Boleta.') };
  } finally {
    if (navegador) await navegador.close().catch(() => {});
  }
}

module.exports = { probarEboleta, _flujoEboleta: flujoEboleta, _loginEboleta: loginEboleta, probarAutorizado, emitir, activo, PASOS, FallaRobot, probarHonorarios, detalleSii, _ejecutar: ejecutar, _flujoHonorarios: flujoHonorarios };
