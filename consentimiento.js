// Casillas de aceptación para los formularios públicos de Reservia.
//
// Dos casillas separadas y sin marcar:
//   1. Obligatoria: acepta los Términos y la Política de privacidad.
//   2. Opcional: acepta recibir promociones y novedades.
// Al enviar el formulario, Consentimiento.registrar() deja constancia en la
// tabla consentimientos (vía el RPC registrar_consentimiento): quién, cuándo,
// desde qué formulario, qué versión de los textos y si aceptó promociones.
//
// Uso:
//   Consentimiento.montar('id-del-contenedor', { promos: 'del negocio' });
//   if (!Consentimiento.validar('id-del-contenedor')) return;
//   Consentimiento.registrar(sb, 'id-del-contenedor', { formulario, barberiaId, referenciaId, nombre, correo, telefono });

(function () {
  // Cambiar cuando cambie el texto de cualquiera de las páginas legales.
  const VERSION = '2026-12-14';

  const css = `
  .cons{margin:14px 0 4px;display:grid;gap:10px;text-align:left}
  .cons label{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;line-height:1.45;cursor:pointer;font-weight:400;margin:0;color:inherit}
  .cons input[type=checkbox]{appearance:auto;-webkit-appearance:checkbox;width:18px;height:18px;min-width:18px;margin:1px 0 0;padding:0;accent-color:var(--acento,var(--tinta,#1A1B1D));cursor:pointer}
  .cons a{color:inherit;text-decoration:underline;text-underline-offset:2px;font-weight:600}
  .cons .cons-err{display:none;font-size:13px;color:#A82F23;font-weight:600}
  .cons.falta .cons-err{display:block}
  .cons.falta .cons-oblig{outline:2px solid #A82F23;outline-offset:4px;border-radius:6px}`;

  function estilos() {
    if (document.getElementById('cons-css')) return;
    const s = document.createElement('style');
    s.id = 'cons-css';
    s.textContent = css;
    document.head.appendChild(s);
  }

  function el(id) { return typeof id === 'string' ? document.getElementById(id) : id; }

  function montar(id, opts) {
    const o = opts || {};
    const caja = el(id);
    if (!caja) return;
    estilos();
    const promos = o.promos || 'de Reservia';
    caja._consOpts = o;
    caja.classList.add('cons');
    caja.innerHTML = `
      <label class="cons-oblig"><input type="checkbox" data-cons="terminos">
        <span>Acepto los <a href="/terminos.html" target="_blank" rel="noopener">Términos y condiciones</a> y la <a href="/privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>.</span></label>
      <label><input type="checkbox" data-cons="promos">
        <span>Quiero recibir promociones y novedades ${promos} por correo o WhatsApp (opcional).</span></label>
      <div class="cons-err" role="alert">Para continuar tienes que aceptar los términos y la política de privacidad.</div>`;
    caja.querySelector('[data-cons="terminos"]').addEventListener('change', () => caja.classList.remove('falta'));
  }

  function validar(id) {
    const caja = el(id);
    if (!caja) return true;
    if (!caja.querySelector('[data-cons="terminos"]')) montar(caja, caja._consOpts);
    const ok = caja.querySelector('[data-cons="terminos"]').checked;
    caja.classList.toggle('falta', !ok);
    if (!ok) caja.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return ok;
  }

  function promos(id) {
    const caja = el(id);
    return !!(caja && caja.querySelector('[data-cons="promos"]').checked);
  }

  // No bloquea nunca el flujo: si el registro falla, el formulario ya se envió.
  function registrar(sb, id, d) {
    try {
      const p = sb.rpc('registrar_consentimiento', {
        p_formulario: d.formulario,
        p_barberia_id: d.barberiaId || null,
        p_referencia_id: d.referenciaId || null,
        p_nombre: d.nombre || null,
        p_correo: d.correo || null,
        p_telefono: d.telefono || null,
        p_acepta_promociones: promos(id),
        p_version: VERSION
      });
      return Promise.resolve(p).then(r => { if (r && r.error) console.log('consentimiento:', r.error.message); }).catch(() => {});
    } catch (e) { return Promise.resolve(); }
  }

  window.Consentimiento = { montar, validar, registrar, promos, VERSION };
})();
