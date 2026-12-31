/* Spartan Salary · selectores propios: elegir una fecha (día, mes y año) y los días que entran en cada recibo. */
(function () {
  'use strict';
  const SS = window.SS, { esc, pad, MES_C, MESES, diasDelMes, masMeses } = SS;
  const semana = () => matchMedia('(min-width: 1024px)').matches ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const huecos = mes => { const d = new Date(mes + '-01T12:00:00').getDay(); return matchMedia('(min-width: 1024px)').matches ? (d + 6) % 7 : d; };
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1), nMes = i => mayus(String(MESES[i]).toLowerCase());

  function ventana(html, clase) {
    const fondo = document.createElement('div'); fondo.className = 'mespick-fondo';
    fondo.innerHTML = `<div class="mespick ${clase || ''}" role="dialog" aria-modal="true">${html || ''}</div>`;
    const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc1, true); };
    const esc1 = e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } };
    fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
    document.addEventListener('keydown', esc1, true); document.body.appendChild(fondo);
    return { p: fondo.firstElementChild, cerrar };
  }

  /** Elige una fecha: se toca el título para ir al mes o al año, así una fecha vieja se encuentra en tres toques. */
  SS.elegirFecha = (o, alElegir) => {
    const hoy = SS.hoyISO(), val = o.valor || '', max = o.max || '9999-12-31', min = o.min || '1950-01-01';
    let mes = (val || (hoy > max ? max : hoy)).slice(0, 7), vista = val ? 'dia' : 'anio', base = Number(mes.slice(0, 4)) - 11;
    const { p, cerrar } = ventana('', 'fpick');
    const cab = (t, sig) => `<div class="anio"><button type="button" class="btn-ic" data-p="-1" aria-label="Anterior">${SS.ic.izq}</button>${sig ? `<button type="button" class="fp-t" data-v="${sig}">${t}<i>▾</i></button>` : `<span>${t}</span>`}<button type="button" class="btn-ic" data-p="1" aria-label="Siguiente">${SS.ic.der}</button></div>`;
    const pintar = () => {
      const [a, m] = mes.split('-').map(Number); let h = `<b class="fp-tit">${esc(o.titulo || 'Elegí la fecha')}</b>`;
      if (vista === 'anio') h += cab(base + ' a ' + (base + 11)) + `<div class="meses">${Array.from({ length: 12 }, (_, i) => base + i).map(x => `<button type="button" data-a="${x}" class="${x === a ? 'on' : ''}"${x + '-12-31' < min || x + '-01-01' > max ? ' disabled' : ''}>${x}</button>`).join('')}</div>`;
      else if (vista === 'mes') h += cab(a, 'anio') + `<div class="meses">${MES_C.map((n, i) => { const x = a + '-' + pad(i + 1); return `<button type="button" data-m="${x}" class="${x === mes ? 'on' : ''}"${x + '-31' < min || x + '-01' > max ? ' disabled' : ''}>${n}</button>`; }).join('')}</div>`;
      else h += cab(nMes(m - 1) + ' ' + a, 'mes') + `<div class="fp-d">${semana().map(d => `<span>${d}</span>`).join('')}${'<i></i>'.repeat(huecos(mes))}${Array.from({ length: diasDelMes(mes) }, (_, i) => { const f = mes + '-' + pad(i + 1); return `<button type="button" data-d="${f}" class="${f === val ? 'on' : ''}${f === hoy ? ' hoy' : ''}"${f < min || f > max ? ' disabled' : ''}>${i + 1}</button>`; }).join('')}</div>`;
      p.innerHTML = h;
    };
    pintar();
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.p) { const n = Number(b.dataset.p); if (vista === 'anio') base += 12 * n; else mes = masMeses(mes, vista === 'mes' ? 12 * n : n); return pintar(); }
      if (b.dataset.v) { vista = b.dataset.v; if (vista === 'anio') base = Number(mes.slice(0, 4)) - 11; return pintar(); }
      if (b.dataset.a) { mes = b.dataset.a + mes.slice(4); vista = 'mes'; return pintar(); }
      if (b.dataset.m) { mes = b.dataset.m; vista = 'dia'; return pintar(); }
      if (b.dataset.d) { cerrar(); alElegir(b.dataset.d); }
    });
  };
  /** Campo de fecha con el selector propio. Guarda el valor en un input oculto (name) y avisa con "input". */
  SS.fechaTxt = f => f ? Number(f.slice(8)) + ' de ' + String(MESES[Number(f.slice(5, 7)) - 1]).toLowerCase() + ' de ' + f.slice(0, 4) : '';
  SS.campoFecha = (name, valor, o) => `<button type="button" class="in fp-in${valor ? '' : ' vacia'}" data-fp="${esc(name)}" data-max="${esc((o || {}).max || '')}" data-tit="${esc((o || {}).titulo || '')}" aria-haspopup="dialog"><span>${valor ? SS.fechaTxt(valor) : 'Elegir fecha'}</span>${SS.ic.cal}</button><input type="hidden" name="${esc(name)}" value="${esc(valor || '')}">`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fp]'); if (!b) return;
    const inp = b.nextElementSibling;
    SS.elegirFecha({ valor: inp.value, max: b.dataset.max, titulo: b.dataset.tit }, f => { inp.value = f; b.classList.remove('vacia'); b.querySelector('span').textContent = SS.fechaTxt(f); inp.dispatchEvent(new Event('input', { bubbles: true })); });
  });

  /** Días que entran en cada recibo. Se elige el día de inicio o el de fin; el otro se acomoda solo, para que no quede ningún día afuera ni repetido. */
  SS.corteTxt = c => c > 1 ? `Del ${c} al ${c - 1} del mes siguiente` : 'Del 1 al último día del mes';
  SS.elegirCorte = (corte, alElegir) => {
    const m1 = SS.mesISO(), m2 = masMeses(m1, 1); let c = corte > 1 ? corte : 16, paso = 'ini';
    const { p, cerrar } = ventana('', 'fpick fp-corte');
    const grilla = (mes, cual) => `<div class="fp-m"><b>${nMes(Number(mes.slice(5)) - 1)}</b><div class="fp-d">${semana().map(d => `<span>${d}</span>`).join('')}${'<i></i>'.repeat(huecos(mes))}${Array.from({ length: diasDelMes(mes) }, (_, i) => {
      const d = i + 1, dentro = cual === 'ini' ? d >= c : d < c, punta = cual === 'ini' ? d === c : d === c - 1, elegible = cual === paso && (cual === 'ini' ? d >= 2 && d <= 28 : d <= 27);
      return `<button type="button" data-d="${d}" data-c="${cual}" class="${dentro ? 'den' : ''}${punta ? ' on ' + cual : ''}"${elegible ? '' : ' disabled'}>${d}</button>`;
    }).join('')}</div></div>`;
    const pintar = () => {
      p.innerHTML = `<b class="fp-tit">Días que entran en cada recibo</b>
        <div class="fp-pasos"><button type="button" data-paso="ini" class="${paso === 'ini' ? 'on' : ''}"><small>Inicio</small><b>Día ${c}</b></button><i>${SS.ic.der}</i><button type="button" data-paso="fin" class="${paso === 'fin' ? 'on' : ''}"><small>Fin</small><b>Día ${c - 1}</b></button></div>
        <p class="sub fp-ay">${paso === 'ini' ? 'Tocá el primer día que entra.' : 'Tocá el último día que entra, ya en el mes siguiente.'} El otro se acomoda solo.</p>
        <div class="fp-dos">${grilla(m1, 'ini')}${grilla(m2, 'fin')}</div>
        <div class="acciones"><button type="button" class="btn sec" data-no>Cancelar</button><button type="button" class="btn" data-si>Usar estos días</button></div>`;
    };
    pintar();
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.paso) { paso = b.dataset.paso; return pintar(); }
      if ('no' in b.dataset) return cerrar();
      if ('si' in b.dataset) { cerrar(); return alElegir(c); }
      if (b.dataset.d) { c = b.dataset.c === 'ini' ? Number(b.dataset.d) : Number(b.dataset.d) + 1; if (paso === 'ini') paso = 'fin'; pintar(); }
    });
  };
})();
