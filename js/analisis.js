/* Spartan Salary · estadísticas, comparativas, aumentos y paritarias, vacaciones y aguinaldo. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtPesos, fmtH, nombreMes, MES_C, MESES, fechaCorta, masMeses } = SS;
  const SERIES_H = [{ k: 'normales', n: 'Normales', c: '#5B8DEF' }, { k: 'e50', n: 'Extras 50%', c: '#2EB82E' }, { k: 'e100', n: 'Extras 100%', c: '#E07B2C' }];

  /** Resumen de cada mes de un rango, con el motor. */
  async function meses(desde, n) {
    const lista = Array.from({ length: n }, (_, i) => masMeses(desde, i));
    const { dias } = await SS.api('historial', masMeses(desde, -1), lista[lista.length - 1]);
    const D = SS.D();
    const recibos = {}; (D.recibos || []).forEach(r => recibos[r.periodo] = r);
    return lista.map(m => {
      const c = SS.calcularMes(m, dias), L = c.liquidacion, H = L.horas;
      const hay = L.diasTrabajados > 0;   // un mes sin días cargados no se estima (si no, sumaría solo el básico)
      return { mes: m, etiqueta: nombreMes(m), corto: MES_C[Number(m.slice(5)) - 1], normales: H.normales, e50: H.e50 + H.e50n, e100: H.e100 + H.e100n, noct: L.nocturnas,
        dias: L.diasTrabajados, bruto: hay ? L.bruto : 0, rem: hay ? L.remunerativo : 0, recibo: recibos[m] ? recibos[m].resumen.bruto : null, valorHora: L.valorHora };
    });
  }
  SS.resumenMeses = meses;

  // ================= ESTADÍSTICAS =================
  SS.pantallas.estadisticas = async () => {
    const anio = SS.estado.anioEst || String(new Date().getFullYear());
    const v = SS.pintar('estadisticas', 'Estadísticas', 'Año ' + anio, SS.mesbarHTML(anio + '-01', true) + '<div id="es"><div class="esqueleto" style="height:260px"></div><div class="esqueleto"></div></div>');
    SS.conectarMesbar(v, () => anio + '-01', m => { SS.estado.anioEst = m.slice(0, 4); SS.ir(); }, true);
    let M;
    try { M = await meses(anio + '-01', 12); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('es'); if (!cont) return;
    const con = M.filter(m => m.dias > 0);
    const sum = k => M.reduce((s, m) => s + (m[k] || 0), 0);
    const totH = sum('normales') + sum('e50') + sum('e100');
    const mejor = con.slice().sort((a, b) => b.bruto - a.bruto)[0];
    const prom = con.length ? sum('bruto') / con.length : 0;
    const anchoG = Math.min(820, Math.max(340, (cont.clientWidth || 360) - 30));
    cont.innerHTML = `<div class="grilla">
      <section class="c g12"><div class="mini" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
        <div><b class="num">${fmtPesos(sum('bruto'))}</b><small>Bruto estimado del año</small></div>
        <div><b class="num">${fmtPesos(prom)}</b><small>Promedio por mes trabajado</small></div>
        <div><b class="num">${SS.fmtN(totH, 0)} h</b><small>Horas trabajadas</small></div>
        <div><b class="num">${SS.fmtN(sum('e50') + sum('e100'), 0)} h</b><small>Horas extra</small></div>
        <div><b class="num">${SS.fmtN(sum('dias'), 0)}</b><small>Días trabajados</small></div>
        <div><b class="num">${mejor ? esc(mejor.corto) : '—'}</b><small>Mejor mes</small></div></div></section>
      <section class="c g8"><div class="tit"><h3>Horas por mes</h3><button class="chip" data-tabla>Ver tabla</button></div>
        ${SS.barras(M, SERIES_H, { ancho: anchoG, titulo: 'Horas por mes', fmt: v => SS.fmtN(v, 0) })}
        <div class="leyenda">${SERIES_H.map(s => `<span><i class="pt" style="background:${s.c}"></i>${s.n}</span>`).join('')}</div>
        <div class="scrollx oculto" data-t><table class="tabla"><thead><tr><th>Mes</th><th class="d">Normales</th><th class="d">50%</th><th class="d">100%</th><th class="d">Noct.</th><th class="d">Días</th></tr></thead>
        <tbody>${M.map(m => `<tr><td>${m.corto}</td><td class="d">${SS.fmtN(m.normales)}</td><td class="d">${SS.fmtN(m.e50)}</td><td class="d">${SS.fmtN(m.e100)}</td><td class="d">${SS.fmtN(m.noct)}</td><td class="d">${m.dias}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="c g4"><div class="tit"><h3>Reparto de horas</h3></div>
        ${SERIES_H.map(s => { const val = sum(s.k); const p = totH ? Math.round(val / totH * 100) : 0; return `<div style="margin-bottom:12px"><div class="fila" style="border:0;padding:0 0 4px"><span><i class="pt" style="background:${s.c}"></i> ${s.n}</span><b class="num">${SS.fmtN(val, 0)} h · ${p}%</b></div><div class="barra-h"><i style="width:${p}%;background:${s.c}"></i></div></div>`; }).join('')}
        <div class="fila"><span>Nocturnas</span><b class="num">${SS.fmtN(sum('noct'), 0)} h</b></div></section>
      <section class="c g12"><div class="tit"><h3>Bruto estimado por mes</h3></div><p class="sub" style="margin-top:-4px">Solo los meses con días cargados.</p>
        ${SS.barras(M.map(m => Object.assign({}, m, { b: m.bruto })), [{ k: 'b', n: 'Bruto estimado', c: 'var(--acc)' }], { ancho: Math.min(1180, anchoG * 1.4), titulo: 'Bruto por mes', fmt: v => v >= 1e6 ? '$' + SS.fmtN(v / 1e6, 1) + 'M' : fmtPesos(v) })}</section></div>`;
    cont.querySelector('[data-tabla]').onclick = e => { const t = cont.querySelector('[data-t]'); t.classList.toggle('oculto'); e.target.textContent = t.classList.contains('oculto') ? 'Ver tabla' : 'Ocultar tabla'; };
  };

  // ================= COMPARATIVAS =================
  SS.pantallas.comparativas = async () => {
    const mes = SS.estado.mes || SS.mesISO();
    const v = SS.pintar('comparativas', 'Comparativas', nombreMes(mes), SS.mesbarHTML(mes) + '<div id="cp"><div class="esqueleto" style="height:260px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mes || SS.mesISO(), m => { SS.estado.mes = m; SS.ir(); });
    let M, A;
    try { M = await meses(masMeses(mes, -11), 12); A = await meses(masMeses(mes, -12), 1); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('cp'); if (!cont) return;
    const act = M[11], ant = M[10], hace = A[0];
    const filaC = (n, a, b, fmt) => { const d = a - b, p = b ? Math.round(d / b * 100) : null; return `<tr><td>${n}</td><td class="d">${fmt(a)}</td><td class="d">${fmt(b)}</td><td class="d ${d < 0 ? 'neg' : d > 0 ? 'pos' : ''}">${d > 0 ? '+' : ''}${fmt(d)}${p != null && isFinite(p) ? ` <small>(${p > 0 ? '+' : ''}${p}%)</small>` : ''}</td></tr>`; };
    const tabla = (x, y, nx, ny) => `<div class="scrollx"><table class="tabla"><thead><tr><th></th><th class="d">${esc(nx)}</th><th class="d">${esc(ny)}</th><th class="d">Diferencia</th></tr></thead><tbody>
      ${filaC('Bruto estimado', x.bruto, y.bruto, fmtPesos)}${filaC('Horas normales', x.normales, y.normales, n => SS.fmtN(n))}${filaC('Extras 50%', x.e50, y.e50, n => SS.fmtN(n))}${filaC('Extras 100%', x.e100, y.e100, n => SS.fmtN(n))}${filaC('Nocturnas', x.noct, y.noct, n => SS.fmtN(n))}${filaC('Días trabajados', x.dias, y.dias, n => SS.fmtN(n, 0))}${filaC('Valor hora', x.valorHora, y.valorHora, n => fmtPesos(n, true))}</tbody></table></div>`;
    const conRec = M.filter(m => m.recibo != null);
    const anchoG = Math.min(820, Math.max(340, (cont.clientWidth || 360) - 30));
    cont.innerHTML = `<div class="grilla">
      <section class="c g6"><div class="tit"><h3>Contra el mes anterior</h3></div>${tabla(act, ant, act.corto, ant.corto)}</section>
      <section class="c g6"><div class="tit"><h3>Contra el mismo mes del año pasado</h3></div>${tabla(act, hace, act.corto + ' ' + act.mes.slice(2, 4), hace.corto + ' ' + hace.mes.slice(2, 4))}</section>
      <section class="c g12"><div class="tit"><h3>Recibo vs. app (últimos 12 meses)</h3></div>
        ${conRec.length ? `<div class="scrollx"><table class="tabla"><thead><tr><th>Mes</th><th class="d">App</th><th class="d">Recibo</th><th class="d">Diferencia</th></tr></thead><tbody>
          ${conRec.map(m => { const d = m.recibo - m.bruto; return `<tr><td>${esc(m.etiqueta)}</td><td class="d">${fmtPesos(m.bruto)}</td><td class="d">${fmtPesos(m.recibo)}</td><td class="d ${d < -1 ? 'neg' : 'pos'}">${fmtPesos(d)}</td></tr>`; }).join('')}</tbody></table></div>`
        : '<p class="vacio">Todavía no subiste recibos. Cuando los subas, acá ves mes a mes si te pagaron lo que corresponde.</p>'}</section>
      <section class="c g12"><div class="tit"><h3>Horas extra, últimos 12 meses</h3></div>${SS.barras(M, SERIES_H.slice(1), { ancho: anchoG, titulo: 'Horas extra por mes', fmt: v => SS.fmtN(v, 0) })}
        <div class="leyenda">${SERIES_H.slice(1).map(s => `<span><i class="pt" style="background:${s.c}"></i>${s.n}</span>`).join('')}</div></section></div>`;
  };

  // ================= AUMENTOS Y PARITARIAS =================
  SS.pantallas.aumentos = () => {
    const D = SS.D(), cfg = D.config || {}, cat = (SS.sesion || {}).categoria;
    const par = (cfg.paritarias || []).slice().sort((a, b) => b.mes.localeCompare(a.mes));
    const hoy = SS.mesISO();
    const evol = Array.from({ length: 12 }, (_, i) => { const m = masMeses(hoy, i - 9); const s = SSMotor.sueldoDe(m, cat, cfg, SS.perfilCalc()); return { mes: m, etiqueta: nombreMes(m), corto: MES_C[Number(m.slice(5)) - 1], b: s.basico, nr: s.paritariaNoRem }; });
    const a = evol[0].b, z = evol[9].b;
    SS.pintar('aumentos', 'Aumentos y paritarias', SS.CAT_LBL(cat), `<div class="grilla">
      <section class="c g5"><span class="k">Básico de ${esc(SS.CAT_LBL(cat).toLowerCase())} hoy</span><div class="big num">${fmtPesos(z)}</div>
        <p class="sub">${a && z ? `${z >= a ? '+' : ''}${Math.round((z / a - 1) * 1000) / 10}% en los últimos 9 meses` : 'Falta cargar la escala salarial.'}</p>
        ${SS.esAdmin() ? '<a class="btn sec chico" href="#admin-config" style="margin-top:8px">Cargar paritaria o escala</a>' : ''}</section>
      <section class="c g7"><div class="tit"><h3>Evolución del básico</h3></div>${SS.barras(evol, [{ k: 'b', n: 'Básico', c: 'var(--norm)' }, { k: 'nr', n: 'Suma no remunerativa', c: 'var(--c100)' }], { ancho: 620, titulo: 'Evolución del básico', fmt: v => v >= 1e6 ? '$' + SS.fmtN(v / 1e6, 2) + 'M' : fmtPesos(v) })}
        <div class="leyenda"><span><i class="pt" style="background:var(--norm)"></i>Básico</span><span><i class="pt" style="background:var(--c100)"></i>Suma no remunerativa</span></div></section>
      <section class="c g12"><div class="tit"><h3>Paritarias</h3></div>
        ${par.length ? par.map(p => `<div class="fila"><span><b>${esc(p.nombre)}</b> · desde ${esc(nombreMes(p.mes))}${p.nota ? `<br><small class="sub">${esc(p.nota)}</small>` : ''}</span>
          <span style="display:flex;gap:6px;align-items:center"><b class="num pos">+${SS.fmtN(p.pct)}%</b><span class="tag ${p.remunerativo ? 'v' : 'n'}">${p.remunerativo ? 'Remunerativo' : 'No remunerativo' + (p.pasaAlBasico ? ' hasta ' + MES_C[Number(p.pasaAlBasico.slice(5)) - 1].toLowerCase() : '')}</span></span></div>`).join('')
        : '<p class="vacio">No hay paritarias cargadas.</p>'}</section></div>`);
  };

  // ================= VACACIONES Y AGUINALDO =================
  function antiguedadAnios() { const u = SS.sesion || {}, p = SS.D().perfil || {}; if (u.ingreso) { const d = new Date(u.ingreso + 'T12:00:00'); return Math.max(0, (new Date() - d) / (365.25 * 864e5)); } return Number(p.antiguedadAnios) || 0; }
  SS.pantallas.vacaciones = async () => {
    const D = SS.D(), vac = D.vacaciones || [], anio = new Date().getFullYear();
    const ant = antiguedadAnios();
    const corresp = ant < 5 ? 14 : ant < 10 ? 21 : ant < 20 ? 28 : 35;
    const usados = vac.filter(v => v.desde.slice(0, 4) === String(anio)).reduce((s, v) => s + v.dias, 0);
    const v = SS.pintar('vacaciones', 'Vacaciones y aguinaldo', 'Año ' + anio, '<div id="va"></div>');
    const cont = v.querySelector('#va');
    // aguinaldo: 50% de la mejor remuneración mensual del semestre (estimada con los días cargados)
    const sem = new Date().getMonth() < 6 ? 1 : 2, desde = anio + (sem === 1 ? '-01' : '-07');
    let ag = null;
    try { const M = await meses(desde, 6); const mejor = M.slice().sort((a, b) => b.rem - a.rem)[0]; ag = { monto: mejor.rem / 2, mes: mejor }; } catch (_) { }
    cont.innerHTML = `<div class="grilla">
      <section class="c g4"><span class="k">Vacaciones ${anio}</span><div class="big">${Math.max(0, corresp - usados)} <small class="sub" style="font-size:14px">días disponibles</small></div>
        <div class="fila"><span>Te corresponden</span><b>${corresp} días</b></div><div class="fila"><span>Usados</span><b>${usados} días</b></div>
        <div class="fila"><span>Antigüedad</span><b>${SS.fmtN(ant, 1)} años</b></div>
        <p class="sub">Según la Ley de Contrato de Trabajo: 14 días hasta 5 años, 21 hasta 10, 28 hasta 20 y 35 desde 20 años. ${(SS.sesion || {}).ingreso ? '' : '<a href="#perfil">Cargá tu fecha de ingreso</a> para calcularlo bien.'}</p>
        <button class="btn ancho" data-nueva>Registrar vacaciones</button></section>
      <section class="c g4"><span class="k">Aguinaldo ${sem === 1 ? 'junio' : 'diciembre'}</span><div class="big num">${ag ? fmtPesos(ag.monto) : '—'}</div>
        <p class="sub">${ag && ag.mes.rem ? 'Estimado: 50% de la mejor remuneración del semestre (' + esc(ag.mes.etiqueta) + ', ' + fmtPesos(ag.mes.rem) + ').' : 'Cargá tus días para estimarlo.'}</p></section>
      <section class="c g4"><div class="tit"><h3>Períodos</h3></div>
        ${vac.length ? vac.map(x => `<div class="fila"><span>${fechaCorta(x.desde)} → ${fechaCorta(x.hasta)}<br><small class="sub">${x.dias} días${x.nota ? ' · ' + esc(x.nota) : ''}</small></span><button class="btn-ic" data-borrar="${x.id}" aria-label="Borrar">${SS.ic.basura}</button></div>`).join('') : '<p class="vacio">No registraste vacaciones.</p>'}
        <p class="sub">Si las vacaciones duran más que tu bloque de trabajo, se superponen con el franco.</p></section></div>`;
    cont.addEventListener('click', async e => {
      if (e.target.closest('[data-nueva]')) {
        const { h, cerrar } = SS.hoja(`<h2>Registrar vacaciones</h2><div class="segs"><label class="campo" style="flex:1"><span>Desde</span><input class="in" type="date" name="d" value="${SS.hoyISO()}"></label><label class="campo" style="flex:1"><span>Hasta</span><input class="in" type="date" name="h" value="${SS.masDias(SS.hoyISO(), corresp - 1)}"></label></div>
          <label class="campo"><span>Nota</span><input class="in" name="n" maxlength="200"></label><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Guardar</button></div>`);
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => { SS.D().vacaciones = await SS.api('guardarVacaciones', { desde: h.querySelector('[name=d]').value, hasta: h.querySelector('[name=h]').value, nota: h.querySelector('[name=n]').value }); cerrar(); SS.toast('Vacaciones guardadas'); SS.ir(); });
      }
      const b = e.target.closest('[data-borrar]');
      if (b && await SS.confirmar('Borrar vacaciones', 'Se borra este período.', 'Borrar', true)) await SS.conBoton(b, async () => { SS.D().vacaciones = await SS.api('borrarVacaciones', b.dataset.borrar); SS.ir(); });
    });
  };
})();
