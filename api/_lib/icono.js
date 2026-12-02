// Vercel Serverless Function: GET /api/icono?b=<barberia_id>&s=180|192|512
//
// Ícono de la app instalada (Mi Agenda y panel): el LOGO del negocio sobre su
// color de fondo, con la insignia de Reservia (círculo oscuro con el diamante)
// abajo a la derecha. La insignia queda dentro de la zona segura, así Android
// no la corta al recortar el ícono en círculo.
//
// Lo usan /api/manifest (Android y escritorio) y el apple-touch-icon de
// mi-agenda.html y app.html (iPhone). Solo lee datos públicos del negocio.
// Sin logo, o si el logo no se puede leer, devuelve el ícono de Reservia.
// Se cachea un día en el CDN; el manifest agrega v=<hash del logo> para que un
// logo nuevo dé una URL nueva.

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { supabaseGet } = require('./resend');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX = /^#[0-9a-f]{6}$/i;
const TAMANOS = new Set([180, 192, 512]);

function insignia(S, fondo) {
  const r = S * 0.12, cx = S * 0.71, cy = S * 0.71, anillo = S * 0.018, d = r * 0.48;
  const cuadro = (k, color) => `<rect x="${-d * k}" y="${-d * k}" width="${2 * d * k}" height="${2 * d * k}" fill="${color}"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
    <circle cx="${cx}" cy="${cy}" r="${r + anillo}" fill="${fondo}"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#0b0d10"/>
    <g transform="translate(${cx} ${cy}) rotate(45)">${cuadro(1, '#3fd1b4')}${cuadro(0.72, '#0b0d10')}${cuadro(0.5, '#3fd1b4')}</g>
  </svg>`);
}

async function componer({ logo, fondo, S }) {
  const caja = Math.round(S * 0.62);
  const logoAjustado = await sharp(logo).resize(caja, caja, { fit: 'inside', withoutEnlargement: false }).png().toBuffer();
  const meta = await sharp(logoAjustado).metadata();
  return sharp({ create: { width: S, height: S, channels: 4, background: fondo } })
    .composite([
      { input: logoAjustado, left: Math.round((S - meta.width) / 2), top: Math.round((S - meta.height) / 2) },
      { input: insignia(S, fondo), left: 0, top: 0 },
    ])
    .png().toBuffer();
}

function iconoReservia(S) {
  const archivo = path.join(__dirname, '..', '..', S >= 512 ? 'mi-agenda-icon-512.png' : 'mi-agenda-icon-192.png');
  return sharp(fs.readFileSync(archivo)).resize(S, S).png().toBuffer();
}

module.exports = async function handler(req, res) {
  const q = req.query || {};
  const S = TAMANOS.has(Number(q.s)) ? Number(q.s) : 192;
  let png;
  try {
    let negocio = null;
    if (q.b && UUID.test(String(q.b))) {
      negocio = (await supabaseGet(`barberias?id=eq.${q.b}&select=logo_url,color_fondo_logo,modo_tema`))[0] || null;
    }
    const url = negocio && /^https:\/\//i.test(negocio.logo_url || '') ? negocio.logo_url : null;
    if (url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error('logo ' + r.status);
      const logo = Buffer.from(await r.arrayBuffer());
      if (logo.length > 8 * 1024 * 1024) throw new Error('logo muy grande');
      const fondo = HEX.test(negocio.color_fondo_logo || '') ? negocio.color_fondo_logo
                  : (negocio.modo_tema === 'claro' ? '#ffffff' : '#08090d');
      png = await componer({ logo, fondo, S });
    }
  } catch (e) {
    console.error('icono', e.message);
    png = null;
  }
  if (!png) png = await iconoReservia(S);
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
  res.status(200).send(png);
};

module.exports._componer = componer;
