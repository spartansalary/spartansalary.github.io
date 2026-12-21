/* Spartan Salary · recibo: lectura del PDF en el celular (no se sube), comparación con lo calculado y libro de horas adeudadas. */
(function () {
  'use strict';
  const SS = window.SS, { esc, fmtPesos, fmtH, nombreMes, fechaCorta } = SS;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  // conceptos que se buscan en el recibo (por palabras, en mayúsculas y sin tildes)
  const CONCEPTOS = [
    { k: 'e50n', n: 'Extras 50% nocturnas', re: /\b50\s*%.*NOC|NOC.*\b50\s*%|EXTRA.*\b50\b.*NOC/, horas: true },
    { k: 'e100n', n: 'Extras 100% nocturnas', re: /\b100\s*%.*NOC|NOC.*\b100\s*%|EXTRA.*\b100\b.*NOC/, horas: true },
    { k: 'e50', n: 'Extras 50%', re: /\b50\s*%|EXTRA.*\b50\b/, horas: true },
    { k: 'e100', n: 'Extras 100%', re: /\b100\s*%|EXTRA.*\b100\b/, horas: true },
    { k: 'desarraigo', n: 'Desarraigo', re: /DESARR|\bDFD\b/ },
    { k: 'presentismo', n: 'Presentismo', re: /PRESENT|ASISTENCIA/ },
    { k: 'pazSocial', n: 'Paz social', re: /PAZ\s*SOCIAL/ },
    { k: 'adicionalCampo', n: 'Adicional torre/campo', re: /ADIC.*(TORRE|CAMPO|YACIM)/ },
    { k: 'antiguedad', n: 'Antigüedad', re: /ANTIG/ },
    { k: 'basico', n: 'Básico', re: /BASICO|SUELDO\s*BAS/ },
    { k: 'v22', n: 'Vianda 22 h', re: /VIANDA.*22|22\s*H.*VIANDA/, cant: true },
    { k: 'v10', n: 'Vianda 10 h', re: /VIANDA.*10|10\s*H.*VIANDA/, cant: true },
    { k: 'v8', n: 'Vianda 8 h', re: /VIANDA.*\b8\b|\b8\s*H.*VIANDA|^VIANDA$/, cant: true },
    { k: 'desayuno', n: 'Desayuno', re: /DESAYUNO/, cant: true },
    { k: 'merienda', n: 'Merienda', re: /MERIENDA/, cant: true },
    { k: 'bruto', n: 'Total bruto', re: /TOTAL\s*(HABERES|BRUTO|REMUNERACIONES)|^BRUTO/ },
    { k: 'neto', n: 'Neto', re: /NETO/ }
  ];
  const norm = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const aNum = s => { const n = SS.numAR(s); return n == null ? NaN : n; };
  const numeros = l => (l.match(/-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{1,2}|-?\d+(?:\.\d+)?/g) || []).map(aNum).filter(n => isFinite(n));

  /** Lee las líneas de texto de un PDF con pdf.js (todo en el dispositivo). */
  async function lineasPDF(archivo) {
    if (!window.pdfjsLib) {
      await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de PDF. Revisá tu conexión.')); document.head.appendChild(s); });
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    }
    const pdf = await window.pdfjsLib.getDocument({ data: await archivo.arrayBuffer() }).promise;
    const out = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 4); p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      const filas = {};
      tc.items.forEach(it => { const y = Math.round(it.transform[5] / 3) * 3; (filas[y] = filas[y] || []).push({ x: it.transform[4], s: it.str }); });
      Object.keys(filas).map(Number).sort((a, b) => b - a).forEach(y => out.push(filas[y].sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    return out.filter(Boolean);
  }
  /** Interpreta el recibo: conceptos encontrados, horas (cantidad) y montos (último número de la línea). */
  function interpretar(lineas) {
    const r = { conceptos: [], horas: {}, montos: {}, cantidades: {}, periodo: '' };
    const txt = norm(lineas.join('\n'));
    const mp = txt.match(/(?:PERIODO|MES|LIQUIDACION)[^\n]{0,30}?(\d{1,2})\s*[\/-]\s*(20\d{2})/) || txt.match(/\b(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})\b/);
    if (mp) r.periodo = mp[2] + '-' + String(mp[1]).padStart(2, '0');
    else { const mm = txt.match(/(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\s*(?:DE\s*)?(20\d{2})/); if (mm) r.periodo = mm[2] + '-' + String(['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'].indexOf(mm[1].replace('SETIEMBRE', 'SEPTIEMBRE')) + 1).padStart(2, '0'); }
    lineas.forEach(l => {
      // el nombre del concepto: sin el código del principio ni los importes (se dejan los "50%", "8 HS", etc.)
      const nombre = norm(l).replace(/^\s*\d{2,6}\s+/, '').replace(/-?\b\d{1,3}(?:\.\d{3})*,\d{1,2}\b/g, ' ').replace(/\s+/g, ' ').trim();
      const c = CONCEPTOS.find(x => x.re.test(nombre));
      if (!c || r.montos[c.k] != null) return;
      const ns = numeros(l.replace(/\b(50|100)\s*%/g, '').replace(/\b(22|10|8)\s*H(S)?\b/gi, ''));
      if (!ns.length) return;
      const monto = ns[ns.length - 1];
      r.montos[c.k] = monto;
      if ((c.horas || c.cant) && ns.length >= 2) { const q = ns[ns.length - 2]; if (q > 0 && q < 500) (c.horas ? r.horas : r.cantidades)[c.k] = q; }
      r.conceptos.push({ k: c.k, nombre: c.n, linea: l.slice(0, 120), monto, cantidad: (c.horas ? r.horas : r.cantidades)[c.k] || null });
    });
    return r;
  }
  SS.reciboInterpretar = interpretar; // para las pruebas

  // ================= PANTALLA RECIBO =================
  SS.pantallas.recibo = async (p) => {
    const mes = /^\d{4}-\d{2}$/.test(p.m || '') ? p.m : (SS.estado.mesRecibo || SS.masMeses(SS.mesISO(), -1));
    SS.estado.mesRecibo = mes;
    // mes = mes trabajado. Se cobra a mes vencido: el recibo del mes siguiente trae estas horas.
    const mesRec = SS.masMeses(mes, 1);
    const v = SS.pintar('recibo', 'Recibo de ' + nombreMes(mesRec), 'Horas de ' + nombreMes(mes).toLowerCase(), SS.mesbarHTML(mes) + '<div id="rc"><div class="esqueleto" style="height:260px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mesRecibo, m => { location.hash = 'recibo?m=' + m; });
    let guardado = null;
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); const r = await SS.api('recibos', mes); guardado = r[0] || null; } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('rc'); if (!cont) return;
    const calc = SS.calcularMes(mes);
    let datos = guardado ? guardado.datos : null;
    const pintar = () => {
      cont.innerHTML = `<div class="grilla">
        <section class="c g5"><div class="tit"><h3>${datos ? 'Recibo cargado' : 'Subí tu recibo'}</h3>${datos ? '<span class="tag v">Guardado</span>' : ''}</div>
          <p class="sub" style="margin:0 0 12px">El PDF se lee en tu celular y <b>no se sube a ningún lado</b>: solo se guardan los números para comparar.</p>
          <label class="btn ancho" style="cursor:pointer">${SS.ic.subir}<span>${datos ? 'Cambiar PDF' : 'Elegir PDF del recibo'}</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
          <button class="btn sec ancho" style="margin-top:10px" data-manual>Cargar los números a mano</button>
          ${datos ? `<button class="btn peligro ancho" style="margin-top:10px" data-borrar>Borrar recibo de ${esc(SS.MESES[Number(mesRec.slice(5)) - 1])}</button>` : ''}
          <p class="sub" style="margin-top:12px">El recibo de <b>${esc(nombreMes(mesRec).toLowerCase())}</b> trae las horas de <b>${esc(nombreMes(mes).toLowerCase())}</b> (se cobra a mes vencido). Arriba elegís el mes trabajado.</p></section>
        <section class="c g7">${datos ? comparacion(datos, calc) : `<div class="tit"><h3>Lo que calcula la app</h3></div>${resumenApp(calc)}`}</section></div>`;
    };
    pintar();
    cont.addEventListener('change', async e => {
      const inp = e.target.closest('[data-pdf]'); if (!inp || !inp.files[0]) return;
      const f = inp.files[0]; inp.value = '';
      if (f.size > 8e6) return SS.toast('El PDF es muy grande (máximo 8 MB)', true);
      SS.toast('Leyendo el recibo…');
      try {
        const lineas = await lineasPDF(f);
        if (!lineas.length) throw new Error('El PDF no tiene texto (puede ser una foto escaneada). Cargá los números a mano.');
        const r = interpretar(lineas);
        if (r.periodo && r.periodo !== mesRec) {
          if (await SS.confirmar('Otro período', 'El recibo parece ser de ' + nombreMes(r.periodo) + ', que trae las horas de ' + nombreMes(SS.masMeses(r.periodo, -1)).toLowerCase() + '. ¿Lo cargo ahí?', 'Sí, cambiar')) { SS.estado.reciboPendiente = r; location.hash = 'recibo?m=' + SS.masMeses(r.periodo, -1); return; }
        }
        revisar(r);
      } catch (x) { SS.toast(x.message, true); }
    });
    if (SS.estado.reciboPendiente) { const r = SS.estado.reciboPendiente; SS.estado.reciboPendiente = null; setTimeout(() => revisar(r), 50); }
    cont.addEventListener('click', async e => {
      if (e.target.closest('[data-manual]')) revisar(datos ? { montos: Object.assign({}, datos.montos), horas: Object.assign({}, datos.horas), cantidades: Object.assign({}, datos.cantidades || {}) } : { montos: {}, horas: {}, cantidades: {} });
      const bd = e.target.closest('[data-borrar]');
      if (bd && await SS.confirmar('Borrar recibo', 'Se borran los números guardados de este recibo.', 'Borrar', true)) {
        await SS.conBoton(bd, async () => { SS.D().recibos = await SS.api('borrarRecibo', mes); datos = null; pintar(); SS.toast('Recibo borrado'); });
      }
      const ad = e.target.closest('[data-adeudar]');
      if (ad) await SS.conBoton(ad, async () => {
        const difs = JSON.parse(ad.dataset.adeudar);
        for (const d of difs) SS.D().deuda = await SS.api('guardarDeuda', { periodo: mes, concepto: d.concepto, horas: d.horas, monto: d.monto, estado: 'pendiente', nota: 'Desde la comparación del recibo' });
        SS.toast('Agregado a horas adeudadas'); location.hash = 'deuda';
      });
    });

    // revisar y corregir lo leído antes de guardar
    function revisar(r) {
      const campo = (k, n, valor, tipo) => `<label class="campo" style="margin-bottom:8px"><span>${esc(n)}</span><input class="in num" inputmode="decimal" data-${tipo}="${k}" value="${valor == null ? '' : String(valor).replace('.', ',')}"></label>`;
      const { h, cerrar } = SS.hoja(`<h2>Revisá el recibo de ${esc(nombreMes(mesRec))}</h2><p class="sub" style="margin-top:-6px">Se compara con las horas de ${esc(nombreMes(mes).toLowerCase())}.</p>
        <p class="sub" style="margin-top:-6px">${r.conceptos ? 'Esto es lo que se leyó del PDF. Corregí lo que haga falta.' : 'Escribí lo que dice tu recibo.'}</p>
        <p class="k" style="margin:12px 0 8px">Horas</p><div class="segs" style="flex-wrap:wrap">${['e50', 'e50n', 'e100', 'e100n'].map(k => `<div style="flex:1 1 45%">${campo(k, { e50: 'Extras 50%', e50n: '50% nocturnas', e100: 'Extras 100%', e100n: '100% nocturnas' }[k], r.horas[k], 'h')}</div>`).join('')}</div>
        <p class="k" style="margin:12px 0 8px">Montos ($)</p>
        ${['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'e50', 'e50n', 'e100', 'e100n', 'desarraigo', 'presentismo', 'bruto', 'neto'].map(k => campo(k, (CONCEPTOS.find(c => c.k === k) || { n: k }).n, r.montos[k], 'm')).join('')}
        <p class="k" style="margin:12px 0 8px">Viandas (cantidad)</p><div class="segs" style="flex-wrap:wrap">${['v8', 'v10', 'desayuno', 'merienda', 'v22'].map(k => `<div style="flex:1 1 30%">${campo(k, (CONCEPTOS.find(c => c.k === k)).n, r.cantidades[k], 'q')}</div>`).join('')}</div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Comparar y guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const lee = a => { const o = {}; h.querySelectorAll(`[data-${a}]`).forEach(i => { const t = i.value.trim(); if (t !== '') { const n = aNum(t); if (isFinite(n)) o[i.dataset[a]] = n; } }); return o; };
        const d = { periodo: mes, horas: lee('h'), montos: lee('m'), cantidades: lee('q'), conceptos: (r.conceptos || []).map(c => ({ k: c.k, nombre: c.nombre, monto: c.monto, cantidad: c.cantidad })) };
        if (d.montos.bruto == null) d.montos.bruto = ['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'e50', 'e50n', 'e100', 'e100n', 'desarraigo', 'presentismo'].reduce((s, k) => s + (d.montos[k] || 0), 0);
        d.bruto = d.montos.bruto || 0; d.neto = d.montos.neto || 0;
        const cmp = diferencias(d, calc);
        SS.D().recibos = await SS.api('guardarRecibo', d, { difs: cmp.difs, brutoApp: calc.liquidacion.bruto });
        const H = calc.liquidacion.horas;
        SS.api('guardarResumen', { periodo: mes, horas: Object.values(H).reduce((a, b) => a + b, 0) - H.viaje, e50: H.e50 + H.e50n, e100: H.e100 + H.e100n, nocturnas: calc.liquidacion.nocturnas, brutoApp: calc.liquidacion.bruto, brutoRecibo: d.bruto, netoRecibo: d.neto, diferencia: d.bruto - calc.liquidacion.bruto }).catch(() => { });
        datos = d; cerrar(); pintar(); SS.toast('Recibo guardado y comparado');
      });
    }
  };

  function resumenApp(calc) {
    const L = calc.liquidacion, H = L.horas;
    return [['Extras 50%', fmtH(H.e50)], ['Extras 50% nocturnas', fmtH(H.e50n)], ['Extras 100%', fmtH(H.e100)], ['Extras 100% nocturnas', fmtH(H.e100n)], ['Bruto estimado', fmtPesos(L.bruto)]]
      .map(([a, b]) => `<div class="fila"><span>${a}</span><b class="num">${b}</b></div>`).join('') + '<p class="sub">Cuando subas el recibo vas a ver la diferencia concepto por concepto.</p>';
  }
  /** Diferencias por concepto: horas (recibo − app) y su valor al valor hora de la app. */
  function diferencias(d, calc) {
    const L = calc.liquidacion, vh = L.valorHora, C = SSMotor.COEF, difs = [];
    const nombres = { e50: 'Extras 50%', e50n: 'Extras 50% nocturnas', e100: 'Extras 100%', e100n: 'Extras 100% nocturnas' };
    ['e50', 'e50n', 'e100', 'e100n'].forEach(k => {
      if (d.horas[k] == null) return;
      const dif = Math.round((d.horas[k] - L.horas[k]) * 100) / 100;
      if (Math.abs(dif) >= 0.25) difs.push({ k, concepto: nombres[k], horas: -dif, monto: Math.round(-dif * vh * C[k] * 100) / 100 });
    });
    return { difs };
  }
  function comparacion(d, calc) {
    const L = calc.liquidacion, H = L.horas;
    const filasH = [['e50', 'Extras 50%'], ['e50n', '50% nocturnas'], ['e100', 'Extras 100%'], ['e100n', '100% nocturnas']].map(([k, n]) => {
      const rv = d.horas[k], av = H[k], dif = rv == null ? null : rv - av;
      return `<tr><td>${n}</td><td class="d">${fmtH(av)}</td><td class="d">${rv == null ? '—' : fmtH(rv)}</td><td class="d ${dif == null ? '' : dif < -0.2 ? 'neg' : dif > 0.2 ? 'pos' : ''}">${dif == null ? '—' : (dif > 0 ? '+' : '') + SS.fmtN(dif)}</td></tr>`;
    }).join('');
    const mk = [['basico', 'Básico'], ['pazSocial', 'Paz social'], ['adicionalCampo', 'Adic. torre/campo'], ['e50', 'Extras 50%'], ['e50n', '50% noct.'], ['e100', 'Extras 100%'], ['e100n', '100% noct.'], ['desarraigo', 'Desarraigo'], ['presentismo', 'Presentismo']];
    const filasM = mk.map(([k, n]) => { const rv = d.montos[k], av = L.montos[k] || 0; const dif = rv == null ? null : rv - av;
      return `<tr><td>${n}</td><td class="d">${fmtPesos(av)}</td><td class="d">${rv == null ? '—' : fmtPesos(rv)}</td><td class="d ${dif == null ? '' : dif < -1 ? 'neg' : dif > 1 ? 'pos' : ''}">${dif == null ? '—' : fmtPesos(dif)}</td></tr>`; }).join('');
    const { difs } = diferencias(d, calc);
    const faltan = difs.filter(x => x.horas > 0);
    const dBruto = (d.bruto || 0) - L.bruto;
    return `<div class="tit"><h3>Recibo vs. app</h3><span class="tag ${dBruto < -1 ? 'r' : 'v'}">${dBruto < -1 ? 'Te pagaron menos' : 'Coincide o más'}</span></div>
      <div class="segs" style="margin-bottom:12px"><div class="c" style="flex:1;padding:10px"><span class="k">Recibo</span><div class="h num" style="font-size:20px;font-weight:700">${fmtPesos(d.bruto)}</div></div>
      <div class="c" style="flex:1;padding:10px;margin:0"><span class="k">App</span><div class="h num" style="font-size:20px;font-weight:700">${fmtPesos(L.bruto)}</div></div></div>
      <div class="scrollx"><table class="tabla"><thead><tr><th>Horas</th><th class="d">App</th><th class="d">Recibo</th><th class="d">Dif.</th></tr></thead><tbody>${filasH}</tbody></table></div>
      ${faltan.length ? `<div class="c" style="margin-top:12px;border-color:color-mix(in srgb,var(--bad) 45%,transparent)"><b>Faltan ${fmtH(faltan.reduce((s, x) => s + x.horas, 0))} en el recibo</b>
        <p class="sub" style="margin:4px 0 10px">Valen aprox. ${fmtPesos(faltan.reduce((s, x) => s + x.monto, 0))} al valor hora de la app.</p>
        <button class="btn chico" data-adeudar='${esc(JSON.stringify(faltan))}'>Agregar a horas adeudadas</button></div>` : '<p class="okmsg" style="margin-top:10px">✓ Las horas del recibo coinciden con las tuyas.</p>'}
      <details style="margin-top:12px"><summary class="k" style="cursor:pointer">Comparar montos</summary><div class="scrollx"><table class="tabla"><thead><tr><th>Concepto</th><th class="d">App</th><th class="d">Recibo</th><th class="d">Dif.</th></tr></thead><tbody>${filasM}</tbody></table></div></details>
      <div class="fila" style="margin-top:8px"><span>Neto estimado por la app <span class="sub">(sin ganancias)</span></span><b class="num">${fmtPesos(L.neto)}</b></div>
      ${d.neto ? `<div class="fila"><span>Neto cobrado</span><b class="num">${fmtPesos(d.neto)}</b></div>
        <div class="fila"><span>Diferencia <span class="sub">(incluye ganancias)</span></span><b class="num ${d.neto - L.neto < -1 ? 'neg' : 'pos'}">${fmtPesos(d.neto - L.neto)}</b></div>` : ''}`;
  }

  // ================= HORAS ADEUDADAS =================
  SS.pantallas.deuda = () => {
    const D = SS.D(), lista = D.deuda || [];
    const pend = lista.filter(x => x.estado === 'pendiente');
    const tot = pend.reduce((s, x) => s + x.monto, 0), horas = pend.reduce((s, x) => s + x.horas, 0);
    const cobrado = lista.filter(x => x.estado === 'cobrado').reduce((s, x) => s + x.monto, 0);
    const v = SS.pintar('deuda', 'Horas adeudadas', 'Lo que falta cobrar', `<div class="grilla">
      <section class="c g4"><span class="k">Total adeudado</span><div class="big num ${tot > 0 ? 'neg' : ''}">${fmtPesos(tot)}</div>
        <p class="sub">${fmtH(horas)} pendientes · ya recuperaste ${fmtPesos(cobrado)}</p><button class="btn ancho" style="margin-top:10px" data-nueva>Agregar a mano</button></section>
      <section class="c g8"><div class="tit"><h3>Por período</h3></div>
      ${lista.length ? `<div class="scrollx"><table class="tabla"><thead><tr><th>Período</th><th>Concepto</th><th class="d">Horas</th><th class="d">Monto</th><th>Estado</th><th></th></tr></thead><tbody>
        ${lista.map(x => `<tr><td>${esc(SS.MES_C[Number(x.periodo.slice(5)) - 1])} ${x.periodo.slice(2, 4)}</td><td>${esc(x.concepto)}</td><td class="d">${SS.fmtN(x.horas)}</td><td class="d">${fmtPesos(x.monto)}</td>
          <td><span class="tag ${x.estado === 'pendiente' ? 'r' : x.estado === 'cobrado' ? 'v' : ''}">${x.estado === 'cobrado' && x.cobradoEn ? 'Cobrado en ' + SS.MES_C[Number(x.cobradoEn.slice(5)) - 1].toLowerCase() : x.estado}</span></td>
          <td><button class="btn-ic" data-editar="${x.id}" aria-label="Editar">${SS.ic.lapiz}</button></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="vacio">No hay horas adeudadas. Cuando compares un recibo y falten horas, aparecen acá.</p>'}</section></div>`);
    const editar = x => {
      x = x || { periodo: SS.masMeses(SS.mesISO(), -1), concepto: 'Extras 50%', horas: 0, monto: 0, estado: 'pendiente', cobradoEn: '', nota: '' };
      const { h, cerrar } = SS.hoja(`<h2>${x.id ? 'Editar' : 'Nueva'} deuda</h2>
        <label class="campo"><span>Período (mes trabajado)</span><input class="in" type="month" name="periodo" value="${x.periodo}"></label>
        <label class="campo"><span>Concepto</span><input class="in" name="concepto" maxlength="80" value="${esc(x.concepto)}"></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Horas</span><input class="in" type="number" step="0.25" name="horas" value="${x.horas}"></label><label class="campo" style="flex:1"><span>Monto $</span><input class="in" type="number" step="0.01" name="monto" value="${x.monto}"></label></div>
        <label class="campo"><span>Estado</span><select class="in" name="estado">${['pendiente', 'cobrado', 'perdido'].map(s => `<option ${x.estado === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="campo"><span>Cobrado en (si ya lo cobraste)</span><input class="in" type="month" name="cobradoEn" value="${x.cobradoEn || ''}"></label>
        <div class="acciones">${x.id ? '<button class="btn peligro" data-borrar>Borrar</button>' : '<button class="btn sec" data-cerrar>Cancelar</button>'}<button class="btn" data-ok>Guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
        const q = n => h.querySelector(`[name=${n}]`).value;
        SS.D().deuda = await SS.api('guardarDeuda', { id: x.id, periodo: q('periodo'), concepto: q('concepto'), horas: Number(q('horas')) || 0, monto: Number(q('monto')) || 0, estado: q('estado'), cobradoEn: q('cobradoEn') });
        cerrar(); SS.toast('Guardado'); SS.ir();
      });
      const b = h.querySelector('[data-borrar]'); if (b) b.onclick = e => SS.conBoton(e.currentTarget, async () => { SS.D().deuda = await SS.api('borrarDeuda', x.id); cerrar(); SS.ir(); });
    };
    v.addEventListener('click', e => { if (e.target.closest('[data-nueva]')) editar(); const b = e.target.closest('[data-editar]'); if (b) editar(lista.find(x => String(x.id) === b.dataset.editar)); });
  };
})();
