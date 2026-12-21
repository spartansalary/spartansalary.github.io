/* Spartan Salary · Inicio y configuración del contador. */
(function () {
  'use strict';
  /** Fecha en que se cobran las horas de un mes: el primer cobro después de que termina ese mes (mes vencido), según el contador. */
  function fechaCobroDe(mes) {
    const c = Object.assign({ modo: 'habil', hora: '09:00' }, (window.SS.pref || {}).contador || {});
    const [y, m] = mes.split('-').map(Number), fin = new Date(y, m, 0, 23, 59);
    const d = window.SS.proximoCobro(c, fin); if (!d) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const SS = window.SS, { esc, fmtPesos, fmtH, nombreMes, hoyISO, masDias, fechaLarga, MES_C } = SS;

  const TURNO_LBL = { dia: 'turno día', noche: 'turno noche', base: 'base' };

  SS.pantallas.inicio = async () => {
    const mes = SS.estado.mes || SS.mesISO();
    const v = SS.pintar('inicio', 'Inicio', 'Hola, ' + SS.primerNombre(), SS.mesbarHTML(mes) + '<div id="ini"><div class="esqueleto"></div><div class="esqueleto"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mes || SS.mesISO(), m => { SS.estado.mes = m; SS.ir(); });
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); } catch (e) { SS.toast(e.message, true); }
    if (!document.getElementById('ini')) return;
    document.getElementById('ini').innerHTML = cuerpo(mes);
  };

  function cuerpo(mes) {
    const D = SS.D(), u = SS.sesion || {};
    const { liquidacion: L, sueldo: S, dias } = SS.calcularMes(mes);
    const H = L.horas, hoy = hoyISO();
    const ext50 = H.e50 + H.e50n, ext100 = H.e100 + H.e100n;
    const deuda = (D.deuda || []).filter(d => d.estado === 'pendiente');
    const totDeuda = deuda.reduce((s, d) => s + d.monto, 0), horasDeuda = deuda.reduce((s, d) => s + d.horas, 0);
    const rec = (D.recibos || []).find(r => r.periodo === mes);
    const pend = (D.francos || []).filter(f => f.estado === 'pendiente').length;

    // hoy según el diagrama
    const t = SS.tipoDia(hoy), fer = SS.feriadoDe(hoy), vac = SS.vacacionesEn(hoy);
    const cargadoHoy = (D.dias || []).some(d => d.fecha === hoy);
    let hoyTxt = 'Sin diagrama cargado', hoySub = '<a href="#diagrama">Cargá tu diagrama</a> para que la app sepa cuándo trabajás.';
    if (vac) { hoyTxt = 'Estás de vacaciones'; hoySub = 'Hasta el ' + SS.fechaCorta(vac.hasta) + '. ¡A descansar!'; }
    else if (t && t.tipo === 'franco') {
      let n = 0; while (n < 60 && (SS.tipoDia(masDias(hoy, n + 1)) || {}).tipo === 'franco') n++;
      hoyTxt = 'Estás de franco'; hoySub = 'Día ' + t.diaDelBloque + ' de ' + t.largo + '. Subís en ' + (t.largo - t.diaDelBloque + 1) + (t.largo - t.diaDelBloque + 1 === 1 ? ' día' : ' días') + '.';
    } else if (t) { hoyTxt = 'Hoy trabajás · ' + TURNO_LBL[t.turno]; hoySub = (t.primero ? 'Día de subida · ' : '') + 'Día ' + t.diaDelBloque + ' de ' + t.largo + (fer ? ' · Feriado: ' + esc(fer.nombre) : ''); }

    const tira = Array.from({ length: 14 }, (_, i) => {
      const f = masDias(hoy, i), x = SS.tipoDia(f), d = new Date(f + 'T12:00:00');
      const cls = !x ? '' : x.tipo === 'franco' ? 'tf' : x.turno === 'noche' ? 'tn' : 'tr';
      return `<span class="${cls}" title="${esc(fechaLarga(f))}">${'DLMMJVS'[d.getDay()]}<br>${d.getDate()}</span>`;
    }).join('');

    const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
    const totH = H.normales + ext50 + ext100;
    return `<div class="grilla">
    <section class="c g8" aria-labelledby="tEst">
      <div class="tit"><h3 id="tEst">Sueldo estimado · horas de ${esc(nombreMes(mes).toLowerCase())}</h3><span class="tag">${esc(SS.CAT_LBL(u.categoria))}</span></div>
      ${(() => { const fc = fechaCobroDe(mes); return fc ? `<p class="cobro-de">💵 Se cobra el <b>${esc(SS.fechaLarga(fc).toLowerCase())}</b>${fc.slice(0, 4) !== mes.slice(0, 4) ? ' de ' + fc.slice(0, 4) : ''} <span class="sub">· mes vencido</span></p>` : ''; })()}
      ${S.sinEscala ? `<p class="sub" style="margin:0 0 10px">⚠️ Todavía no hay básico cargado para tu categoría en este mes. ${SS.esAdmin() ? '<a href="#admin-config">Cargalo acá</a>.' : 'El administrador lo tiene que cargar.'}</p>` : ''}
      <div class="montos-ini"><div><small class="k">Bruto</small><div class="big num">${fmtPesos(L.bruto)}</div></div>
        <div class="neto"><small class="k">Neto estimado</small><div class="big num">${fmtPesos(L.neto)}</div><small class="sub">− ${fmtPesos(L.descuentos.total)} de descuentos</small></div></div>
      <p class="sub" style="margin:4px 0 12px">${L.diasTrabajados ? 'Bruto estimado con ' + L.diasTrabajados + (L.diasTrabajados === 1 ? ' día cargado' : ' días cargados') : 'Sin días cargados: solo básico y fijos'} · valor hora ${fmtPesos(L.valorHora, true)}</p>
      <div class="barra-h" aria-hidden="true"><i style="width:${pct(H.normales, totH)}%;background:var(--norm)"></i><i style="width:${pct(ext50, totH)}%;background:var(--ok)"></i><i style="width:${pct(ext100, totH)}%;background:var(--c100)"></i></div>
      <div class="mini" style="margin-top:12px">
        <div><b class="num">${SS.fmtN(H.normales)}</b><small><span class="pt" style="background:var(--norm)"></span> Normales</small></div>
        <div><b class="num">${SS.fmtN(ext50)}</b><small><span class="pt" style="background:var(--ok)"></span> Extras 50%</small></div>
        <div><b class="num">${SS.fmtN(ext100)}</b><small><span class="pt" style="background:var(--c100)"></span> Extras 100%</small></div>
        <div><b class="num">${SS.fmtN(L.nocturnas)}</b><small>Nocturnas</small></div>
      </div>
      <details style="margin-top:12px"><summary class="k" style="cursor:pointer">Ver detalle</summary>
        ${fila('Básico', L.montos.basico)}${L.montos.antiguedad ? fila('Antigüedad', L.montos.antiguedad) : ''}${fila('Paz social', L.montos.pazSocial)}${fila('Adicional torre/campo', L.montos.adicionalCampo)}
        ${fila('Extras 50% (' + fmtH(H.e50) + ')', L.montos.e50)}${fila('Extras 50% nocturnas (' + fmtH(H.e50n) + ')', L.montos.e50n)}
        ${fila('Extras 100% (' + fmtH(H.e100) + ')', L.montos.e100)}${fila('Extras 100% nocturnas (' + fmtH(H.e100n) + ')', L.montos.e100n)}
        ${fila('Desarraigo (' + (L.desarraigo.dias10 + L.desarraigo.dias20) + ' días)', L.montos.desarraigo)}${L.montos.bonos ? fila('Bonos', L.montos.bonos) : ''}${fila('Presentismo', L.montos.presentismo)}
        ${fila('<b>Remunerativo</b>', L.remunerativo)}
        ${fila('Viandas (' + Object.values(L.viandas).reduce((a, b) => a + b, 0) + ')', L.noRemunerativo - (S.noRemFijos || 0))}${S.noRemFijos ? fila('No remunerativos fijos', S.noRemFijos) : ''}
        ${fila('<b>Bruto</b>', L.bruto)}
        <p class="k" style="margin:16px 0 4px">Descuentos</p>
        ${L.descuentos.items.map(x => fila(esc(x.nombre) + ' <span class="sub">' + SS.fmtN(x.pct) + '% de ' + fmtPesos(x.base) + '</span>', -x.monto)).join('')}
        ${fila('<b>Total descuentos</b>', -L.descuentos.total)}
        ${fila('<b>Neto estimado</b>', L.neto)}
        <p class="sub">Es una estimación con tus días cargados.${L.descuentos.conTope ? ' Jubilación, PAMI y obra social se calculan sobre el tope.' : ''} No incluye el impuesto a las ganancias, que cambia mucho de un mes a otro.</p>
      </details>
    </section>
    <section class="c g4" aria-labelledby="tHoy">
      <div class="tit"><h3 id="tHoy">${esc(hoyTxt)}</h3></div>
      <p class="sub" style="margin:0 0 12px">${hoySub}</p>
      <div class="tira" aria-label="Próximos 14 días">${tira}</div>
      <div class="leyenda"><span><i class="pt" style="background:var(--ok)"></i>Día</span><span><i class="pt" style="background:var(--norm)"></i>Noche</span><span><i class="pt" style="background:var(--franco)"></i>Franco</span></div>
      ${t && t.tipo === 'trabajo' && !vac ? `<a class="btn ancho" style="margin-top:14px" href="#cargar?f=${hoy}">${cargadoHoy ? 'Editar el día de hoy' : 'Cargar el día de hoy'}</a>` : `<a class="btn sec ancho" style="margin-top:14px" href="#cargar?f=${hoy}">Cargar un día</a>`}
    </section>
    <section class="c g4">
      <div class="tit"><h3>Horas adeudadas</h3><a href="#deuda" class="sub">Ver todo</a></div>
      <div class="big num ${totDeuda > 0 ? 'neg' : ''}" style="font-size:26px">${fmtPesos(totDeuda)}</div>
      <p class="sub" style="margin:4px 0 0">${deuda.length ? fmtH(horasDeuda) + ' en ' + deuda.length + (deuda.length === 1 ? ' concepto pendiente' : ' conceptos pendientes') : 'No te deben nada. 💪'}</p>
    </section>
    <section class="c g4">
      <div class="tit"><h3>Recibo de ${esc(SS.MESES[Number(SS.masMeses(mes, 1).slice(5)) - 1])}</h3><a href="#recibo?m=${mes}" class="sub">${rec ? 'Ver' : 'Subir'}</a></div>
      ${rec ? `<div class="fila"><span>Bruto del recibo</span><b class="num">${fmtPesos(rec.resumen.bruto)}</b></div><div class="fila"><span>Estimado por la app</span><b class="num">${fmtPesos(L.bruto)}</b></div>
        <div class="fila"><span>Diferencia</span><b class="num ${rec.resumen.bruto - L.bruto < -1 ? 'neg' : 'pos'}">${fmtPesos(rec.resumen.bruto - L.bruto)}</b></div>`
        : `<p class="sub" style="margin:0">Cuando cobres, subí el PDF y la app lo compara con tus horas.</p>`}
    </section>
    <section class="c g4">
      <div class="tit"><h3>Francos</h3><a href="#francos" class="sub">Ver</a></div>
      <p style="margin:0;font-size:14px">${pend ? `Tenés <b>${pend}</b> ${pend === 1 ? 'franco compensatorio pendiente' : 'francos compensatorios pendientes'}.` : 'No tenés francos compensatorios pendientes.'}</p>
      <a class="btn sec chico" style="margin-top:12px" href="#francos?nuevo=1">Registrar franco trabajado</a>
    </section>
    </div>`;
  }
  const fila = (n, v) => `<div class="fila"><span>${n}</span><b class="num">${fmtPesos(v)}</b></div>`;

  // ---------- configuración del contador (igual que Finance) ----------
  SS.pantallas.contador = () => {
    const c = Object.assign({ activo: true, nombre: 'Próximo cobro', modo: 'dia', dia: 5, dia2: 20, hora: '09:00' }, SS.pref.contador || {});
    const { h, cerrar } = SS.hoja(`<h2>Contador</h2>
      <label class="campo"><span>Nombre</span><input class="in" name="nombre" maxlength="24" value="${esc(c.nombre)}"></label>
      <div class="campo"><span class="k" style="display:block;margin-bottom:6px">¿Cuándo cobrás?</span>
        <div class="segs" style="flex-wrap:wrap">${[['dia', 'Un día del mes'], ['dos', 'Dos veces'], ['habil', 'Último día hábil']].map(([k, n]) => `<button type="button" class="seg${c.modo === k ? ' on' : ''}" data-modo="${k}">${n}</button>`).join('')}</div></div>
      <div class="segs" id="cDias"><label class="campo" style="flex:1"><span>Día</span><input class="in" type="number" min="1" max="31" name="dia" value="${c.dia}"></label>
        <label class="campo" style="flex:1" id="cDia2"><span>Segundo día</span><input class="in" type="number" min="1" max="31" name="dia2" value="${c.dia2}"></label></div>
      <label class="campo"><span>Hora</span><input class="in" type="time" name="hora" value="${esc(c.hora)}"></label>
      <div class="acciones"><button class="btn peligro" data-quitar>Quitar contador</button></div>
      <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-guardar>Guardar</button></div>`);
    let modo = c.modo;
    const ver = () => { h.querySelector('#cDias').style.display = modo === 'habil' ? 'none' : ''; h.querySelector('#cDia2').style.display = modo === 'dos' ? '' : 'none'; };
    ver();
    if (!c.activo) h.querySelector('[data-quitar]').textContent = 'Mostrar el contador';
    h.addEventListener('click', e => {
      const m = e.target.closest('[data-modo]'); if (m) { modo = m.dataset.modo; h.querySelectorAll('[data-modo]').forEach(x => x.classList.toggle('on', x === m)); ver(); }
      if (e.target.closest('[data-quitar]')) { SS.guardarPref({ contador: Object.assign({}, c, { activo: !c.activo }) }); cerrar(); SS.ir(); }
      if (e.target.closest('[data-guardar]')) {
        const q = n => h.querySelector(`[name=${n}]`).value;
        const dia = Math.min(31, Math.max(1, Number(q('dia')) || 1)), dia2 = Math.min(31, Math.max(1, Number(q('dia2')) || 1));
        SS.guardarPref({ contador: { activo: true, nombre: q('nombre').trim() || 'Próximo cobro', modo, dia, dia2, hora: q('hora') || '09:00' } });
        cerrar(); SS.ir(); SS.toast('Contador guardado');
      }
    });
  };
})();
