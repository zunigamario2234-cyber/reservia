// Servicios destacados en reservar.html y club.html.
//   · "Más pedido": automático (servicio_mas_pedido). En el link de un
//     profesional, el más pedido con él.
//   · La etiqueta que eligió el dueño en el panel (servicios.etiqueta).
// Cada tarjeta lleva sus etiquetas y, arriba de la lista, una franja va
// mostrando los destacados uno por uno; tocarla elige ese servicio.
(function(){
  const css = `
.sv-tags{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
.sv-tag{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:650;line-height:1;padding:4px 8px 4px 6px;border-radius:999px;color:var(--acento);background:color-mix(in srgb,var(--acento) 14%,transparent);animation:svTagIn .45s cubic-bezier(.2,.9,.3,1.3) both}
.sv-tag svg{width:11px;height:11px;flex-shrink:0}
.sv-tag-dueno{color:var(--texto);background:color-mix(in srgb,var(--texto) 9%,transparent)}
.servicio-card.sv-destacado{border-color:color-mix(in srgb,var(--acento) 45%,var(--borde-2))}
.sv-dest{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 12px;padding:10px 12px;border:0.5px solid color-mix(in srgb,var(--acento) 35%,var(--borde-2));border-radius:10px;background:color-mix(in srgb,var(--acento) 7%,transparent);color:var(--texto);font:inherit;text-align:left;cursor:pointer;overflow:hidden}
.sv-dest[hidden]{display:none}
.sv-dest:focus-visible{outline:2px solid var(--acento);outline-offset:2px}
.sv-dest-ico{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:color-mix(in srgb,var(--acento) 18%,transparent);color:var(--acento)}
.sv-dest-ico svg{width:15px;height:15px}
.sv-dest-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;transition:opacity .25s,transform .25s}
.sv-dest-txt.sale{opacity:0;transform:translateY(-6px)}
.sv-dest-k{font-size:11px;color:var(--acento);font-weight:650}
.sv-dest-n{font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sv-dest-cta{font-size:12px;color:var(--texto-suave);flex-shrink:0;white-space:nowrap}
.sv-dest-dots{display:flex;gap:4px;flex-shrink:0}
.sv-dest-dots i{width:5px;height:5px;border-radius:50%;background:color-mix(in srgb,var(--texto) 22%,transparent);transition:background .25s}
.sv-dest-dots i.on{background:var(--acento)}
@keyframes svTagIn{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sv-tag{animation:none}.sv-dest-txt{transition:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const FUEGO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 11.5l4.2-4.2 3 3 5.3-5.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.2 4.5H14.5v4.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const BRILLO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1.5l1.5 4.1 4.1 1.4-4.1 1.5L8 12.6 6.5 8.5 2.4 7l4.1-1.4L8 1.5zM12.8 10.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z"/></svg>';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const bonito = n => String(n || '').trim().toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());

  window.Destacados = {
    async cargar(sb, barberiaId, profNombre){
      try{
        const { data } = await sb.rpc('servicio_mas_pedido', { p_barberia_id: barberiaId, p_barbero_nombre: profNombre || null });
        return data || null;
      }catch(e){ return null; }
    },
    etiquetas(s, masPedido, profNombre){
      const t = [];
      if (s && masPedido && s.id === masPedido) t.push(['auto', profNombre ? 'Más pedido con ' + bonito(profNombre) : 'Más pedido']);
      if (s && s.etiqueta && String(s.etiqueta).trim()) t.push(['dueno', String(s.etiqueta).trim()]);
      return t;
    },
    // Los destacados primero (el más pedido, después los con etiqueta); el
    // resto queda en el orden que eligió el negocio.
    ordenar(lista, masPedido){
      const peso = s => (masPedido && s.id === masPedido) ? 0 : (s.etiqueta && String(s.etiqueta).trim() ? 1 : 2);
      return (lista || []).map((s, i) => [s, i]).sort((a, b) => peso(a[0]) - peso(b[0]) || a[1] - b[1]).map(x => x[0]);
    },
    clase(s, masPedido, profNombre){ return this.etiquetas(s, masPedido, profNombre).length ? ' sv-destacado' : ''; },
    tags(s, masPedido, profNombre){
      const t = this.etiquetas(s, masPedido, profNombre);
      if (!t.length) return '';
      return '<div class="sv-tags">' + t.map(([k, x], i) =>
        `<span class="sv-tag sv-tag-${k}" style="animation-delay:${150 + i * 120}ms">${k === 'auto' ? FUEGO : BRILLO}${esc(x)}</span>`).join('') + '</div>';
    },
    // Franja que va mostrando los destacados. onElegir(id) elige el servicio.
    franja(el, servicios, masPedido, profNombre, onElegir){
      if (!el) return;
      clearInterval(el._t);
      const items = [];
      (servicios || []).forEach(s => this.etiquetas(s, masPedido, profNombre).forEach(([k, x]) => items.push({ id: s.id, k, x, nombre: s.nombre })));
      // Primero el automático, después los del dueño en el orden de la lista.
      items.sort((a, b) => (a.k === 'auto' ? 0 : 1) - (b.k === 'auto' ? 0 : 1));
      if (!items.length){ el.hidden = true; el.innerHTML = ''; return; }
      el.hidden = false;
      let i = 0;
      el.innerHTML = `<span class="sv-dest-ico"></span><span class="sv-dest-txt"><span class="sv-dest-k"></span><span class="sv-dest-n"></span></span>`
        + (items.length > 1 ? `<span class="sv-dest-dots">${items.map(() => '<i></i>').join('')}</span>` : '<span class="sv-dest-cta">Elegir</span>');
      const txt = el.querySelector('.sv-dest-txt');
      const pintar = () => {
        const it = items[i];
        el.querySelector('.sv-dest-ico').innerHTML = it.k === 'auto' ? FUEGO : BRILLO;
        el.querySelector('.sv-dest-k').textContent = it.x;
        el.querySelector('.sv-dest-n').textContent = it.nombre;
        el.setAttribute('aria-label', it.x + ': ' + it.nombre + '. Tocar para elegirlo');
        el.querySelectorAll('.sv-dest-dots i').forEach((d, j) => d.classList.toggle('on', j === i));
      };
      pintar();
      el.onclick = () => onElegir && onElegir(items[i].id);
      if (items.length > 1){
        el._t = setInterval(() => {
          if (document.hidden || !el.isConnected) return;
          txt.classList.add('sale');
          setTimeout(() => { i = (i + 1) % items.length; pintar(); txt.classList.remove('sale'); }, 250);
        }, 3200);
      }
    }
  };
})();
