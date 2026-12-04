// Botón "Regala una gift card" de reservar.html y club.html.
// Va con el color de marca de cada negocio (--acento de fondo, letra en
// --texto-sobre-acento): late suave, un brillo lo cruza y unos regalitos
// giran alrededor. El texto es el que eligió el negocio o, si lo dejó vacío,
// uno según la fecha. Con prefers-reduced-motion queda quieto.
(function(){
  const css = `
.gift-cta{position:relative;display:inline-flex;align-items:center;gap:10px;margin-top:14px;padding:11px 18px 11px 12px;border-radius:999px;border:0;
  background:var(--acento);color:var(--texto-sobre-acento,#fff);text-decoration:none;font-size:13.5px;font-weight:650;letter-spacing:.005em;
  box-shadow:0 0 0 0 color-mix(in srgb,var(--acento) 55%,transparent);animation:giftLatido 2.4s ease-out infinite;isolation:isolate;max-width:100%}
.gift-cta:hover{filter:brightness(1.07)}
.gift-cta:focus-visible{outline:2px solid var(--acento);outline-offset:3px}
.gift-cta-brillo{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:-1}
.gift-cta-brillo::before{content:"";position:absolute;top:-20%;bottom:-20%;width:38%;left:-45%;
  background:linear-gradient(100deg,transparent,color-mix(in srgb,var(--texto-sobre-acento,#fff) 38%,transparent),transparent);transform:skewX(-18deg);animation:giftBrillo 3.6s ease-in-out infinite}
.gift-cta-ico{position:relative;width:30px;height:30px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;
  background:color-mix(in srgb,var(--texto-sobre-acento,#fff) 18%,transparent)}
.gift-cta-ico svg{width:17px;height:17px;animation:giftBaile 2.4s ease-in-out infinite;transform-origin:50% 80%}
.gift-cta-orbita{position:absolute;inset:-7px;animation:giftGira 7s linear infinite;pointer-events:none}
.gift-cta-orbita i{position:absolute;width:8px;height:8px;border-radius:2px;background:var(--texto-sobre-acento,#fff);opacity:.85}
.gift-cta-orbita i::before,.gift-cta-orbita i::after{content:"";position:absolute;background:var(--acento)}
.gift-cta-orbita i::before{left:3.25px;top:0;bottom:0;width:1.5px}
.gift-cta-orbita i::after{top:3.25px;left:0;right:0;height:1.5px}
.gift-cta-orbita i:nth-child(1){top:0;left:50%;margin-left:-4px}
.gift-cta-orbita i:nth-child(2){bottom:2px;left:4px;transform:scale(.7)}
.gift-cta-orbita i:nth-child(3){bottom:2px;right:4px;transform:scale(.55)}
.gift-cta-txt{display:flex;flex-direction:column;line-height:1.2;min-width:0}
.gift-cta-txt small{font-size:11px;font-weight:500;opacity:.82}
.gift-cta-flecha{width:14px;height:14px;flex-shrink:0;opacity:.85;transition:transform .2s}
.gift-cta:hover .gift-cta-flecha{transform:translateX(2px)}
@keyframes giftLatido{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--acento) 50%,transparent)}70%{box-shadow:0 0 0 12px color-mix(in srgb,var(--acento) 0%,transparent)}100%{box-shadow:0 0 0 0 transparent}}
@keyframes giftBrillo{0%,55%{left:-45%}85%,100%{left:120%}}
@keyframes giftBaile{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-12deg)}82%{transform:rotate(10deg)}88%{transform:rotate(-6deg)}94%{transform:rotate(3deg)}}
@keyframes giftGira{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.gift-cta,.gift-cta-ico svg,.gift-cta-orbita,.gift-cta-brillo::before{animation:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const REGALO = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7M12 8.5v12"/><path d="M12 8.5C10.5 5 7 4.5 7 6.6c0 1.4 2 1.9 5 1.9zM12 8.5c1.5-3.5 5-4 5-1.9 0 1.4-2 1.9-5 1.9z"/></svg>';
  const FLECHA = '<svg class="gift-cta-flecha" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

  // Fecha de Chile. Día de la Madre: 2º domingo de mayo. Día del Padre: 3º domingo de junio.
  function nDomingo(y, m, n){ const d = new Date(y, m - 1, 1); const off = (7 - d.getDay()) % 7; return 1 + off + (n - 1) * 7; }
  function textoAuto(hoy){
    const d = hoy || new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Santiago' }));
    const y = d.getFullYear(), m = d.getMonth() + 1, dia = d.getDate();
    if (m === 12 && dia <= 25) return ['Gift card de Navidad', 'Regala un servicio'];
    if ((m === 12 && dia >= 26) || (m === 1 && dia <= 6)) return ['Empieza el año con estilo', 'Regala una gift card'];
    if (m === 2 && dia <= 14) return ['Gift card de San Valentín', 'Un detalle que sí se usa'];
    if (m === 5 && dia <= nDomingo(y, 5, 2)) return ['Gift card Día de la Madre', 'Regala un servicio'];
    if (m === 6 && dia <= nDomingo(y, 6, 3)) return ['Gift card Día del Padre', 'Regala un servicio'];
    return ['Regala una gift card', 'Elige un servicio y sorprende'];
  }

  window.GiftCta = {
    textoAuto,
    montar(info, barberiaId, despuesDe){
      if (!info || !info.activo || !(info.servicios || []).length || document.getElementById('gift-cta') || !despuesDe) return null;
      const [auto, sub] = textoAuto();
      const t = info.cta_texto ? String(info.cta_texto).trim() : auto;
      const a = document.createElement('a');
      a.id = 'gift-cta'; a.className = 'gift-cta'; a.href = '/regalar.html?id=' + encodeURIComponent(barberiaId);
      a.innerHTML = `<span class="gift-cta-brillo"></span><span class="gift-cta-ico">${REGALO}<span class="gift-cta-orbita"><i></i><i></i><i></i></span></span>`
        + `<span class="gift-cta-txt"><span>${esc(t)}</span><small>${esc(sub)}</small></span>${FLECHA}`;
      despuesDe.insertAdjacentElement('afterend', a);
      return a;
    }
  };
})();
