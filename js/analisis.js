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
        dias: L.diasTrabajados, bruto: hay ? L.bruto : 0, rem: hay ? L.remunerativo : 0, recibo: recibos[m] ? recibos[m].resumen.bruto : null, valorHora: L.valorHora,
        total: c.dias.reduce((t, d) => t + (d.total || 0), 0), viaje: c.dias.reduce((t, d) => t + (d.viaje || 0), 0),
        viandas: c.dias.reduce((t, d) => t + Object.values(d.viandas || {}).reduce((a, x) => a + x, 0), 0),
        trailer: c.dias.filter(d => d.alojamiento === 'trailer').length, hotel: c.dias.filter(d => d.alojamiento === 'hotel').length, diasC: c.dias };
    });
  }
  SS.resumenMeses = meses;

  // ================= ESTADÍSTICAS =================
  SS.pantallas.estadisticas = async () => {
    const anio = SS.estado.anioEst || String(new Date().getFullYear()), hoy = SS.hoyISO();
    const v = SS.pintar('estadisticas', 'Estadísticas', 'Tu año en horas, días y francos', `<div class="rc-barra"><div class="mesbar es-anio"><button class="fl" data-ea="-1" aria-label="Año anterior">${SS.ic.izq}</button><span class="mes">${anio} · todo el año</span><button class="fl" data-ea="1" aria-label="Año siguiente">${SS.ic.der}</button></div></div><div id="es"><div class="esqueleto" style="height:260px"></div><div class="esqueleto"></div></div>`);
    v.querySelectorAll('[data-ea]').forEach(b => b.onclick = () => { SS.estado.anioEst = String(Number(anio) + Number(b.dataset.ea)); SS.ir(); });
    let M, P = null;
    try { [M, P] = await Promise.all([meses(anio + '-01', 12), meses((Number(anio) - 1) + '-01', 12).catch(() => null)]); } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('es'); if (!cont) return;
    const D = SS.D(), hist = D.diagrama || [];
    const sum = (L, k) => L.reduce((t, m) => t + (m[k] || 0), 0);
    const totH = sum(M, 'total'), totP = P ? sum(P, 'total') : 0, dias = sum(M, 'dias');
    const vs = totP > 0 && totH > 0 ? Math.round((totH / totP - 1) * 100) : null;
    // días del año: lo cargado manda; si no hay nada cargado se usa el diagrama
    const cargado = {}; M.forEach(m => m.diasC.forEach(d => cargado[d.fecha] = d));
    const hasta = anio === hoy.slice(0, 4) ? hoy : anio + '-12-31';
    const catDe = f => {
      const d = cargado[f];
      if (d) return d.clase === 'licencia' ? 'lic' : d.clase === 'compensatorio' ? 'comp' : d.clase === 'franco_trabajado' ? 'ft' : d.clase === 'feriado' ? 'fer' : d.turno === 'noche' ? 'noche' : 'dia';
      if (SS.vacacionesEn(f)) return 'vac';
      const t = SSMotor.tipoDelDia(f, hist); if (!t) return 'nada';
      return t.tipo === 'franco' ? 'franco' : t.turno === 'noche' ? 'noche' : 'dia';
    };
    let nFranco = 0, nVac = 0;
    for (let f = anio + '-01-01'; f <= hasta; f = SS.masDias(f, 1)) { const k = catDe(f); if (k === 'franco') nFranco++; else if (k === 'vac') nVac++; }
    const descanso = Math.max(0, dias * 24 - totH), libre = (nFranco + nVac) * 24, tot3 = totH + descanso + libre || 1;
    const pc = x => Math.round(x / tot3 * 100);
    const fuerte = M.slice().sort((a, b) => b.total - a.total)[0];
    const frs = (D.francos || []).filter(f => f.fecha.slice(0, 4) === anio), frComp = frs.filter(f => f.estado === 'compensado' || f.compensada).length;
    const SER = [{ k: 'e50', n: 'Al 50%', c: '#2EB82E' }, { k: 'normales', n: 'Normales', c: '#5B8DEF' }, { k: 'e100', n: 'Al 100%', c: '#E07B2C' }];
    const anchoG = Math.min(900, Math.max(340, Math.round((cont.clientWidth || 360) * (matchMedia('(min-width:1024px)').matches ? 0.64 : 1)) - 40));
    // año de un vistazo: una fila por mes, una celda por día
    const CAT_K = { dia: 'k-dia', noche: 'k-noche', franco: 'k-franco', fer: 'k-fer', vac: 'k-vac', ft: 'k-ft', lic: 'k-lic', comp: 'k-comp', nada: 'k-nada' };
    // por mes: una barra partida por tipo de día (como "Trabajo y descanso"); lo que todavía no pasó va aparte
    const CATS = [['dia', 'Día'], ['noche', 'Noche'], ['franco', 'Franco'], ['fer', 'Feriado'], ['vac', 'Vacaciones'], ['ft', 'Franco trab.'], ['lic', 'Licencia'], ['comp', 'Compensatorio']];
    const totA = {}; CATS.forEach(([k]) => totA[k] = 0);
    let diasA = 0;
    const barra = (cnt, tot, fut) => CATS.filter(([k]) => cnt[k]).map(([k, n]) => `<i class="${CAT_K[k]}" style="flex:${cnt[k]}" title="${esc(n)}: ${cnt[k]} ${cnt[k] === 1 ? 'día' : 'días'} (${Math.round(cnt[k] / tot * 100)}%)">${cnt[k] / tot >= 0.07 ? Math.round(cnt[k] / tot * 100) + '%' : ''}</i>`).join('') + (fut ? `<i class="va-fut" style="flex:${fut}" title="Por venir: ${fut} ${fut === 1 ? 'día' : 'días'}">${fut / tot >= 0.12 ? 'Por venir' : ''}</i>` : '');
    const vistazo = MES_C.map((mc, i) => {
      const m = anio + '-' + SS.pad(i + 1), n = SS.diasDelMes(m), cnt = {};
      let fut = 0;
      for (let d = 1; d <= n; d++) {
        const f = m + '-' + SS.pad(d);
        if (f > hoy) { fut++; continue; }
        const k = catDe(f); if (k === 'nada') { fut++; continue; }
        cnt[k] = (cnt[k] || 0) + 1; totA[k]++; diasA++;
      }
      const tr = (cnt.dia || 0) + (cnt.noche || 0) + (cnt.fer || 0) + (cnt.ft || 0);
      return `<a class="va-m" href="#calendario" data-mes="${m}"><b>${esc(mc.charAt(0).toUpperCase() + mc.slice(1))}</b><span class="es-rep va-bar">${barra(cnt, n, fut)}</span><small>${tr ? tr + (tr === 1 ? ' día trab.' : ' días trab.') : fut === n ? '—' : '0 días trab.'}</small></a>`;
    }).join('');
    const totDias = diasA || 1;
    const resumenAnio = `<div class="es-rep va-bar va-total">${barra(totA, totDias, 0)}</div>
      <div class="va-ley">${CATS.filter(([k]) => totA[k]).map(([k, n]) => `<div><span><i class="lc ${CAT_K[k]}"></i>${n}</span><b class="num">${totA[k]} ${totA[k] === 1 ? 'día' : 'días'}</b><small>${Math.round(totA[k] / totDias * 100)}%</small></div>`).join('')}</div>`;
    cont.innerHTML = `<div class="grilla">
      <section class="c g6 hero col es-hero"><span class="k">Horas trabajadas en ${anio}</span>
        <div class="es-tot"><span class="big num">${SS.fmtN(totH, 0)} h</span>${vs != null ? `<span class="es-vs ${vs >= 0 ? 'pos' : 'neg'}">${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs)}% vs ${Number(anio) - 1}</span>` : ''}</div>
        <p class="sub al-pie">${dias} ${dias === 1 ? 'día' : 'días'} de turno${dias ? ' · promedio ' + SS.fmtN(totH / dias, 1) + ' h por jornada' : ''} · incluye viaje</p></section>
      <div class="es-ks"><section class="c g2 col es-k"><b class="num">${SS.fmtN(sum(M, 'e50'), 0)} h</b><span>Al 50%</span><small class="al-pie">trabajo + viaje</small></section>
      <section class="c g2 col es-k"><b class="num">${SS.fmtN(sum(M, 'e100'), 0)} h</b><span>Al 100%</span><small class="al-pie">feriados y francos</small></section>
      <section class="c g2 col es-k"><b class="num">${nFranco}</b><span>Días de franco</span><small class="al-pie">${nVac ? '+ ' + nVac + ' de vacaciones' : anio === hoy.slice(0, 4) ? 'hasta hoy' : 'en el año'}</small></section></div>
      <section class="c g8 col"><div class="tit"><span class="k">Horas por mes</span><span style="display:flex;gap:10px;align-items:center"><span class="sub solo-web">Pasá el mouse por una barra</span><button class="chip chico" data-tabla>Ver tabla</button></span></div>
        <div class="ley-w" style="margin-bottom:6px">${SER.map(x => `<span><i class="lc" style="--kc:${x.c}"></i>${x.n}</span>`).join('')}</div>
        ${SS.barras(M, SER, { ancho: anchoG, alto: 260, titulo: 'Horas por mes', fmt: x => SS.fmtN(x, 0) })}
        <div class="scrollx oculto" data-t><table class="tabla"><thead><tr><th>Mes</th><th class="d">Normales</th><th class="d">50%</th><th class="d">100%</th><th class="d">Viaje</th><th class="d">Días</th></tr></thead>
        <tbody>${M.map(m => `<tr><td>${m.corto}</td><td class="d">${SS.fmtN(m.normales)}</td><td class="d">${SS.fmtN(m.e50)}</td><td class="d">${SS.fmtN(m.e100)}</td><td class="d">${SS.fmtN(m.viaje)}</td><td class="d">${m.dias}</td></tr>`).join('')}</tbody></table></div>
        <p class="sub al-pie" style="margin:10px 0 0">${fuerte && fuerte.total ? `Tu mes más fuerte fue <b>${esc(fuerte.etiqueta.split(' ')[0])}</b> con <b>${SS.fmtN(fuerte.total, 0)} h</b>.` : 'Todavía no hay días cargados en este año.'}</p></section>
      <div class="g4 pila">
        <section class="c col"><div class="tit"><span class="k">Trabajo y descanso en el año</span></div>
          <div class="es-rep"><i class="t" style="flex:${totH}">${pc(totH)}%</i><i class="d" style="flex:${descanso}">${pc(descanso)}%</i><i class="f" style="flex:${libre}">${pc(libre)}%</i></div>
          <div class="es-rep-l"><div><span><i class="lc" style="--kc:#2EB82E"></i>Trabajadas</span><b class="num">${SS.fmtN(totH, 0)} h</b></div><div><span><i class="lc" style="--kc:#55635B"></i>Descanso en turno</span><b class="num">${SS.fmtN(descanso, 0)} h</b></div><div><span><i class="lc" style="--kc:#8C99A5"></i>Franco y vac.</span><b class="num">${SS.fmtN(libre, 0)} h</b></div></div></section>
        <section class="c col es-otros">
          <div class="fila"><span>Horas de viaje</span><b class="num">${SS.fmtN(sum(M, 'viaje'), 0)} h</b></div>
          <div class="fila"><span>Viandas cobradas</span><b class="num">${SS.fmtN(sum(M, 'viandas'), 0)}</b></div>
          <div class="fila"><span>Noches en tráiler · hotel</span><b class="num">${sum(M, 'trailer')} · ${sum(M, 'hotel')}</b></div>
          <div class="fila"><span>Francos trabajados</span><b class="num">${frs.length}${frs.length ? ' · ' + frComp + (frComp === 1 ? ' compensado' : ' compensados') : ''}</b></div></section>
      </div>
      <section class="c g12"><div class="tit"><span class="k">Tu año de un vistazo</span><a href="#calendario">Abrir calendario</a></div>
        ${resumenAnio}
        <div class="es-vis va-meses">${vistazo}</div>
        <p class="sub" style="margin:10px 0 0">Los días sin cargar salen de tu diagrama. Tocá un mes para abrirlo en el calendario.</p></section>
    </div>`;
    cont.querySelector('[data-tabla]').onclick = e => { const t = cont.querySelector('[data-t]'); t.classList.toggle('oculto'); e.target.textContent = t.classList.contains('oculto') ? 'Ver tabla' : 'Ocultar tabla'; };

    cont.querySelector('.es-vis').addEventListener('click', e => { const c = e.target.closest('[data-mes]'); if (c) { SS.estado.mes = c.dataset.mes; SS.estado.diaSel = null; } });
  };


  // ================= COMPARATIVAS =================
  /** Gráfico de líneas (una escala). series: [{ n, c, v:[12 valores o null], punteada }]. */
  SS.lineas = lineas;
  function lineas(etqs, series, opt) {
    const W = opt.ancho || 700, H = opt.alto || 240, iz = 44, ab = 26, ar = 12, de = 10;
    const vals = series.flatMap(x => x.v.filter(y => y != null)), max = Math.max(1, ...vals);
    const min0 = Math.min(...vals.length ? vals : [0]), lo = vals.length < 3 ? 0 : Math.max(0, min0 - (max - min0) * 0.25);
    const rango = max - lo || 1, y = v => H - ab - (v - lo) / rango * (H - ab - ar), paso = (W - iz - de) / (etqs.length - 1);
    const x = i => iz + i * paso;
    let s = `<svg class="graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.titulo || 'Gráfico')}">`;
    for (let k = 0; k <= 3; k++) { const v = lo + rango * k / 3, yy = y(v); s += `<line class="${k ? 'grid' : 'eje'}" x1="${iz}" x2="${W - de}" y1="${yy}" y2="${yy}"/><text x="${iz - 6}" y="${yy + 4}" text-anchor="end">${opt.fmt(v)}</text>`; }
    series.slice().reverse().forEach(se => {
      let d = '', abierto = false;
      se.v.forEach((v, i) => { if (v == null) { abierto = false; return; } d += (abierto ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1) + ' '; abierto = true; });
      s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${se.punteada ? ' stroke-dasharray="5 5"' : ''}/>`;
      se.v.forEach((v, i) => { if (v != null) s += `<circle cx="${x(i)}" cy="${y(v)}" r="${se.punteada ? 2.5 : 3.5}" fill="${se.c}"/>`; });
    });
    etqs.forEach((e, i) => {
      const tip = `<b>${esc(opt.nombres[i])}</b>` + series.map(se => `<div><span class="pt" style="background:${se.c}"></span> ${esc(se.n)}: ${se.v[i] == null ? '—' : opt.fmtTip(se.v[i])}</div>`).join('') + (opt.extraTip ? opt.extraTip(i) : '');
      s += `<rect x="${x(i) - paso / 2}" y="${ar}" width="${paso}" height="${H - ab - ar}" fill="transparent" data-tip="${esc(tip)}"/><text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(e)}</text>`;
    });
    return s + '</svg>';
  }

  SS.pantallas.comparativas = async () => {
    const hoy = SS.hoyISO(), mesHoy = SS.mesISO(), modo = SS.estado.cmpModo || 'anio';
    const anio = SS.estado.anioCmp || mesHoy.slice(0, 4), prev = String(Number(anio) - 1);
    const mA = SS.estado.cmpA || mesHoy, mB = SS.estado.cmpB || masMeses(mA, -1);
    const sel = modo === 'anio'
      ? `<div class="mesbar es-anio"><button class="fl" data-ca="-1" aria-label="Año anterior">${SS.ic.izq}</button><span class="mes">${anio} vs ${prev}</span><button class="fl" data-ca="1" aria-label="Año siguiente">${SS.ic.der}</button></div>`
      : `<button class="chip" data-cambiar>${esc(nombreMes(mA))} vs ${esc(nombreMes(mB))} · Cambiar meses</button>`;
    const v = SS.pintar('comparativas', 'Comparativas', 'Mes contra mes y año contra año', `<div class="rc-barra"><div class="segs cmp-modo" role="tablist"><button class="seg${modo === 'mes' ? ' on' : ''}" data-modo="mes" role="tab" aria-selected="${modo === 'mes'}">Mes vs mes</button><button class="seg${modo === 'anio' ? ' on' : ''}" data-modo="anio" role="tab" aria-selected="${modo === 'anio'}">Año vs año</button></div>${sel}</div><div id="cp"><div class="esqueleto" style="height:260px"></div></div>`);
    v.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { SS.estado.cmpModo = b.dataset.modo; SS.ir(); });
    v.querySelectorAll('[data-ca]').forEach(b => b.onclick = () => { SS.estado.anioCmp = String(Number(anio) + Number(b.dataset.ca)); SS.ir(); });
    const cb = v.querySelector('[data-cambiar]');
    if (cb) cb.onclick = () => {
      const { h, cerrar } = SS.hoja(`<h2>Cambiar meses</h2><label class="campo"><span>Mes</span><input class="in" type="month" name="a" value="${mA}"></label><label class="campo"><span>Contra</span><input class="in" type="month" name="b" value="${mB}"></label><div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Comparar</button></div>`);
      h.querySelector('[data-ok]').onclick = () => { const a = h.querySelector('[name=a]').value, b = h.querySelector('[name=b]').value; if (a && b) { SS.estado.cmpA = a; SS.estado.cmpB = b; } cerrar(); SS.ir(); };
    };
    let Y, P, X, Z;
    try {
      if (modo === 'anio') [Y, P] = await Promise.all([meses(anio + '-01', 12), meses(prev + '-01', 12)]);
      else { [Y, X, Z] = await Promise.all([meses(masMeses(mA, -11), 12), meses(mA, 1), meses(mB, 1)]); X = X[0]; Z = Z[0]; }
    } catch (e) { SS.toast(e.message, true); return; }
    const cont = document.getElementById('cp'); if (!cont) return;
    const D = SS.D(), hist = D.diagrama || [];
    const francosEn = m => { let n = 0; const fin = m + '-' + SS.pad(SS.diasDelMes(m)); for (let f = m + '-01'; f <= fin && f <= hoy; f = SS.masDias(f, 1)) { const t = SSMotor.tipoDelDia(f, hist); if (t && t.tipo === 'franco' && !SS.vacacionesEn(f)) n++; } return n; };
    const frTrab = m => (D.francos || []).filter(f => f.fecha.slice(0, 7) === m).length;
    const agregar = L => L.forEach(m => { m.francos = francosEn(m.mes); m.frT = frTrab(m.mes); m.extras = m.e50 + m.e100; });
    agregar(Y); if (P) agregar(P); if (X) agregar([X, Z]);
    const tot = (L, k, hastaMes) => L.filter(m => !hastaMes || m.mes.slice(5) <= hastaMes).reduce((t, m) => t + (m[k] || 0), 0);
    const pct = (a, b) => b ? Math.round((a / b - 1) * 100) : null;
    const delta = (a, b, txt, menosEsMejor) => { const p = pct(a, b); if (p == null || !isFinite(p)) return '<small class="cmp-d">Sin datos para comparar</small>'; const bueno = menosEsMejor ? p <= 0 : p >= 0; return `<small class="cmp-d ${bueno ? 'pos' : 'neg'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}% ${txt}</small>`; };
    const millones = n => '$ ' + SS.fmtN(n / 1e6, 1) + ' M';
    let graf, kpis, tablaTit, A, B, nA, nB;
    if (modo === 'anio') {
      const hastaMes = anio === mesHoy.slice(0, 4) ? mesHoy.slice(5) : '12';
      const vY = Y.map(m => m.mes <= mesHoy && m.bruto ? m.bruto : null), vP = P.map(m => m.bruto || null);
      graf = `<div class="tit"><span class="k">Bruto por mes · millones</span><span class="ley-w"><span><i class="cmp-l"></i>${anio}</span><span><i class="cmp-l p"></i>${prev}</span></span></div>
        ${vals(vY, vP) ? lineas(MES_C.map(m => m.charAt(0).toUpperCase()), [{ n: anio, c: 'var(--acc)', v: vY }, { n: prev, c: 'var(--tx3)', v: vP, punteada: true }], { ancho: innerWidth < 700 ? 400 : 760, alto: innerWidth < 700 ? 260 : 250, titulo: 'Bruto por mes', nombres: MESES.map(x => x.charAt(0).toUpperCase() + x.slice(1)), fmt: n => SS.fmtN(n / 1e6, n < 1e7 ? 1 : 0), fmtTip: millones, extraTip: i => vY[i] && vP[i] ? `<div style="margin-top:4px">${pct(vY[i], vP[i]) >= 0 ? '+' : ''}${pct(vY[i], vP[i])}%</div>` : '' }) : '<p class="vacio">Todavía no hay meses con días cargados para comparar.</p>'}`;
      const bY = tot(Y, 'bruto', hastaMes), bP = tot(P, 'bruto', hastaMes), ult = Y.filter(m => m.mes <= mesHoy).pop() || Y[11];
      const vh12 = P.find(m => m.mes.slice(5) === ult.mes.slice(5));
      const eY = tot(Y, 'extras', hastaMes), eP = tot(P, 'extras', hastaMes), fY = tot(Y, 'francos', hastaMes), fP = tot(P, 'francos', hastaMes);
      kpis = [
        ['Bruto del año', millones(bY), delta(bY, bP, 'vs ' + prev)],
        ['Valor hora', fmtPesos(ult.valorHora), delta(ult.valorHora, vh12 && vh12.valorHora, 'en 12 meses')],
        ['Horas extra', SS.fmtN(eY, 0) + ' h', delta(eY, eP, eP ? '· ' + (eY - eP >= 0 ? SS.fmtN(eY - eP, 0) + ' h más' : SS.fmtN(eP - eY, 0) + ' h menos') : '')],
        ['Días de franco', String(fY), delta(fY, fP, fP ? '· ' + Math.abs(fY - fP) + (fY >= fP ? ' más' : ' menos') : '')]
      ];
      const suma = L => { const o = {}; ['dias', 'normales', 'e50', 'e100', 'viaje', 'viandas', 'frT', 'francos', 'bruto'].forEach(k => o[k] = tot(L, k, hastaMes)); o.valorHora = (L.filter(m => m.mes.slice(5) <= hastaMes).pop() || {}).valorHora || 0; return o; };
      A = suma(Y); B = suma(P); nA = anio; nB = prev;
      tablaTit = `${anio} vs ${prev}${hastaMes !== '12' ? ' · enero a ' + MESES[Number(hastaMes) - 1].toLowerCase() : ''}`;
    } else {
      graf = `<div class="tit"><span class="k">Bruto por mes · últimos 12 meses</span><span class="sub solo-web">Pasá el mouse por una barra</span></div>
        ${SS.barras(Y.map(m => Object.assign({}, m, { b: m.bruto })), [{ k: 'b', n: 'Bruto estimado', c: 'var(--acc)' }], { ancho: innerWidth < 700 ? 400 : 760, alto: innerWidth < 700 ? 260 : 250, titulo: 'Bruto por mes', fmt: n => n >= 1e6 ? SS.fmtN(n / 1e6, 1) + ' M' : SS.fmtN(n, 0) })}`;
      kpis = [
        ['Bruto ' + X.corto, millones(X.bruto), delta(X.bruto, Z.bruto, 'vs ' + Z.corto)],
        ['Valor hora', fmtPesos(X.valorHora), delta(X.valorHora, Z.valorHora, 'vs ' + Z.corto)],
        ['Horas extra', SS.fmtN(X.extras, 0) + ' h', delta(X.extras, Z.extras, 'vs ' + Z.corto)],
        ['Días de franco', String(X.francos), delta(X.francos, Z.francos, 'vs ' + Z.corto)]
      ];
      A = X; B = Z; nA = X.corto + ' ' + X.mes.slice(2, 4); nB = Z.corto + ' ' + Z.mes.slice(2, 4);
      tablaTit = `${nombreMes(mA)} vs ${nombreMes(mB)}`;
    }
    const fila = (n, k, fmt, dif) => { const a = A[k] || 0, b = B[k] || 0, d = a - b; return `<tr><td>${n}</td><td class="d">${fmt(b)}</td><td class="d"><b>${fmt(a)}</b></td><td class="d ${d < 0 ? 'neg' : d > 0 ? 'pos' : ''}">${dif ? dif(a, b) : (d > 0 ? '+' : '') + fmt(d)}</td></tr>`; };
    const pctTxt = (a, b) => { const p = pct(a, b); return p == null ? '—' : (p > 0 ? '+' : '') + p + '%'; };
    const conRec = Y.filter(m => m.recibo != null);
    cont.innerHTML = `<div class="grilla">
      <section class="c g8 col cmp-g">${graf}</section>
      <div class="g4 cmp-kpis">${kpis.map(([t, n, d]) => `<section class="c col"><span class="sub">${t}</span><b class="num">${n}</b>${d}</section>`).join('')}</div>
      <section class="c g6 col"><div class="tit"><span class="k">${esc(tablaTit)}</span></div>
        <div class="scrollx"><table class="tabla cmp-tb"><thead><tr><th>Concepto</th><th class="d">${esc(nB)}</th><th class="d">${esc(nA)}</th><th class="d">Dif.</th></tr></thead><tbody>
          ${fila('Días de turno', 'dias', n => SS.fmtN(n, 0))}${fila('Horas normales', 'normales', n => SS.fmtN(n, 0))}${fila('Horas al 50%', 'e50', n => SS.fmtN(n, 0))}${fila('Horas al 100%', 'e100', n => SS.fmtN(n, 0))}
          ${fila('Horas de viaje', 'viaje', n => SS.fmtN(n, 0))}${fila('Viandas', 'viandas', n => SS.fmtN(n, 0))}${fila('Francos trabajados', 'frT', n => SS.fmtN(n, 0))}
          ${fila('Valor hora', 'valorHora', n => fmtPesos(n), pctTxt)}${fila('Bruto estimado', 'bruto', millones, pctTxt)}</tbody></table></div></section>
      <section class="c g6 col"><div class="tit"><span class="k">Recibo vs app</span><span class="sub">Últimos meses con recibo</span></div>
        ${conRec.length ? `<div class="scrollx"><table class="tabla cmp-tb"><thead><tr><th>Mes</th><th class="d">App</th><th class="d">Recibo</th><th class="d">Dif.</th></tr></thead><tbody>
          ${conRec.map(m => { const d = m.recibo - m.bruto; return `<tr><td><span class="solo-web">${esc(m.etiqueta)}</span><span class="solo-cel">${esc(m.etiqueta.slice(0, 3) + ' ' + m.etiqueta.slice(-2))}</span></td><td class="d">${fmtPesos(m.bruto)}</td><td class="d">${fmtPesos(m.recibo)}</td><td class="d ${d < -1 ? 'neg' : 'pos'}">${fmtPesos(d)}</td></tr>`; }).join('')}</tbody></table></div>`
        : '<p class="vacio">Cuando subas tus recibos, acá ves mes a mes si te pagaron lo que calcula la app.</p>'}</section></div>`;
  };
  function vals(a, b) { return a.some(x => x != null) || b.some(x => x != null); }


  // ================= AUMENTOS Y PARITARIAS =================
  const ITEMS_AUM = [['basico', 'Básico, antigüedad y horas', 'Sube el valor hora: extras y viaje incluidos'], ['adicionales', 'Paz social y adicional de campo', 'Los adicionales fijos'], ['viandas', 'Viandas y comidas', 'El valor de cada vianda']];
  SS.pantallas.aumentos = () => {
    const D = SS.D(), cfg = D.config || {}, cat = (SS.sesion || {}).categoria, hoy = SS.mesISO();
    const par = (cfg.paritarias || []).slice().sort((a, b) => a.mes.localeCompare(b.mes));
    let propios = SS.aumentosPropios().slice();
    const nuevo = SS.estado.aumNuevo || (SS.estado.aumNuevo = { pct: '', desde: hoy, hasta: '', rem: true, pasaAlBasico: false, items: ['basico'] });
    const mc = m => m ? MES_C[Number(m.slice(5)) - 1].toLowerCase() + ' ' + m.slice(0, 4) : '';
    const periodo = (desde, hasta) => hasta && hasta !== desde ? (desde.slice(0, 4) === hasta.slice(0, 4) ? MES_C[Number(desde.slice(5)) - 1] + ' a ' + mc(hasta) : mc(desde).replace(/^./, c => c.toUpperCase()) + ' a ' + mc(hasta)) : 'Desde ' + mc(desde);
    const estadoPar = p => { const fin = p.remunerativo ? '' : p.pasaAlBasico ? masMeses(p.pasaAlBasico, -1) : ''; if (p.mes > hoy) return ['prox', 'Próximo']; if (p.remunerativo || (p.pasaAlBasico && p.pasaAlBasico <= hoy)) return ['ok', 'Aplicado']; return ['curso', 'En curso']; };
    const totalPar = par.reduce((t, p) => t + p.pct, 0);
    const evol = Array.from({ length: 12 }, (_, i) => { const m = masMeses(hoy, i - 9); const s = SSMotor.sueldoDe(m, cat, cfg, SS.perfilCalc()); return { mes: m, etiqueta: nombreMes(m), corto: MES_C[Number(m.slice(5)) - 1], b: s.basico, nr: s.paritariaNoRem }; });
    const a = evol[0].b, z = evol[9].b;
    // Historial de aumentos: se deduce de la escala y de los valores que cargó el administrador (cuándo, cuánto y en qué ítems)
    const historial = (() => {
      const series = { basico: (cfg.escala || []).filter(x => x.cat === cat).map(x => ({ desde: x.desde, v: x.basico })) };
      ['pazSocial', 'adicionalCampo', 'asigVdaCompFija', 'asigVacaMuerta', 'v8', 'v10', 'desayuno', 'merienda', 'v22'].forEach(k => { series[k] = (cfg.valores || []).filter(x => x.clave === k).map(x => ({ desde: x.desde, v: Number(x.valor) })); });
      const NOM = { basico: 'Básico', pazSocial: 'Paz social', adicionalCampo: 'Adicional torre/campo', asigVdaCompFija: 'Asig. vianda comp. fija', asigVacaMuerta: 'Asignación Vaca Muerta' };
      const VI = ['v8', 'v10', 'desayuno', 'merienda', 'v22'];
      const porMes = {};
      Object.entries(series).forEach(([k, arr]) => {
        arr = arr.filter(x => x.v > 0).sort((a, b) => a.desde.localeCompare(b.desde));
        for (let i = 1; i < arr.length; i++) {
          const pct = Math.round((arr[i].v / arr[i - 1].v - 1) * 10000) / 100;
          (porMes[arr[i].desde] = porMes[arr[i].desde] || []).push({ k, pct, de: arr[i - 1].v, a: arr[i].v });
        }
      });
      return Object.keys(porMes).sort().reverse().map(m => {
        const it = porMes[m], grupos = {};
        it.forEach(x => { const g = SS.fmtN(x.pct, 2); (grupos[g] = grupos[g] || []).push(x.k); });
        const nombres = ks => { const vi = ks.filter(k => VI.includes(k)); return ks.filter(k => !VI.includes(k)).map(k => NOM[k]).concat(vi.length === VI.length ? ['Viandas y comidas'] : vi.map(k => ({ v8: 'Vianda 8 h', v10: 'Vianda 10 h', desayuno: 'Desayuno', merienda: 'Merienda', v22: 'Vianda 22 h' })[k])); };
        const b = it.find(x => x.k === 'basico');
        return { mes: m, b, grupos: Object.entries(grupos).sort((x, y) => parseFloat(y[0].replace(',', '.')) - parseFloat(x[0].replace(',', '.'))).map(([g, ks]) => ({ pct: g, items: nombres(ks) })) };
      }).filter(h => h.grupos.some(g => g.pct !== '0' && g.pct !== '0,00'));
    })();
    // Tramos que ya vienen en la escala (cambió el básico de la categoría): se muestran como paritarias "en la escala"
    const fijo = m => { const x = SSMotor.sueldoDe(m, cat, cfg, SS.perfilCalc()); return x.basico + x.antiguedad + x.pazSocial + x.adicionalCampo; };
    const itemsDe = h => h.grupos.filter(g => g.pct !== '0' && g.pct !== '0,00').map(g => g.items.join(', ') + (h.grupos.length > 1 ? ' (+' + g.pct + '%)' : '')).join(' · ');
    const sinCambio = h => (h.grupos.find(g => g.pct === '0' || g.pct === '0,00') || { items: [] }).items;
    // paritaria por tramos que cargó el administrador (todas las filas con el mismo "grupo"): la más nueva
    const grupoAct = (() => { const g = {}; par.filter(p => p.grupo).forEach(p => { (g[p.grupo] = g[p.grupo] || []).push(p); }); const ls = Object.entries(g).sort((x, y) => y[1][0].mes.localeCompare(x[1][0].mes) || 0); ls.sort((x, y) => Math.max(...y[1].map(p => +p.mes.replace('-', ''))) - Math.max(...x[1].map(p => +p.mes.replace('-', '')))); return ls[0] ? { nombre: ls[0][0], filas: ls[0][1].slice().sort((a, b) => a.mes.localeCompare(b.mes) || (b.remunerativo - a.remunerativo)) } : null; })();
    const mesesGrupo = new Set(par.filter(p => p.grupo && p.remunerativo).map(p => p.mes));
    const tramos = historial.filter(h => h.b && !mesesGrupo.has(h.mes)).slice().reverse().map(h => ({ mes: h.mes, pct: Math.round((h.b.a / h.b.de - 1) * 10000) / 100, de: fijo(masMeses(h.mes, -1)), a: fijo(h.mes), items: itemsDe(h), igual: sinCambio(h) }));
    const anioP = hoy.slice(0, 4), delAnio = tramos.filter(t => t.mes.slice(0, 4) === anioP);
    const ORD = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo'];
    const bannerGrupo = grupoAct ? (() => {
      const F = grupoAct.filas, ini = F[0].mes, ult = F[F.length - 1].mes, antes = masMeses(ini, -1);
      const totRem = F.filter(p => p.remunerativo).reduce((t, p) => t + p.pct, 0);
      const fAntes = fijo(antes), fFin = fijo(ult);
      const porMes = {}; F.forEach(p => (porMes[p.mes] = porMes[p.mes] || []).push(p));
      const filas = Object.keys(porMes).sort().map(m => {
        const ps = porMes[m], rem = ps.filter(p => p.remunerativo), nr = ps.filter(p => !p.remunerativo);
        const est = m > hoy ? ['prox', 'Próximo'] : ['ok', m.slice(0, 7) === hoy ? 'Este mes' : 'Aplicado'];
        const dif = rem.length ? fijo(m) - fijo(masMeses(m, -1)) : 0;
        const partes = rem.map(p => `<b class="num aub-p">${SS.fmtN(p.pct, 2)}% rem.</b>`).concat(nr.map(p => `<b class="num aub-p nr">${SS.fmtN(p.pct, 2)}% no rem.</b>`)).join('<span class="aub-mas">+</span>');
        const det = [rem.length ? `Acumulado remunerativo: ${SS.fmtN(F.filter(p => p.remunerativo && p.mes <= m).reduce((t, p) => t + p.pct, 0), 2)}% sobre el sueldo de ${esc(nombreMes(antes).toLowerCase())}` : '',
          nr.map(p => `El ${SS.fmtN(p.pct, 2)}% no remunerativo se paga aparte${p.pasaAlBasico ? ' hasta ' + esc(nombreMes(masMeses(p.pasaAlBasico, -1)).toLowerCase()) : ''}`).join(' · ')].filter(Boolean).join(' · ');
        return `<div class="aub-f aub-g ${est[0]}"><span class="aub-n">${est[1]}</span><b>${esc(nombreMes(m))}</b><span class="aub-ps">${partes}</span><span class="num">${dif ? '+' + fmtPesos(dif) + ' en tu sueldo fijo' : 'Suma no remunerativa'}</span><small class="aub-it">${det}</small></div>`;
      }).join('');
      return `<section class="c g12 au-banner"><div class="aub-cab"><span class="aub-tag">${esc(grupoAct.nombre)}</span><b class="h">${Object.keys(porMes).length} tramos · +${SS.fmtN(totRem, 2)}% remunerativo en total</b>
        <span class="sub">Tu sueldo fijo (básico, antigüedad, paz social y adicional) pasa de ${fmtPesos(fAntes)} en ${esc(nombreMes(antes).toLowerCase())} a ${fmtPesos(fFin)} en ${esc(nombreMes(ult).toLowerCase())}: <b class="pos">+${fmtPesos(fFin - fAntes)}</b> por mes. Los no remunerativos se cobran como suma aparte, sobre el remunerativo del mes.</span></div>
        <div class="aub-l">${filas}</div></section>`;
    })() : '';
    const banner = bannerGrupo || (delAnio.length ? (() => {
      const ini = fijo(anioP + '-01') || delAnio[0].de, fin = fijo(hoy), tot = ini ? Math.round((fin / ini - 1) * 1000) / 10 : 0;
      return `<section class="c g12 au-banner"><div class="aub-cab"><span class="aub-tag">Paritaria ${anioP}</span><b class="h">${delAnio.length} ${delAnio.length === 1 ? 'aumento' : 'aumentos'} en el año · +${SS.fmtN(tot, 1)}%</b>
        <span class="sub">Tu sueldo fijo (básico, antigüedad, paz social y adicional) pasó de ${fmtPesos(ini)} en enero a ${fmtPesos(fin)}: <b class="pos">+${fmtPesos(fin - ini)}</b> por mes.</span></div>
        <div class="aub-l">${delAnio.map((t, i) => `<div class="aub-f"><span class="aub-n">${ORD[i] || (i + 1) + '.º'} aumento</span><b>${esc(nombreMes(t.mes))}</b><b class="num aub-p">+${SS.fmtN(t.pct, 2)}%</b><span class="num">+${fmtPesos(t.a - t.de)} en tu sueldo fijo</span><small class="aub-it">Subió: ${esc(t.items)}${t.igual.length ? ' · sin cambio: ' + esc(t.igual.join(', ')) : ''}</small></div>`).join('')}</div></section>`;
    })() : '');
    const opcMes = (val, vacio) => (vacio ? `<option value="">Sin fecha de fin</option>` : '') + Array.from({ length: 31 }, (_, i) => masMeses(hoy, i - 18)).map(m => `<option value="${m}"${m === val ? ' selected' : ''}>${esc(nombreMes(m))}</option>`).join('');
    const v = SS.pintar('aumentos', 'Aumentos y paritarias', 'Paritaria vigente · ' + SS.CAT_LBL(cat), '<div id="au"></div>');
    const cont = v.querySelector('#au');
    const pintar = () => {
      cont.innerHTML = `<div class="grilla">${banner}
      <section class="c g7 col"><div class="tit"><span class="k">Cargado por el administrador</span>${par.length + tramos.length ? `<span class="chip chico">Total ${SS.fmtN(par.filter(p => !p.grupo || p.remunerativo).reduce((t, p) => t + p.pct, 0) + tramos.reduce((t, x) => t + x.pct, 0), 2)}%</span>` : ''}</div>
        ${par.length + tramos.length ? `<div class="au-lista">${tramos.map(t => `<div class="au-f ok"><b class="au-pct h">${SS.fmtN(t.pct)}%</b><div><b>Desde ${esc(mc(t.mes))}</b><small>${esc(t.items)} · ya incluido en la escala</small></div><span class="au-est">En la escala</span></div>`).join('')}${par.map(p => { const [k, t] = estadoPar(p); return `<div class="au-f ${k}"><b class="au-pct h">${SS.fmtN(p.pct)}%</b>
          <div><b>${esc(periodo(p.mes, p.remunerativo ? '' : p.pasaAlBasico ? masMeses(p.pasaAlBasico, -1) : ''))}</b><small>${p.grupo ? (p.remunerativo ? 'Remunerativo · sobre el sueldo de antes de la paritaria' : 'Suma no remunerativa' + (p.pasaAlBasico ? ' hasta ' + MES_C[Number(masMeses(p.pasaAlBasico, -1).slice(5)) - 1].toLowerCase() : '')) + ' · ' + esc(p.grupo) : (p.remunerativo ? 'Al básico y adicionales · remunerativo' : 'Gratificación no rem.' + (p.pasaAlBasico ? ' · pasa al básico en ' + MES_C[Number(p.pasaAlBasico.slice(5)) - 1].toLowerCase() : ''))}${p.nombre ? ' · ' + esc(p.nombre) : ''}</small></div>
          <span class="au-est">${t}</span></div>`; }).join('')}</div>` : '<p class="vacio">El administrador todavía no cargó paritarias.</p>'}
        ${SS.esAdmin() ? '<a class="btn sec chico al-pie" href="#admin-config" style="align-self:flex-start;margin-top:12px">Cargar paritaria o escala</a>' : ''}</section>
      <section class="c g5 col"><span class="k">Básico de ${esc(SS.CAT_LBL(cat).toLowerCase())} hoy</span><div class="big num" style="margin-top:6px">${fmtPesos(z)}</div>
        <p class="sub" style="margin:2px 0 10px">${a && z ? `${z >= a ? '+' : ''}${Math.round((z / a - 1) * 1000) / 10}% en los últimos 9 meses` : 'Falta cargar la escala salarial.'}</p>
        ${SS.barras(evol, [{ k: 'b', n: 'Básico', c: '#5B8DEF' }, { k: 'nr', n: 'Suma no remunerativa', c: '#E07B2C' }], { ancho: 460, alto: 200, titulo: 'Evolución del básico', fmt: x => x >= 1e6 ? SS.fmtN(x / 1e6, 1) + ' M' : x ? SS.fmtN(x / 1e3, 0) + ' mil' : '0' })}
        <div class="ley-w al-pie" style="margin-top:8px"><span><i class="lc" style="--kc:#5B8DEF"></i>Básico</span><span><i class="lc" style="--kc:#E07B2C"></i>Suma no remunerativa</span></div></section>
      <section class="c g7 col au-form"><div class="tit"><span class="k">Nuevo aumento propio</span><span class="sub">Si tu empresa te dio algo aparte de la paritaria</span></div>
        <div class="au-campos"><label class="campo"><span>Porcentaje</span><input class="in" name="pct" inputmode="decimal" placeholder="Ej. 3" value="${esc(String(nuevo.pct))}"></label>
          <label class="campo"><span>Desde</span><select class="in" name="desde">${opcMes(nuevo.desde, false)}</select></label>
          <label class="campo"${nuevo.rem ? ' hidden' : ''}><span>Hasta</span><select class="in" name="hasta">${opcMes(nuevo.hasta, true)}</select></label></div>
        <div class="segs au-tipo"><button type="button" class="seg${nuevo.rem ? ' on' : ''}" data-rem="1">Remunerativo</button><button type="button" class="seg${nuevo.rem ? '' : ' on'}" data-rem="0">No remunerativo</button></div>
        ${nuevo.rem ? '' : `<label class="chk au-pasa"><input type="checkbox" name="pasa" ${nuevo.pasaAlBasico ? 'checked' : ''}><span>Después del "hasta" pasa al básico</span></label>`}
        <span class="k" style="margin:14px 0 8px">¿A qué ítems se aplica?</span>
        <div class="au-items">${ITEMS_AUM.map(([k, n, d]) => `<label class="chk"><input type="checkbox" data-item="${k}" ${nuevo.items.includes(k) ? 'checked' : ''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div>
        <button class="btn ancho al-pie" data-guardar-aum style="margin-top:16px">Guardar aumento</button></section>
      <section class="c g12 col au-hist"><div class="tit"><span class="k">Historial de aumentos · ${esc(SS.CAT_LBL(cat).toLowerCase())}</span><span class="sub">Sale de las escalas y valores cargados</span></div>
        ${historial.length ? historial.map(h => `<div class="auh-f"><div class="auh-m"><b class="h">${esc(nombreMes(h.mes))}</b>${h.b ? `<small>Básico ${fmtPesos(h.b.de)} → ${fmtPesos(h.b.a)}</small>` : ''}</div>
          <div class="auh-g">${h.grupos.map(g => `<div class="${g.pct === '0' || g.pct === '0,00' ? 'auh-0' : g.pct.startsWith('-') ? 'auh-neg' : ''}"><b class="num">${g.pct === '0' || g.pct === '0,00' ? 'Sin cambio' : (g.pct.startsWith('-') ? '' : '+') + g.pct + '%'}</b><span>${g.items.map(esc).join(' · ')}</span></div>`).join('')}</div></div>`).join('')
        : '<p class="vacio">Todavía no hay aumentos para mostrar: aparecen cuando el administrador carga escalas o valores de más de un mes.</p>'}</section>
      <section class="c g5 col"><div class="tit"><span class="k">Tus aumentos</span><span class="sub">Se suman a la paritaria en todos los cálculos</span></div>
        ${propios.length ? `<div class="au-lista">${propios.slice().sort((x, y) => y.desde.localeCompare(x.desde)).map(p => `<div class="au-f ${p.desde > hoy ? 'prox' : 'ok'}"><b class="au-pct h">${SS.fmtN(p.pct)}%</b>
          <div><b>${esc(periodo(p.desde, p.rem ? '' : p.hasta))}</b><small>${p.rem ? 'Remunerativo' : 'No remunerativo' + (p.pasaAlBasico && p.hasta ? ' · pasa al básico en ' + MES_C[Number(masMeses(p.hasta, 1).slice(5)) - 1].toLowerCase() : '')} · ${(p.items || []).map(k => (ITEMS_AUM.find(x => x[0] === k) || [k, k])[1].split(',')[0].toLowerCase()).join(', ')}</small></div>
          <button class="btn-ic" data-borrar-aum="${p.id}" aria-label="Borrar aumento">${SS.ic.basura}</button></div>`).join('')}</div>` : '<p class="vacio">Todavía no cargaste aumentos propios.</p>'}</section>
      </div>`;
    };
    pintar();
    const leer = () => { const q = n => cont.querySelector(`[name=${n}]`); nuevo.pct = q('pct').value; nuevo.desde = q('desde').value; nuevo.hasta = q('hasta').value; const pa = q('pasa'); if (pa) nuevo.pasaAlBasico = pa.checked; nuevo.items = [...cont.querySelectorAll('[data-item]:checked')].map(x => x.dataset.item); };
    const guardar = async () => {
      localStorage.setItem('ss-aumentos', JSON.stringify(propios));
      try { const pf = await SS.api('guardarPerfil', { aumentos: propios }); SS.D().perfil = Object.assign({}, pf, pf && Array.isArray(pf.aumentos) ? {} : { aumentos: propios }); } catch (_) { SS.D().perfil = Object.assign({}, SS.D().perfil, { aumentos: propios }); }
    };
    cont.addEventListener('click', async e => {
      const r = e.target.closest('[data-rem]'); if (r) { leer(); nuevo.rem = r.dataset.rem === '1'; pintar(); return; }
      const g = e.target.closest('[data-guardar-aum]');
      if (g) {
        leer(); const pct = Number(String(nuevo.pct).replace(',', '.').replace('%', ''));
        if (!(pct > 0 && pct <= 200)) return SS.toast('Poné un porcentaje válido', true);
        if (!nuevo.desde) return SS.toast('Elegí desde qué mes', true);
        if (!nuevo.rem && nuevo.hasta && nuevo.hasta < nuevo.desde) return SS.toast('El "hasta" es anterior al "desde"', true);
        if (!nuevo.items.length) return SS.toast('Elegí al menos un ítem', true);
        return SS.conBoton(g, async () => {
          propios.push({ id: Date.now(), pct, desde: nuevo.desde, hasta: nuevo.rem ? '' : nuevo.hasta, rem: nuevo.rem, pasaAlBasico: !nuevo.rem && nuevo.pasaAlBasico, items: nuevo.items.slice() });
          await guardar(); SS.estado.aumNuevo = null; SS.toast('Aumento guardado'); SS.ir();
        });
      }
      const b = e.target.closest('[data-borrar-aum]');
      if (b && await SS.confirmar('Borrar aumento', 'Se deja de sumar en los cálculos.', 'Borrar', true)) await SS.conBoton(b, async () => { propios = propios.filter(x => String(x.id) !== b.dataset.borrarAum); await guardar(); SS.ir(); });
    });
  };


  // ================= VACACIONES Y AGUINALDO =================
  function antiguedadAnios() { const u = SS.sesion || {}, p = SS.D().perfil || {}; if (u.ingreso) { const d = new Date(u.ingreso + 'T12:00:00'); return Math.max(0, (new Date() - d) / (365.25 * 864e5)); } return Number(p.antiguedadAnios) || 0; }
  SS.pantallas.vacaciones = async () => {
    const D = SS.D(), vac = (D.vacaciones || []).slice().sort((a, b) => b.desde.localeCompare(a.desde)), anio = new Date().getFullYear(), hoy = SS.hoyISO();
    const ant = antiguedadAnios(), ingreso = (SS.sesion || {}).ingreso || '';
    const tramo = ant < 5 ? 0 : ant < 10 ? 1 : ant < 20 ? 2 : 3, corresp = [14, 21, 28, 35][tramo];
    // Períodos: las vacaciones del año Y se habilitan en octubre de Y y se pueden tomar después. Se consumen de la más vieja a la más nueva.
    const ingY = ingreso ? Number(ingreso.slice(0, 4)) : 0;
    const habDe = f => Number(f.slice(5, 7)) >= 10 ? Number(f.slice(0, 4)) : Number(f.slice(0, 4)) - 1;
    const anioHab = habDe(hoy);
    const diasDe = Y => {
      if (!ingreso) return corresp;
      const fin = new Date(Y + '-12-31T12:00:00'), ini = new Date(ingreso + 'T12:00:00'), a = (fin - ini) / (365.25 * 864e5);
      if (Y === ingY) { const trab = Math.round((fin - ini) / 864e5) + 1; if (trab < 183) return Math.floor(trab / 20); }
      return a < 5 ? 14 : a < 10 ? 21 : a < 20 ? 28 : 35;
    };
    let cfg = {}; try { cfg = JSON.parse(localStorage.getItem('ss-vacanios') || '{}'); } catch (_) { }
    if ((D.perfil || {}).vacAnios && Object.keys(D.perfil.vacAnios).length) cfg = D.perfil.vacAnios;
    const anios = () => { const st = new Set(); for (let y = Math.max(ingY || anioHab, anioHab - 9); y <= anioHab; y++) st.add(y); Object.keys(cfg).forEach(y => st.add(Number(y))); return [...st].sort((a, b) => a - b); };
    const estadoDe = Y => cfg[Y] ? cfg[Y].estado : Y === anioHab ? 'pendientes' : 'revisar';
    const totalDe = Y => estadoDe(Y) === 'pendientes' ? (cfg[Y] && cfg[Y].dias != null ? Number(cfg[Y].dias) : diasDe(Y)) : 0;
    const asignar = recs => {
      const saldo = {}, uso = {}, porRec = {}, A = anios();
      A.forEach(Y => { saldo[Y] = totalDe(Y); uso[Y] = { tom: 0, plan: 0 }; });
      recs.slice().sort((a, b) => a.desde.localeCompare(b.desde)).forEach(r => {
        let falta = r.dias; const a = {};
        A.forEach(Y => { if (falta <= 0 || Y > habDe(r.desde) || saldo[Y] <= 0) return; const t = Math.min(falta, saldo[Y]); saldo[Y] -= t; falta -= t; a[Y] = t; uso[Y][r.hasta < hoy ? 'tom' : 'plan'] += t; });
        porRec[r.id] = { a, exceso: falta };
      });
      return { saldo, uso, porRec };
    };
    const txtAsig = x => Object.entries(x.a).map(([Y, d]) => `<span class="va-de">${Y}: ${d} ${d === 1 ? 'día' : 'días'}</span>`).join('') + (x.exceso ? `<span class="va-de exc">${x.exceso} sin período</span>` : '');
    const guardarCfg = async () => {
      localStorage.setItem('ss-vacanios', JSON.stringify(cfg));
      try { const pf = await SS.api('guardarPerfil', { vacAnios: cfg }); SS.D().perfil = Object.assign({}, pf, pf && pf.vacAnios ? {} : { vacAnios: cfg }); } catch (_) { SS.D().perfil = Object.assign({}, SS.D().perfil, { vacAnios: cfg }); }
    };
    const antTxt = (() => { const a = Math.floor(ant), m = Math.floor((ant - a) * 12); return a + (a === 1 ? ' año' : ' años') + (m ? ' y ' + m + (m === 1 ? ' mes' : ' meses') : ''); })();
    const v = SS.pintar('vacaciones', 'Vacaciones y aguinaldo', 'Antigüedad: ' + antTxt + (ingreso ? ' (ingreso ' + ingreso.slice(5, 7) + '/' + ingreso.slice(0, 4) + ')' : ''), '<div id="va"><div class="esqueleto" style="height:300px"></div></div>');
    const cont = v.querySelector('#va');
    // aguinaldo: 50% de la mejor remuneración mensual del semestre; vacaciones: (fijo + promedio de extras) / 25 por día
    const sem = new Date().getMonth() < 6 ? 1 : 2, desdeSem = SS.mesesSAC(anio + (sem === 1 ? '-06S' : '-12S'))[0];
    let ag = null, M6 = [];
    try { const M = await meses(desdeSem, 6); const mejor = M.slice().sort((a, b) => b.rem - a.rem)[0]; ag = { monto: mejor.rem / 2, mes: mejor }; } catch (_) { }
    try { M6 = (await meses(masMeses(SS.mesISO(), -5), 6)).filter(m => m.dias > 0); } catch (_) { }
    const sueldo = SSMotor.sueldoDe(SS.mesISO(), (SS.sesion || {}).categoria, D.config, SS.perfilCalc());
    const fijo = SSMotor.valorHora(sueldo) * 180;
    const promExtras = M6.length ? M6.reduce((s, m) => s + Math.max(0, m.rem - fijo), 0) / M6.length : 0;
    // estado del selector
    let vista = SS.estado.vacMes || SS.mesISO(), selA = '', selB = '';
    const D2 = SS.D(), hist = D2.diagrama || [];
    const tipo = f => SSMotor.tipoDelDia(f, hist);
    const enVac = f => vac.find(x => f >= x.desde && f <= x.hasta);
    // sugerencia: el próximo bloque de trabajo entero, desde hoy
    let sug = null;
    for (let i = 1; i < 120 && !sug; i++) { const f = SS.masDias(hoy, i), t = tipo(f); if (t && t.tipo === 'trabajo' && t.primero && !vac.some(x => x.hasta >= f && x.desde <= SS.masDias(f, t.largo - 1))) sug = { a: f, b: SS.masDias(f, t.largo - 1), turno: t.turno, largo: t.largo }; }
    if (sug) { let antes = 0, desp = 0; while (antes < 60 && (tipo(SS.masDias(sug.a, -antes - 1)) || {}).tipo === 'franco') antes++; while (desp < 60 && (tipo(SS.masDias(sug.b, desp + 1)) || {}).tipo === 'franco') desp++; sug.total = antes + sug.largo + desp; }
    const nDias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5) + 1;
    const pintar = () => {
      const n = SS.diasDelMes(vista), dow = (new Date(vista + '-01T12:00:00').getDay() + 6) % 7;
      let celdas = '<b>L</b><b>M</b><b>M</b><b>J</b><b>V</b><b>S</b><b>D</b>' + '<span class="v-vacio"></span>'.repeat(dow);
      for (let d = 1; d <= n; d++) {
        const f = vista + '-' + SS.pad(d), t = tipo(f), ya = enVac(f);
        const inSel = selA && (selB ? f >= selA && f <= selB : f === selA);
        const k = inSel ? 'k-sel' : ya ? 'k-vacy' : !t ? 'k-nada' : t.tipo === 'franco' ? 'k-franco' : t.turno === 'noche' ? 'k-noche' : 'k-dia';
        celdas += `<button type="button" class="${k}${f === hoy ? ' hoy' : ''}" data-vd="${f}" aria-pressed="${!!inSel}" aria-label="${esc(SS.fechaLarga(f))}">${d}</button>`;
      }
      const dSel = selA ? nDias(selA, selB || selA) : 0;
      const R = asignar(vac), quedan = anios().reduce((t, Y) => t + R.saldo[Y], 0);
      const Rs = dSel ? asignar(vac.concat([{ id: 'nuevo', desde: selA, hasta: selB || selA, dias: dSel }])).porRec.nuevo : null;
      const revisar = anios().filter(Y => estadoDe(Y) === 'revisar');
      const filaAnio = Y => {
        const e = estadoDe(Y), tot = totalDe(Y), u = R.uso[Y], sal = R.saldo[Y], base = Math.max(diasDe(Y), tot);
        const usado = e === 'tomadas' || (tot > 0 && sal === 0 && !u.plan) || (tot === 0 && e === 'pendientes');
        const pct = n => base ? Math.min(100, n / base * 100).toFixed(1) : 0;
        const barra = e === 'revisar' ? '' : e === 'tomadas' ? `<i class="u" style="width:100%"></i>` : `<i class="u" style="width:${pct(base - tot + u.tom)}%"></i><i class="p" style="width:${pct(u.plan)}%"></i>`;
        const txt = e === 'revisar' ? `<span class="va-rev">¿Te las tomaste?</span><span class="va-bts"><button class="btn chico sec" data-va-tom="${Y}">Sí, ya me las tomé</button><button class="btn chico" data-va-pend="${Y}">No, las tengo pendientes</button></span>`
          : usado ? `<span class="va-usada">Utilizadas${e === 'tomadas' ? '' : ' · ' + (u.tom || base) + ' días'}</span>`
          : `<span>${base - tot + u.tom ? `<b class="va-u">Usadas ${base - tot + u.tom}</b> · ` : ''}${u.plan ? `<b class="va-p">Planificadas ${u.plan}</b> · ` : ''}<b class="va-q">Quedan ${sal}</b></span>`;
        return `<div class="va-anio${usado ? ' rojo' : ''}${e === 'revisar' ? ' rev' : ''}"><div class="va-y"><b>${Y}</b><small>${diasDe(Y)} días</small></div>
          ${e === 'revisar' ? '' : `<div class="va-barra">${barra}</div>`}<div class="va-txt">${txt}</div>
          <button class="btn-ic" data-va-ed="${Y}" aria-label="Editar vacaciones ${Y}">${SS.ic.lapiz}</button></div>`;
      };
      cont.innerHTML = `<div class="grilla">
        <div class="g12 esc-vac">${[['14', 'hasta 5 años'], ['21', '5 a 10'], ['28', '10 a 20'], ['35', 'más de 20']].map(([d, t], i) => `<div class="${i === tramo ? 'on' : ''}"><b class="h">${d}</b><small>${t}</small></div>`).join('')}
          <div class="disp"><small class="k">Te quedan para tomar</small><b class="h">${quedan} ${quedan === 1 ? 'día' : 'días'}</b><small>${revisar.length ? `Revisá ${revisar.length === 1 ? 'el año ' + revisar[0] : revisar.length + ' años'} abajo` : 'Se habilitan cada octubre'}</small></div></div>
        <section class="c g6 col"><div class="tit"><span class="k">Elegí tus vacaciones</span>${dSel ? `<span class="chip chico ch-vac">${dSel} días corridos</span>` : '<span class="sub">Tocá el primer y el último día</span>'}</div>
          <div class="mesbar v-mes"><button class="fl" data-vm="-1" aria-label="Mes anterior">${SS.ic.izq}</button><span class="mes">${esc(nombreMes(vista))}</span><button class="fl" data-vm="1" aria-label="Mes siguiente">${SS.ic.der}</button></div>
          <div class="v-cal">${celdas}</div>
          <div class="ley-w" style="margin-top:10px"><span><i class="lc k-sel"></i>Vacaciones</span><span><i class="lc k-vacy"></i>Ya cargadas</span><span><i class="lc k-franco"></i>Franco</span><span><i class="lc k-dia"></i>Turno día</span><span><i class="lc k-noche"></i>Turno noche</span></div>
          ${sug ? `<button type="button" class="sugerencia" data-sug><b>Sugerencia:</b> del ${fechaCorta(sug.a)} al ${fechaCorta(sug.b)} cubre tu turno ${sug.turno === 'noche' ? 'noche' : 'día'} entero. Con los francos de antes y después quedan <b>${sug.total} días seguidos</b> sin trabajar. <u>Usar estas fechas</u></button>` : ''}
          ${Rs ? `<div class="va-sel${Rs.exceso ? ' exc' : ''}"><span>Se descuentan de</span><span class="va-des">${txtAsig(Rs)}</span>${Rs.exceso ? `<small>Te pasás por ${Rs.exceso} ${Rs.exceso === 1 ? 'día' : 'días'} de lo disponible. Si tenés días de años anteriores, marcalos en "Tus vacaciones por año".</small>` : ''}</div>` : ''}
          <label class="campo" style="margin-top:12px"><span>Nota (opcional)</span><input class="in" name="vnota" maxlength="200"></label>
          <button class="btn ancho al-pie" data-guardar-vac ${dSel ? '' : 'disabled'}>Guardar fechas</button></section>
        <div class="g6 pila">
          <section class="c col"><div class="tit"><span class="k">Cómo se pagan</span><span class="sub">${dSel ? dSel + ' días' : 'Estimado por cada 14 días'}</span></div>
            ${(() => { const d = dSel || 14, vv = (fijo + promExtras) / 25 * d, de = fijo / 30 * d; return `
            <div class="fila"><span>Vacaciones: (fijo + promedio de extras) ÷ 25 × ${d}</span><b class="num">${fmtPesos(vv)}</b></div>
            <div class="fila"><span>Descuento por días no trabajados: fijo ÷ 30 × ${d}</span><b class="num neg">− ${fmtPesos(de)}</b></div>
            <div class="fila"><span><b>A favor por vacaciones</b></span><b class="num pos">${fmtPesos(vv - de)}</b></div>
            <p class="sub" style="margin:8px 0 0">Fijo ${fmtPesos(fijo)} (básico, antigüedad, paz social y adicional). ${M6.length ? 'Promedio de extras de los últimos ' + M6.length + (M6.length === 1 ? ' mes cargado' : ' meses cargados') + ': ' + fmtPesos(promExtras) + '.' : 'Todavía no hay meses cargados para promediar las extras.'}</p>`; })()}</section>
          <section class="c col"><div class="tit"><span class="k">Aguinaldo ${sem === 1 ? 'junio' : 'diciembre'}</span></div><div class="big num">${ag ? fmtPesos(ag.monto) : '—'}</div>
            <p class="sub al-pie" style="margin:6px 0 0">${ag && ag.mes.rem ? 'Estimado: 50% de la mejor remuneración del semestre (' + esc(ag.mes.etiqueta) + ', ' + fmtPesos(ag.mes.rem) + ').' : 'Cargá tus días para estimarlo.'}</p></section>
        </div>
        <section class="c g12"><div class="tit"><span class="k">Tus vacaciones por año</span><span class="ley-w"><span><i class="lc va-lu"></i>Utilizadas</span><span><i class="lc k-sel"></i>Planificadas</span><span><i class="lc va-lq"></i>Disponibles</span></span></div>
          <p class="sub" style="margin:0 0 6px">Las de cada año se habilitan en octubre. Cuando cargás fechas se usan primero los días más viejos.</p>
          <div class="va-anios">${anios().slice().reverse().map(filaAnio).join('')}</div></section>
        <section class="c g12"><div class="tit"><span class="k">Períodos</span><span class="sub">${ingreso ? 'Días según la Ley de Contrato de Trabajo' : '<a href="#perfil">Cargá tu fecha de ingreso</a> para calcular bien los días'}</span></div>
          ${vac.length ? vac.map(x => `<div class="fila"><span><b>${fechaCorta(x.desde)} al ${fechaCorta(x.hasta)}</b> · ${x.dias} días${x.nota ? ' · ' + esc(x.nota) : ''}<span class="va-des">${R.porRec[x.id] ? txtAsig(R.porRec[x.id]) : ''}</span></span><span style="display:flex;gap:10px;align-items:center">${x.hasta < hoy ? '<span class="pill p-vig">Tomadas</span>' : '<span class="pill p-pend">Planificadas</span>'}<button class="btn-ic" data-borrar="${x.id}" aria-label="Borrar">${SS.ic.basura}</button></span></div>`).join('') : '<p class="vacio">Todavía no registraste vacaciones.</p>'}</section></div>`;
    };
    pintar();
    cont.addEventListener('click', async e => {
      const vm = e.target.closest('[data-vm]'); if (vm) { vista = masMeses(vista, Number(vm.dataset.vm)); SS.estado.vacMes = vista; pintar(); return; }
      const vd = e.target.closest('[data-vd]');
      if (vd) { const f = vd.dataset.vd; if (!selA || selB) { selA = f; selB = ''; } else if (f < selA) { selB = selA; selA = f; } else selB = f; pintar(); return; }
      if (e.target.closest('[data-sug]') && sug) { selA = sug.a; selB = sug.b; vista = sug.a.slice(0, 7); pintar(); return; }
      const tom = e.target.closest('[data-va-tom]'); if (tom) { cfg[tom.dataset.vaTom] = { estado: 'tomadas' }; await guardarCfg(); pintar(); return; }
      const pe = e.target.closest('[data-va-pend]'); if (pe) { cfg[pe.dataset.vaPend] = { estado: 'pendientes', dias: diasDe(Number(pe.dataset.vaPend)) }; await guardarCfg(); pintar(); return; }
      const ed = e.target.closest('[data-va-ed]');
      if (ed) {
        const Y = Number(ed.dataset.vaEd); let est = estadoDe(Y) === 'tomadas' ? 'tomadas' : 'pendientes';
        const { h, cerrar } = SS.hoja(`<h2>Vacaciones ${Y}</h2><p class="sub">Se habilitaron en octubre de ${Y}. Te corresponden ${diasDe(Y)} días.</p>
          <div class="arreglos va-arr"><button type="button" class="arr" data-est="tomadas"><i></i><span><b>Ya me las tomé</b><small>Antes de usar la app o sin cargarlas acá</small></span></button>
          <button type="button" class="arr" data-est="pendientes"><i></i><span><b>Las tengo pendientes</b><small>Las fechas que cargues acá se descuentan de estos días</small></span></button></div>
          <label class="campo va-cuantos"><span>¿Cuántos días te quedaban de ${Y}, sin contar los que cargues acá?</span><input class="in" type="number" min="0" max="60" name="vadias" value="${cfg[Y] && cfg[Y].dias != null ? cfg[Y].dias : diasDe(Y)}"></label>
          <div class="acciones">${cfg[Y] ? '<button class="btn sec" data-va-reset>Sin revisar</button>' : '<button class="btn sec" data-cerrar>Cancelar</button>'}<button class="btn" data-ok>Guardar</button></div>`);
        const marcar = () => { h.querySelectorAll('[data-est]').forEach(b => b.classList.toggle('on', b.dataset.est === est)); h.querySelector('.va-cuantos').hidden = est !== 'pendientes'; };
        marcar(); h.querySelectorAll('[data-est]').forEach(b => b.onclick = () => { est = b.dataset.est; marcar(); });
        const rs = h.querySelector('[data-va-reset]'); if (rs) rs.onclick = ev => SS.conBoton(ev.currentTarget, async () => { delete cfg[Y]; await guardarCfg(); cerrar(); pintar(); });
        h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
          cfg[Y] = est === 'tomadas' ? { estado: 'tomadas' } : { estado: 'pendientes', dias: Math.max(0, Math.min(60, Math.round(Number(h.querySelector('[name=vadias]').value) || 0))) };
          await guardarCfg(); cerrar(); SS.toast('Vacaciones ' + Y + ' guardadas'); pintar();
        });
        return;
      }
      const g = e.target.closest('[data-guardar-vac]');
      if (g && selA) return SS.conBoton(g, async () => { SS.D().vacaciones = await SS.api('guardarVacaciones', { desde: selA, hasta: selB || selA, nota: (cont.querySelector('[name=vnota]') || {}).value || '' }); SS.toast('Vacaciones guardadas'); SS.ir(); });
      const b = e.target.closest('[data-borrar]');
      if (b && await SS.confirmar('Borrar vacaciones', 'Se borra este período.', 'Borrar', true)) await SS.conBoton(b, async () => { SS.D().vacaciones = await SS.api('borrarVacaciones', b.dataset.borrar); SS.ir(); });
    });
  };

})();
