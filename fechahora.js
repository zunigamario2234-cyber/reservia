// Elegir día y hora en reservar.html y club.html.
//   · Una tira con los próximos días, cada uno con lo que le queda libre
//     ("Libre", "Pocas", "Lleno", "Cerrado"). El mes completo queda a mano
//     detrás de "Ver mes".
//   · Las horas se agrupan por parte del día (mañana, tarde, noche) y solo se
//     ven las libres; arriba se dice cuál es la primera.
// Los botones de hora no cambian (siguen siendo .horario-btn con la hora como
// texto): esto solo los ordena y les da forma.
(function(){
  const css = `
.fh-cab{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:-4px 0 10px}
.fh-mes{font-size:13px;color:var(--texto-suave)}
.fh-vermes{background:none;border:0;padding:4px 0;font:inherit;font-size:12.5px;font-weight:600;color:var(--acento);cursor:pointer}
.fh-vermes:focus-visible,.fh-dia:focus-visible{outline:2px solid var(--acento);outline-offset:2px}
.fh-tira{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;padding:2px 2px 8px;margin:0 -2px;scrollbar-width:none}
.fh-tira::-webkit-scrollbar{display:none}
.fh-dia{flex:0 0 auto;width:62px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 0 9px;border-radius:16px;border:1px solid var(--borde-2);background:transparent;color:var(--texto);font:inherit;cursor:pointer;transition:border-color .15s,background .15s}
.fh-dia:hover:not(:disabled){border-color:var(--borde-fuerte)}
.fh-dia small{font-size:11px;color:var(--texto-suave);text-transform:capitalize;line-height:1.2}
.fh-dia b{font-family:'Familjen Grotesk','Hanken Grotesk',system-ui,sans-serif;font-size:22px;font-weight:600;line-height:1.1;font-variant-numeric:tabular-nums}
.fh-dia i{font-style:normal;font-size:10px;line-height:1.2;color:var(--texto-suave);display:flex;align-items:center;gap:4px;min-height:12px}
.fh-dia i::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.fh-dia i:empty::before{display:none}
.fh-dia.libre i{color:var(--acento)}
.fh-dia.pocas i{color:#C98A1B}
.fh-dia.lleno,.fh-dia.cerrado{opacity:.5}
.fh-dia.cerrado{cursor:default;border-style:dashed}
.fh-dia.sel{background:var(--acento);border-color:var(--acento);color:var(--texto-sobre-acento)}
.fh-dia.sel small,.fh-dia.sel i{color:var(--texto-sobre-acento);opacity:.85}
.fh-mes-wrap{margin-top:12px;padding-top:12px;border-top:1px solid var(--borde)}
.fh-grupos{display:flex;flex-direction:column;gap:16px}
.fh-grupo-h{display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px;color:var(--texto-suave);margin-bottom:8px}
.fh-grupo-h b{color:var(--texto);font-weight:600;font-size:13px}
.fh-grupo-l{display:flex;flex-wrap:wrap;gap:8px}
.fh-grupos .horario-btn{min-height:42px;padding:0 14px;min-width:72px;border-radius:12px;border:1px solid var(--borde-2);font-family:'Familjen Grotesk','Hanken Grotesk',system-ui,sans-serif;font-size:15px;font-weight:500;color:var(--texto);font-variant-numeric:tabular-nums}
.fh-grupos .horario-btn:disabled{display:none}
.fh-grupos .horario-btn.selected{background:var(--acento);border-color:var(--acento);color:var(--texto-sobre-acento);font-weight:600}
.fh-primera{font-size:12.5px;color:var(--texto-suave);margin:-2px 0 14px}
.fh-primera b{color:var(--texto);font-family:'Familjen Grotesk','Hanken Grotesk',system-ui,sans-serif}
.horarios.fh-ok{display:block}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const DIAS = ['dom','lun','mar','mié','jue','vie','sáb'];
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const mesNom = f => { const d = new Date(f + 'T12:00:00'); return MESES[d.getMonth()] + ' ' + d.getFullYear(); };

  window.FechaHora = {
    fechas(desde, n){
      const [y, m, d] = desde.split('-').map(Number), out = [];
      for (let i = 0; i < n; i++) out.push(ymd(new Date(y, m - 1, d + i)));
      return out;
    },
    // info(f) → { cerrado, libres } (libres null = aún no se sabe)
    tira(el, { desde, n = 21, sel, info, onElegir, mesEl }){
      if (!el) return;
      const fs = this.fechas(desde, n);
      el.innerHTML = fs.map((f, i) => {
        const x = info(f) || {}, d = new Date(f + 'T12:00:00');
        let cls = '', est = '';
        if (x.cerrado){ cls = 'cerrado'; est = 'Cerrado'; }
        else if (x.libres === 0){ cls = 'lleno'; est = 'Lleno'; }
        else if (x.libres != null && x.libres <= 3){ cls = 'pocas'; est = x.libres === 1 ? 'Queda 1' : 'Pocas'; }
        else if (x.libres != null){ cls = 'libre'; est = 'Libre'; }
        const top = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : DIAS[d.getDay()];
        const etq = `${top} ${d.getDate()}${est ? ', ' + est.toLowerCase() : ''}`;
        return `<button type="button" class="fh-dia ${cls}${f === sel ? ' sel' : ''}" data-f="${f}" ${x.cerrado ? 'disabled' : ''} aria-pressed="${f === sel}" aria-label="${etq}"><small>${top}</small><b>${d.getDate()}</b><i>${est}</i></button>`;
      }).join('');
      el.querySelectorAll('.fh-dia:not(:disabled)').forEach(b => b.onclick = () => onElegir(b.dataset.f));
      if (mesEl) mesEl.textContent = mesNom(sel && fs.includes(sel) ? sel : fs[0]);
      const s = el.querySelector('.fh-dia.sel');
      if (s && !el._centrado){ el._centrado = true; s.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      if (!el._scroll && mesEl){
        el._scroll = true;
        el.addEventListener('scroll', () => {
          const r = el.getBoundingClientRect();
          const prim = [...el.children].find(c => c.getBoundingClientRect().right > r.left + 20);
          if (prim) mesEl.textContent = mesNom(prim.dataset.f);
        }, { passive: true });
      }
    },
    // Agrupa los .horario-btn de la lista por mañana, tarde y noche.
    agrupar(lista){
      if (!lista) return;
      const btns = [...lista.querySelectorAll('.horario-btn')];
      if (!btns.length){ lista.classList.remove('fh-ok'); return; }
      const min = b => { const [h, m] = b.textContent.trim().split(':').map(Number); return h * 60 + (m || 0); };
      const grupos = [['Mañana', 0, 720], ['Tarde', 720, 1140], ['Noche', 1140, 1440]];
      const libres = btns.filter(b => !b.disabled);
      const wrap = document.createElement('div'); wrap.className = 'fh-grupos';
      grupos.forEach(([nom, a, z]) => {
        const del = btns.filter(b => { const m = min(b); return m >= a && m < z; });
        const n = del.filter(b => !b.disabled).length;
        if (!n){ if (del.length){ const g = document.createElement('div'); g.hidden = true; del.forEach(b => g.appendChild(b)); wrap.appendChild(g); } return; }
        const g = document.createElement('div'); g.className = 'fh-grupo';
        g.innerHTML = `<div class="fh-grupo-h"><b>${nom}</b><span>${n} ${n === 1 ? 'hora libre' : 'horas libres'}</span></div><div class="fh-grupo-l"></div>`;
        del.forEach(b => g.lastElementChild.appendChild(b));
        wrap.appendChild(g);
      });
      lista.innerHTML = '';
      if (libres.length){
        const p = document.createElement('div'); p.className = 'fh-primera';
        p.innerHTML = `Primera hora libre: <b>${libres[0].textContent.trim()}</b>`;
        lista.appendChild(p);
      } else {
        const p = document.createElement('div'); p.className = 'no-horarios';
        p.textContent = 'Este día ya no tiene horas libres. Prueba con otro.';
        lista.appendChild(p);
      }
      lista.appendChild(wrap);
      lista.classList.add('fh-ok');
    }
  };
})();
