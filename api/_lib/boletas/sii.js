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
  // Se completan con el sitio real a la vista (pendiente de revisión con Mario).
  eboleta: null,
  honorarios: null
};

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
  const chromium = require('@sparticuz/chromium');
  const { chromium: pw } = require('playwright-core');
  return pw.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

async function iniciarSesion(page, rut, clave, destino) {
  const [num, dv] = rut.split('-');
  await page.goto(URL_LOGIN + (destino ? '?' + destino : ''), { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.fill(PASOS.login.rut, num + dv);
  await page.fill(PASOS.login.clave, clave);
  await Promise.all([page.waitForLoadState('domcontentloaded', { timeout: 20000 }), page.click(PASOS.login.entrar)]);
  const txt = (await page.content()).toLowerCase();
  if (/clave.{0,20}(incorrect|err[oó]ne)|rut.{0,20}inv[aá]lid|bloquead/.test(txt)) {
    throw new FallaRobot('El SII rechazó el RUT o la clave. Revisa la clave guardada.');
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
  if (!activo(tipo)) {
    return { estado: 'por_emitir', error: 'Emisión automática aún no activada: emítela en el SII y anota el folio.' };
  }
  let navegador;
  try {
    navegador = await abrirNavegador();
    const page = await navegador.newPage();
    const pasos = tipo === 0 ? PASOS.honorarios : PASOS.eboleta;
    await iniciarSesion(page, cred.rut, cred.clave, pasos.destino);
    const datos = {
      monto: String(b.monto_total), detalle: b.detalle || 'Servicios', emisor_rut: emisorRut || '',
      cliente_rut: b.cliente_rut || '', cliente_nombre: b.cliente_nombre || '', tipo: String(tipo)
    };
    const r = await ejecutar(page, pasos.pasos, datos);
    return { estado: 'emitida', folio: r.folio, proveedor_ref: `sii-${tipo}-${r.folio}`, emitida_por: 'robot' };
  } catch (e) {
    if (e instanceof FallaRobot && e.yaEnviada) {
      return { estado: 'por_emitir', error: 'Revisa en el SII si esta boleta ya salió antes de emitirla a mano. ' + e.message };
    }
    if (e instanceof FallaRobot && /rechazó el RUT o la clave/.test(e.message)) return { estado: 'por_emitir', error: e.message };
    return { estado: 'error', error: (e && e.message) || 'Falla en el sitio del SII.' };
  } finally {
    if (navegador) await navegador.close().catch(() => {});
  }
}

module.exports = { emitir, activo, PASOS, FallaRobot, _ejecutar: ejecutar };
