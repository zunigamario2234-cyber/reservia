// ═══════════════════════════════════════════════════════════════════════
// DECORACIÓN DE TEMPORADA para las páginas públicas (reservar, club).
//
// Navidad (1 al 25 de diciembre) y Año nuevo (26 de diciembre al 6 de
// enero), con los colores del tema de cada negocio: una guirnalda arriba y
// nieve o confeti que cae suave. Es una capa encima, sin tocar el contenido:
// pointer-events:none, y se apaga con prefers-reduced-motion (queda la
// guirnalda quieta, sin lo que cae).
//
// iniciarTemporada(negocio) se llama DESPUÉS de aplicar el tema, porque lee
// --acento y --fondo ya calculados. ?temporada=navidad|anio_nuevo|off fuerza
// una (para previsualizar). Mientras TEMPORADA_PUBLICADA sea false, solo se
// ve con ese parámetro.
// ═══════════════════════════════════════════════════════════════════════
var TEMPORADA_PUBLICADA = true;

function temporadaDeHoy() {
  var d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Santiago' }));
  var m = d.getMonth() + 1, dia = d.getDate();
  if (m === 12 && dia <= 25) return 'navidad';
  if ((m === 12 && dia >= 26) || (m === 1 && dia <= 6)) return 'anio_nuevo';
  return null;
}

function iniciarTemporada(negocio) {
  try {
    var forzada = new URLSearchParams(location.search).get('temporada');
    if (forzada === 'off') return;
    var tipo = forzada === 'navidad' || forzada === 'anio_nuevo' ? forzada : null;
    if (!tipo) {
      if (!TEMPORADA_PUBLICADA) return;
      if (negocio && negocio.decoracion_temporada === false) return;
      if (negocio && (negocio.funciones_off || []).indexOf('temporada') >= 0) return;
      tipo = temporadaDeHoy();
    }
    if (!tipo || document.getElementById('temporada-capa')) return;
    var cs = getComputedStyle(document.documentElement);
    var acentoCss = (cs.getPropertyValue('--acento') || '').trim();
    var acento = negocio && /^#[0-9a-f]{6}$/i.test(negocio.color_marca || '') ? negocio.color_marca : (/^#[0-9a-f]{3,6}$/i.test(acentoCss) ? acentoCss : '#7c6af7');
    var fondo = (cs.getPropertyValue('--fondo') || '#ffffff').trim();
    var oscuro = luminancia(fondo) < 0.35;
    var rojo = oscuro ? '#d4574e' : '#b4473f', oro = oscuro ? '#e6c36a' : '#c39a3e';
    var verde = mezclar(acento, oscuro ? '#2f6b4f' : '#3d6b52', 0.45);

    var capa = document.createElement('div');
    capa.id = 'temporada-capa';
    capa.setAttribute('aria-hidden', 'true');
    capa.style.cssText = 'position:absolute;left:0;right:0;top:0;height:86px;pointer-events:none;z-index:30;overflow:hidden;filter:drop-shadow(0 3px 4px rgba(0,0,0,.25))';
    capa.innerHTML = tipo === 'navidad' ? guirnaldaNavidad(verde, rojo, oro, acento) : guirnaldaAnioNuevo(oro, acento, oscuro);
    document.body.style.position = document.body.style.position || 'relative';
    document.body.insertBefore(capa, document.body.firstChild);

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    caer(tipo, oscuro ? ['#ffffff'] : [mezclar(acento, '#ffffff', 0.15), mezclar(acento, '#9fb4d6', 0.45)], [oro, acento, rojo, oscuro ? '#ffffff' : '#9aa3b5']);
  } catch (e) { /* la decoración nunca rompe la página */ }
}

