/* Spartan Salary · Inicio y configuración del contador. */
(function () {
  'use strict';
  /** Fecha en que se cobran las horas de un mes: el primer cobro después de que termina ese mes (mes vencido) o desde que empieza (mismo mes), según el contador. */
  function fechaCobroDe(mes) {
    const c = Object.assign({ modo: 'habil', hora: '09:00' }, (window.SS.pref || {}).contador || {});
    const [y, m] = mes.split('-').map(Number), fin = window.SS.desfasePago() ? new Date(y, m, 0, 23, 59) : new Date(y, m - 1, 1, 0, 0);
    const d = window.SS.proximoCobro(c, fin); if (!d) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const SS = window.SS, { esc, fmtPesos, fmtH, nombreMes, hoyISO, masDias, fechaLarga, MES_C } = SS;

  const TURNO_LBL = { dia: 'turno día', noche: 'turno noche', base: 'base' };

  SS.pantallas.inicio = async () => {
    const mes = SS.estado.mes || SS.mesISO();
    const v = SS.pintar('inicio', 'Inicio', 'Hola, ' + SS.primerNombre(), '<div class="solo-cel">' + SS.mesbarHTML(mes) + '</div><div id="ini"><div class="esqueleto"></div><div class="esqueleto"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mes || SS.mesISO(), m => { SS.estado.mes = m; SS.ir(); });
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); } catch (e) { SS.toast(e.message, true); }
    if (!document.getElementById('ini')) return;
    const ini = document.getElementById('ini');
    ini.innerHTML = cuerpo(mes);
    ini.addEventListener('click', e => { const a = e.target.closest('[data-dsel]'); if (a) { SS.estado.diaSel = a.dataset.dsel; SS.estado.mes = mes; } });
    graficoAnio(mes);
  };

  function cuerpo(mes) {
    const D = SS.D(), u = SS.sesion || {};
    const { liquidacion: L, sueldo: S, dias } = SS.calcularMes(mes);
    const H = L.horas, hoy = hoyISO();
    const ext50 = H.e50 + H.e50n, ext100 = H.e100 + H.e100n;
    const deuda = SS.deudaAcumulada(), totDeuda = deuda.total;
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
      return `<span class="${cls}${i === 0 ? ' hoy' : ''}"${i === 0 ? ' aria-current="date"' : ''} title="${esc(fechaLarga(f))}"><small>${'DLMMJVS'[d.getDay()]}</small><b>${d.getDate()}</b></span>`;
    }).join('');

    const dm = f => Number(f.slice(8)) + ' ' + MES_C[Number(f.slice(5, 7)) - 1].toLowerCase();
    const dmd = f => SS.DIAS[new Date(f + 'T12:00:00').getDay()].slice(0, 3) + ' ' + dm(f);
    const fc = fechaCobroDe(mes), mesL = nombreMes(mes).toLowerCase();
    const vh = L.valorHora, C = SSMotor.COEF;

    // anillo del bloque actual (día X de Y)
    const anillo = t && !vac ? (() => { const r = 18, cir = 2 * Math.PI * r, fr = t.diaDelBloque / t.largo; const col = fr < 0.5 ? 'var(--av-ok)' : fr < 0.8 ? 'var(--av-mid)' : 'var(--av-fin)';
      return `<svg class="anillo" width="64" height="64" viewBox="0 0 44 44" role="img" aria-label="Día ${t.diaDelBloque} de ${t.largo}"><circle cx="22" cy="22" r="${r}" fill="none" stroke="var(--line)" stroke-width="5"/><circle cx="22" cy="22" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(cir * fr).toFixed(1)} ${cir.toFixed(1)}" transform="rotate(-90 22 22)"/><text x="22" y="26" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${t.diaDelBloque}/${t.largo}</text></svg>`; })() : '';

    // mini calendario del mes
    const porFecha = {}; dias.forEach(c => porFecha[c.fecha] = c);
    const regs = {}; (D.dias || []).forEach(r => regs[r.fecha] = r);
    const [yy, mm] = mes.split('-').map(Number), n = new Date(yy, mm, 0).getDate(), off = (new Date(yy, mm - 1, 1).getDay() + 6) % 7;
    let celdas = '<span></span>'.repeat(off);
    const conteo = { dia: 0, noche: 0, franco: 0, ft: 0 };
    for (let d = 1; d <= n; d++) {
      const f = mes + '-' + String(d).padStart(2, '0'), x = SS.tipoDia(f), c = porFecha[f], r = regs[f], fe = SS.feriadoDe(f);
      let cat = '', et = '';
      if (SS.vacacionesEn(f)) { cat = 'vac'; et = 'Vac'; }
      else if (r && r.clase === 'licencia') { cat = 'lic'; et = 'Licencia'; }
      else if (r && r.clase === 'compensatorio') { cat = 'comp'; et = 'Compens.'; }
      else if (r && (r.clase === 'feriado' || fe)) { cat = 'fer'; et = 'Feriado'; }
      else if (r && r.clase === 'franco_trabajado') { cat = 'ft'; et = 'F. trab.'; }
      else if (r && r.clase === 'subida') { cat = 'sub'; et = 'Subida'; }
      else if (r && r.clase === 'bajada') { cat = 'baj'; et = 'Bajada'; }
      else if (c && c.total) { cat = r && r.turno === 'noche' ? 'noche' : 'dia'; et = fmtH(c.total).replace(' h', ' h'); }
      else if (fe) { cat = 'fer'; et = 'Feriado'; }
      else if (x && x.tipo === 'franco') { cat = 'franco'; et = 'Franco'; }
      else if (x) { cat = x.turno === 'noche' ? 'noche' : 'dia'; et = x.turno === 'noche' ? 'Noche' : 'Día'; }
      { const tq = r ? r.turno : c && c.total ? c.turno : x && x.tipo === 'trabajo' ? x.turno : null;
        if (cat in conteo) conteo[cat]++; else if (cat === 'sub' || cat === 'baj' || cat === 'fer') { if (tq) conteo[tq === 'noche' ? 'noche' : 'dia']++; } }
      let cls = 'mc k-' + (cat || 'nada');
      if (f > hoy && !(c && c.total)) cls += ' fut';
      if (f === hoy) cls += ' mc-hoy';
      const tu = r ? r.turno : c && c.total ? c.turno : x && x.tipo === 'trabajo' ? x.turno : null;
      const ic = tu === 'noche' ? `<i class="ci noche">${SS.ic.luna}</i>` : tu ? `<i class="ci sol">${SS.ic.sol}</i>` : '';
      const corto = { Licencia: 'Lic', 'Compens.': 'Comp', Subida: 'Sub', Bajada: 'Baj', Feriado: 'Fer', 'F. trab.': 'FT', Franco: 'Fco', Noche: 'Noc' }[et];
      celdas += `<a href="#calendario" data-dsel="${f}" class="${cls}" title="${esc(fechaLarga(f))}"><b>${d}</b>${ic}<small>${corto ? `<span class="mc-l">${esc(et)}</span><span class="mc-c">${corto}</span>` : esc(et)}</small></a>`;
    }

    // últimos días cargados
    const ult = (D.dias || []).filter(r => r.fecha <= hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5);
    const CL = { normal: 'Base', pozo: 'Pozo', subida: 'Subida', bajada: 'Bajada', feriado: 'Feriado', franco_trabajado: 'Franco trabajado', licencia: 'Licencia', compensatorio: 'Compensatorio' };
    const ALO = { casa: 'casa', hotel: 'hotel', trailer: 'tráiler' };
    const filasUlt = ult.map(r => {
      const c = porFecha[r.fecha] || {}; const vi = c.viandas ? Object.values(c.viandas).reduce((a, b) => a + b, 0) : 0;
      const col = r.clase === 'licencia' ? '#E879F9' : r.clase === 'compensatorio' ? '#2DD4BF' : r.clase === 'feriado' ? 'var(--fer)' : r.clase === 'franco_trabajado' ? 'var(--c100)' : r.clase === 'subida' || r.clase === 'bajada' ? 'var(--vac)' : 'var(--pos)';
      return `<a class="ult" href="#calendario" data-dsel="${r.fecha}"><b>${esc(dmd(r.fecha))}</b><span class="sub2">${esc([CL[r.clase] || r.clase, 'turno ' + (r.turno === 'noche' ? 'noche' : 'día'), r.lugar, ALO[r.alojamiento]].filter(Boolean).join(' · '))}</span>
        <span>${c.normales ? fmtH(c.normales) + ' normales' : '—'}</span><span>${(c.e50 || 0) + (c.e50n || 0) ? fmtH((c.e50 || 0) + (c.e50n || 0)) + ' al 50%' : '—'}</span><span>${(c.e100 || 0) + (c.e100n || 0) ? fmtH((c.e100 || 0) + (c.e100n || 0)) + ' al 100%' : '—'}</span>
        <span>${vi ? vi + (vi === 1 ? ' vianda' : ' viandas') : '—'}</span><span class="ult-e" style="color:${col}">${esc(CL[r.clase] || 'Cargado')}</span></a>`;
    }).join('');

    return `<div class="grilla ini">
    <section class="c g4 hero col" aria-labelledby="tEst">
      <div class="tit"><span class="k" id="tEst">Sueldo · horas de ${esc(mesL)}</span>${fc ? `<span class="hero-cobro">Cobro ${esc(dm(fc))}</span>` : ''}</div>
      ${S.sinEscala ? `<p class="sub ini-falta">${SS.categoriaBloqueada() ? '🔒 Tu categoría todavía no está habilitada, por eso faltan importes. <a href="#perfil?ver=bonos">Pedila con un recibo</a>.' : '⚠️ Falta el básico de tu categoría. ' + (SS.esAdmin() ? '<a href="#admin-config">Cargalo acá</a>.' : 'El administrador lo tiene que cargar.')}</p>` : ''}
      <div class="hero-m"><div><small class="k">Bruto</small><div class="big num">${fmtPesos(L.bruto)}</div></div><div class="neto"><small class="k">Neto estimado</small><div class="big num">${fmtPesos(L.neto)}</div></div></div>
      <p class="sub hero-det"><span><small>Remunerativo</small><b class="num">${fmtPesos(L.remunerativo)}</b></span><i></i><span><small>No rem.</small><b class="num">${fmtPesos(L.noRemunerativo)}</b></span><i></i><span><small>Descuentos</small><b class="num">${fmtPesos(L.descuentos.total)}</b></span></p>
      <div class="solo-web hero-mes">${SS.mesbarHTML(mes)}</div>
      <div class="hero-g">
        <a href="#francos"><small>Francos a favor</small><b class="h" style="color:var(--c100)">${pend}</b></a>
        <a href="#deuda"><small>Te deben</small><b class="h" style="color:${totDeuda > 0 ? 'var(--fer)' : 'var(--tx)'}">${totDeuda > 0 ? fmtPesos(totDeuda) : '$ 0'}</b></a>
        <a href="#recibo?m=${mes}"><small>Recibo ${esc(SS.MESES[Number(SS.masMeses(mes, SS.desfasePago()).slice(5)) - 1].toLowerCase())}</small><b class="h" style="color:${rec ? (rec.resumen.bruto - L.bruto < -1 ? 'var(--bad)' : 'var(--pos)') : 'var(--tx3)'}">${rec ? (rec.resumen.bruto - L.bruto < -1 ? 'Revisar' : 'OK') : 'Subir'}</b></a>
      </div>
    </section>
    <section class="c g4 col" aria-labelledby="tHor">
      <div class="tit"><span class="k" id="tHor">Horas del mes</span><a href="#calendario" class="sub">Ver días</a></div>
      ${SS.torta([{ n: 'Normales', v: H.normales, c: 'var(--norm)', d: 'en el básico' }, { n: 'Al 50%', v: ext50, c: 'var(--ok)', d: fmtPesos((H.e50 * C.e50 + H.e50n * C.e50n) * vh) }, { n: 'Al 100%', v: ext100, c: 'var(--c100)', d: fmtPesos((H.e100 * C.e100 + H.e100n * C.e100n) * vh) }], { titulo: 'Horas del mes', fmt: fmtH, vacio: 'Todavía no hay horas cargadas este mes.' })}
      <div class="tta-inc"><span>De esas horas:</span><span><b>${fmtH(H.e50n + H.e100n)}</b> nocturnas</span><i></i><span><b>${fmtH(H.viaje)}</b> de viaje</span></div>
      <p class="sub al-pie reparto junto" style="margin:8px 0 0"><span>${L.diasTrabajados} ${L.diasTrabajados === 1 ? 'día cargado' : 'días cargados'}</span><i></i><span>valor hora ${fmtPesos(vh, true)}</span></p>
    </section>
    <section class="c g4 col estado ${t && t.tipo === 'franco' ? 'es-franco' : ''}" aria-labelledby="tHoy">
      <div class="estado-cab">${anillo}<div><span class="k">${t ? (t.tipo === 'franco' ? 'De franco' : 'Trabajando') : 'Hoy'}</span><b class="h" id="tHoy">${esc(hoyTxt)}</b><div class="sub">${hoySub}</div></div></div>
      <div class="tira" aria-label="Próximos 14 días" style="margin-top:14px">${tira}</div>
      ${totDeuda > 0 ? `<div class="aviso-deuda"><b>Te deben ${fmtPesos(totDeuda)}</b><br><span>${deuda.favor ? 'En contra ' + fmtPesos(deuda.contra) + ' − a favor ' + fmtPesos(deuda.favor) : 'En ' + deuda.meses + (deuda.meses === 1 ? ' mes' : ' meses') + ', según tus recibos'}.</span> <a href="#deuda">Ver deuda</a></div>` : ''}
      ${t && t.tipo === 'trabajo' && !vac ? `<a class="btn ancho" style="margin-top:14px" href="#cargar?f=${hoy}">${cargadoHoy ? 'Editar el día de hoy' : 'Cargar el día de hoy'}</a>` : `<a class="btn sec ancho" style="margin-top:14px" href="#cargar?f=${hoy}">Cargar un día</a>`}
    </section>
    <section class="c g5" aria-labelledby="tCal">
      <div class="tit"><span class="k" id="tCal">${esc(nombreMes(mes))}</span><a href="#calendario" class="sub">Abrir calendario</a></div>
      <div class="ley-w ley-rep" style="margin:0 0 10px">${[['dia', 'Día'], ['noche', 'Noche'], ['franco', 'Franco'], ['fer', 'Feriado'], ['ft', 'Franco trab.'], ['lic', 'Licencia'], ['comp', 'Compensatorio'], ['sub', 'Subida'], ['baj', 'Bajada'], ['vac', 'Vacaciones']].filter(([k]) => k !== 'lic' && k !== 'comp' || celdas.includes('k-' + k + ' ') || celdas.includes('k-' + k + '"')).map(([k, n]) => `<span><i class="lc k-${k}"></i>${n}</span>`).join('')}</div>
      <div class="mcal"><span class="dn">L</span><span class="dn">M</span><span class="dn">M</span><span class="dn">J</span><span class="dn">V</span><span class="dn">S</span><span class="dn">D</span>${celdas}</div>
      <div class="cal-cnt">${[['dia', 'turno día'], ['noche', 'turno noche'], ['franco', 'de franco'], ['ft', 'franco trab.']].map(([k, n]) => `<div class="k-${k}"><b class="h">${conteo[k]}</b><span>${n}</span></div>`).join('')}</div>
    </section>
    <section class="c g7 col" aria-labelledby="tAnio">
      <div class="tit"><span class="k" id="tAnio">Horas por mes · últimos 12 meses</span><a href="#estadisticas" class="sub">Estadísticas</a></div>
      <div id="graf-anio"><div class="esqueleto" style="height:210px;margin:0"></div></div>
    </section>
    <section class="c g12" aria-labelledby="tDet">
      <details class="detalle-liq"><summary><span class="k" id="tDet">Detalle de la liquidación</span><span class="sub dl-r"><span class="r-b">Bruto <b class="dl-b">${fmtPesos(L.bruto)}</b></span><i class="r-p1"></i><span class="r-d">Descuentos <b class="dl-d">${fmtPesos(L.descuentos.total)}</b></span><i></i><span class="r-n">Neto <b class="dl-n">${fmtPesos(L.neto)}</b></span></span><span class="dl-v"><span class="dl-mas">Ver detalles</span><span class="dl-menos">Ocultar detalles</span></span></summary>
      <div class="det2"><div><p class="k">Haberes</p>
        ${fila('Básico', L.montos.basico)}${L.montos.antiguedad ? fila('Antigüedad', L.montos.antiguedad) : ''}${fila('Paz social', L.montos.pazSocial)}${fila('Adicional torre/campo', L.montos.adicionalCampo)}
        ${fila('Extras 50% (' + fmtH(H.e50) + ')', L.montos.e50)}${fila('Extras 50% nocturnas (' + fmtH(H.e50n) + ')', L.montos.e50n)}
        ${fila('Extras 100% (' + fmtH(H.e100) + ')', L.montos.e100)}${fila('Extras 100% nocturnas (' + fmtH(H.e100n) + ')', L.montos.e100n)}
        ${fila('Desarraigo (' + (L.desarraigo.dias10 + L.desarraigo.dias20) + ' días)', L.montos.desarraigo)}${L.montos.bonos ? fila('Bonos', L.montos.bonos) : ''}${L.licencia ? fila('Licencia (' + L.licencia.dias + (L.licencia.dias === 1 ? ' día' : ' días') + ')', L.licencia.pago) + fila('Días no trabajados por licencia', L.licencia.descuento) : ''}${fila('Presentismo', L.montos.presentismo)}${L.montos.complPres ? fila('Complemento presentismo trimestral', L.montos.complPres) : ''}
        ${fila('<b>Remunerativo</b>', L.remunerativo)}
        ${fila('Viandas (' + Object.values(L.viandas).reduce((a, b) => a + b, 0) + ')', L.noRemunerativo - (S.noRemFijos || 0))}${S.noRemFijos ? fila('No remunerativos fijos', S.noRemFijos) : ''}
        ${fila('<b>Bruto</b>', L.bruto)}</div>
      <div><p class="k">Descuentos</p>
        ${L.descuentos.items.map(x => fila(esc(x.nombre) + ' <span class="sub">' + SS.fmtN(x.pct) + '% de ' + fmtPesos(x.base) + '</span>', -x.monto)).join('')}
        ${fila('<b>Total descuentos</b>', -L.descuentos.total)}
        <div class="fila neto-f"><span><b>Neto estimado</b></span><b class="num">${fmtPesos(L.neto)}</b></div>
        <p class="sub">Estimación con tus días cargados.${L.descuentos.conTope ? ' Jubilación, PAMI y obra social van sobre el tope.' : ''} No incluye el impuesto a las ganancias.</p></div></div>
      </details>
    </section>
    <section class="c g12" aria-labelledby="tUlt">
      <div class="tit"><span class="k" id="tUlt">Últimos días cargados</span><a href="#calendario" class="sub">Ver todos</a></div>
      ${filasUlt || '<p class="vacio">Todavía no cargaste días.</p>'}
    </section>
    </div>`;
  }
  async function graficoAnio(mes) {
    const el = document.getElementById('graf-anio'); if (!el) return;
    try {
      const M = await SS.resumenMeses(SS.masMeses(mes, -11), 12);
      if (!document.getElementById('graf-anio')) return;
      const tot = M.reduce((s, m) => s + m.normales + m.e50 + m.e100, 0), mejor = M.slice().sort((a, b) => (b.normales + b.e50 + b.e100) - (a.normales + a.e50 + a.e100))[0];
      el.innerHTML = SS.barras(M, [{ k: 'normales', n: 'Normales', c: 'var(--norm)' }, { k: 'e50', n: 'Al 50%', c: 'var(--ok)' }, { k: 'e100', n: 'Al 100%', c: 'var(--c100)' }], { ancho: innerWidth < 700 ? 400 : 760, alto: innerWidth < 700 ? 280 : 300, titulo: 'Horas por mes', fmt: v => SS.fmtN(v, 0) + ' h' })
        + `<p class="sub reparto junto" style="margin:6px 0 0"><span>${SS.fmtN(tot, 0)} h en 12 meses</span>${mejor && tot ? '<i></i><span>Mejor mes: ' + esc(mejor.etiqueta.slice(0, 3).toLowerCase() + '. ' + mejor.etiqueta.slice(-4)) + '</span><i class="solo-web"></i><span class="solo-web">' + SS.fmtN(mejor.normales + mejor.e50 + mejor.e100, 0) + ' h ese mes</span>' : ''}</p>`;
    } catch (e) { el.innerHTML = '<p class="sub">No se pudo cargar el gráfico.</p>'; }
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
        cerrar(); SS.sincronizarCobro(); SS.ir(); SS.toast('Contador guardado');
      }
    });
  };
})();
