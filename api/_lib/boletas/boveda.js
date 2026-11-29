// Bóveda de claves del SII: cifrado AES-256-GCM con una llave que vive solo en
// la variable de entorno BOLETAS_BOVEDA_KEY (Vercel). Sin esa llave, lo que hay
// en la tabla sii_credenciales es ilegible.
//
// Formato guardado: base64( iv(12) | tag(16) | texto cifrado ).
const crypto = require('crypto');

function llave() {
  const s = process.env.BOLETAS_BOVEDA_KEY;
  if (!s || String(s).length < 32) throw new Error('Falta BOLETAS_BOVEDA_KEY en el servidor.');
  // Cualquier texto largo sirve: se lleva a 32 bytes con SHA-256.
  return crypto.createHash('sha256').update(String(s)).digest();
}

function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', llave(), iv);
  const enc = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

function descifrar(b64) {
  const buf = Buffer.from(String(b64 || ''), 'base64');
  if (buf.length < 29) throw new Error('Clave guardada inválida.');
  const d = crypto.createDecipheriv('aes-256-gcm', llave(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

// RUT chileno: normaliza a "12345678-9" y valida el dígito verificador.
function normalizarRut(rut) {
  const s = String(rut || '').replace(/[.\s]/g, '').toUpperCase();
  const m = /^(\d{7,8})-?([\dK])$/.exec(s);
  if (!m) return null;
  let suma = 0, mul = 2;
  for (let i = m[1].length - 1; i >= 0; i--) { suma += Number(m[1][i]) * mul; mul = mul === 7 ? 2 : mul + 1; }
  const r = 11 - (suma % 11);
  const dv = r === 11 ? '0' : r === 10 ? 'K' : String(r);
  return dv === m[2] ? `${m[1]}-${m[2]}` : null;
}

module.exports = { cifrar, descifrar, normalizarRut };