// ── Guirnaldas (SVG que se repite a lo ancho) ─────────────────────────
function guirnaldaNavidad(verde, rojo, oro, acento) {
  // Rama de pino tupida a lo largo de una curva, con bolas y una cadena de perlas doradas.
  var W = 180, oscuroV = mezclar(verde, '#0b1f15', 0.45), claroV = mezclar(verde, '#ffffff', 0.18), out = '';
  var yc = function (x) { return 12 + Math.sin(x / W * Math.PI) * 18; };
  for (var x = -6; x < W + 6; x += 7) {
    var y = yc(x);
    for (var k = 0; k < 3; k++) {
      var ang = (k - 1) * 38 + ((x * 13) % 20) - 10 + 90, largo = 14 + ((x * 7 + k * 5) % 7);
      var col = k === 1 ? oscuroV : (k ? verde : claroV);
      out += '<g transform="translate(' + x + ' ' + y + ') rotate(' + ang + ')"><path d="M0 0 L' + largo + ' 0" stroke="' + col + '" stroke-width="1.4" stroke-linecap="round"/>';
      for (var t = 3; t < largo; t += 3) out += '<path d="M' + t + ' 0 l3 -3.4 M' + t + ' 0 l3 3.4" stroke="' + col + '" stroke-width="1.1" stroke-linecap="round"/>';
      out += '</g>';
    }
  }
  var perlas = '';
  for (var px = 0; px <= W; px += 6) perlas += '<circle cx="' + px + '" cy="' + (yc(px) + 10 + Math.sin(px / W * Math.PI) * 6) + '" r="1.3" fill="' + oro + '"/>';
  var bolas = '';
  [[22, rojo, 6.5], [64, oro, 5.5], [104, acento, 6], [146, rojo, 5.5]].forEach(function (b) {
    var y = yc(b[0]) + 14 + (b[0] % 3) * 3;
    bolas += '<line x1="' + b[0] + '" y1="' + (y - 13) + '" x2="' + b[0] + '" y2="' + (y - b[2]) + '" stroke="' + oro + '" stroke-width=".9"/>' +
      '<rect x="' + (b[0] - 2) + '" y="' + (y - b[2] - 2.5) + '" width="4" height="3" rx=".8" fill="' + oro + '"/>' +
      '<circle cx="' + b[0] + '" cy="' + y + '" r="' + b[2] + '" fill="' + b[1] + '"/>' +
      '<circle cx="' + b[0] + '" cy="' + y + '" r="' + b[2] + '" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1.5"/>' +
      '<ellipse cx="' + (b[0] - b[2] / 2.6) + '" cy="' + (y - b[2] / 2.6) + '" rx="' + (b[2] / 3) + '" ry="' + (b[2] / 4.2) + '" fill="#fff" opacity=".6"/>';
  });
  var patron = '<pattern id="tp-g" width="' + W + '" height="80" patternUnits="userSpaceOnUse">' + perlas + out + bolas + '</pattern>';
  return '<svg width="100%" height="80" style="display:block"><defs>' + patron + '</defs><rect width="100%" height="80" fill="url(#tp-g)"/></svg>';
}
function guirnaldaAnioNuevo(oro, acento, oscuro) {
  var plata = oscuro ? '#dfe3ea' : '#9aa3b5', cosas = '';
  [[30, 26, oro], [78, 40, plata], [126, 30, acento], [170, 44, oro]].forEach(function (s) {
    var y = 10 + Math.sin(s[0] / 200 * Math.PI) * 12;
    cosas += '<line x1="' + s[0] + '" y1="' + y + '" x2="' + s[0] + '" y2="' + s[1] + '" stroke="' + s[2] + '" stroke-width=".8" opacity=".8"/>' +
      '<path transform="translate(' + s[0] + ' ' + (s[1] + 5) + ')" d="M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6 Z" fill="' + s[2] + '"/>';
  });
  var patron = '<pattern id="tp-a" width="200" height="60" patternUnits="userSpaceOnUse">' +
    '<path d="M0 10 Q100 34 200 10" fill="none" stroke="' + oro + '" stroke-width="1.6" stroke-dasharray="1 5" stroke-linecap="round"/>' +
    '<path d="M0 6 Q100 26 200 6" fill="none" stroke="' + plata + '" stroke-width="1" opacity=".7"/>' + cosas + '</pattern>';
  return '<svg width="100%" height="60" style="display:block"><defs>' + patron + '</defs><rect width="100%" height="60" fill="url(#tp-a)"/></svg>';
}

// ── Nieve o confeti que cae, fijo a la pantalla ───────────────────────
function caer(tipo, coloresNieve, coloresConfeti) {
  var cv = document.createElement('canvas');
  cv.id = 'temporada-caida'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:29';
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d'), W, H, dpr = Math.min(window.devicePixelRatio || 1, 2), ps = [];
  function tam() { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; }
  tam(); addEventListener('resize', tam);
  var n = Math.round(Math.min(46, innerWidth / 18));
  for (var i = 0; i < n; i++) {
    ps.push({ x: Math.random() * W, y: Math.random() * H, r: (Math.random() * 2.2 + 1) * dpr, v: (Math.random() * .35 + .25) * dpr,
      d: Math.random() * 6.28, rot: Math.random() * 6.28, c: tipo === 'navidad' ? coloresNieve[i % coloresNieve.length] : coloresConfeti[i % coloresConfeti.length] });
  }
  var visible = true;
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) requestAnimationFrame(paso); });
  function paso() {
    if (!visible) return;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      p.y += p.v; p.d += .012; p.x += Math.sin(p.d) * .35 * dpr; p.rot += .02;
      if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
      ctx.globalAlpha = tipo === 'navidad' ? .75 : .85; ctx.fillStyle = p.c;
      if (tipo === 'navidad') {
        if (p.r > 2.2 * dpr) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.strokeStyle = p.c; ctx.lineWidth = .9 * dpr; ctx.lineCap = 'round'; ctx.beginPath();
          for (var k = 0; k < 6; k++) { var a = k * Math.PI / 3, R = p.r * 1.9; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
          ctx.stroke(); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .8, 0, 6.28); ctx.fill(); }
      }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.r * 1.3, -p.r * .5, p.r * 2.6, p.r); ctx.restore(); }
    }
    requestAnimationFrame(paso);
  }
  requestAnimationFrame(paso);
}

// ── color ─────────────────────────────────────────────────────────────
function hexARgb(h) {
  h = String(h || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
  var n = parseInt(h, 16); if (isNaN(n) || h.length !== 6) return [124, 106, 247];
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function luminancia(h) { var c = hexARgb(h); return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
function mezclar(a, b, t) {
  var x = hexARgb(a), y = hexARgb(b);
  return '#' + [0, 1, 2].map(function (i) { return Math.round(x[i] * (1 - t) + y[i] * t).toString(16).padStart(2, '0'); }).join('');
}
