/* Spartan Salary · empresas que se pueden elegir, con su logo. Para sumar otra: agregar un renglón acá y sus dos imágenes en img/ (y en sw.js). */
(function () {
  'use strict';
  const SS = window.SS, { esc } = SS;
  // re: cómo puede venir escrita en el recibo · img/emp-<id>.webp (entero) y img/emp-<id>-s.webp (chico, sin el nombre)
  SS.EMPRESAS = [
    { id: 'calfrac', n: 'Calfrac', re: /\bCALFRAC\b/ },
    { id: 'tenaris', n: 'Tenaris', re: /\bTENARIS\b|\bOILFIELD\s+SERVICES\b/ }
  ];
  /** Una vez cargada, la empresa del usuario solo la cambia el administrador (desde Usuarios). */
  SS.empresaFija = () => !SS.esAdmin() && !!SS.empresaDe((SS.sesion || {}).empresa);
  const norma = t => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** La empresa de la lista que corresponde a un nombre (el elegido o el del recibo), o null. */
  SS.empresaDe = t => { const x = norma(t); return SS.EMPRESAS.find(e => e.re.test(x)) || null; };
  SS.empresaNom = t => { const e = SS.empresaDe(t); return e ? e.n : String(t || ''); };
  /** Logo chico y nombre. Las que no están en la lista van solo con el nombre. */
  SS.empresaHTML = (t, px) => { const e = SS.empresaDe(t); return (e ? `<img class="emp-l" src="img/emp-${e.id}-s.webp" alt="" style="width:${px || 22}px;height:${px || 22}px">` : '') + `<span>${esc(SS.empresaNom(t))}</span>`; };
  SS.empresasTxt = () => SS.EMPRESAS.map(e => e.n).join(' o ');
  SS.campoEmpresa = (name, valor) => {
    const s = SS.empresaDe(valor);
    return `<div class="emp-ops" role="radiogroup" aria-label="Empresa">${SS.EMPRESAS.map(e => `<button type="button" role="radio" data-emp="${e.n}" aria-checked="${s === e}" class="${s === e ? 'on' : ''}"><img src="img/emp-${e.id}.webp" alt=""><b>${e.n}</b></button>`).join('')}<input type="hidden" name="${esc(name)}" value="${s ? s.n : ''}"></div>`;
  };
  /** Marca una empresa. fija: la dijo el recibo y no se cambia a mano. */
  SS.ponerEmpresa = (caja, n, fija) => {
    caja.querySelector('input').value = n || ''; caja.classList.toggle('fija', !!fija);
    caja.querySelectorAll('[data-emp]').forEach(b => { const on = b.dataset.emp === n; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.disabled = !!fija && !on; });
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-emp]'); if (b && !b.disabled) SS.ponerEmpresa(b.closest('.emp-ops'), b.dataset.emp, b.closest('.emp-ops').classList.contains('fija')); });
})();
