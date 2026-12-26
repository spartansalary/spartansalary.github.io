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
    { k: 'desarraigo', n: 'Desarraigo', re: /DESARR|\bDFD\b/, cant: true },
    { k: 'presentismo', n: 'Presentismo', re: /PRESENT|ASISTENCIA/ },
    { k: 'pazSocial', n: 'Paz social', re: /PAZ\s*SOCIAL/ },
    { k: 'adicionalCampo', n: 'Adicional torre/campo', re: /ADIC.*(TORRE|CAMPO|YACIM)/ },
    { k: 'antiguedad', n: 'Antigüedad', re: /ANTIG/ },
    { k: 'basico', n: 'Básico', re: /BASICO|SUELDO\s*BAS/ },
    { k: 'v22', n: 'Vianda 22 h', re: /VIANDA.*22|22\s*H.*VIANDA/, cant: true },
    { k: 'v10', n: 'Vianda 10 h', re: /VIANDA.*10|10\s*H.*VIANDA/, cant: true },
    { k: 'v8', n: 'Vianda 8 h', re: /VIANDA.*\b8\s*(H|\b)|\b8\s*H.*VIANDA|^VIANDA$/, cant: true },
    { k: 'desayuno', n: 'Desayuno', re: /DESAYUNO/, cant: true },
    { k: 'merienda', n: 'Merienda', re: /MERIENDA/, cant: true },
    { k: 'bruto', n: 'Total bruto', re: /TOTAL\s*(HABERES|BRUTO|REMUNERACIONES)|^BRUTO/ },
    { k: 'neto', n: 'Neto', re: /NETO/ }
  ];
  // descuentos del recibo: se muestran aparte (en rojo); se buscan antes que los haberes
  const DESCUENTOS = [
    { k: 'd_tot', n: 'Total descuentos', re: /TOTAL\s*(DE\s*)?(DESC|DEDUC|RETEN)/ },
    { k: 'd_dnt', n: 'Días no trabajados', re: /DIAS?\s*NO\s*TRAB|INASIST|AUSENC/ },
    { k: 'd_jub', n: 'Jubilación', re: /JUBIL|\bSIPA\b/ },
    { k: 'd_pami', n: 'Ley 19.032 (PAMI)', re: /19\.?032|INSSJP|\bPAMI\b/ },
    { k: 'd_os', n: 'Obra social', re: /OBRA\s*SOC|\bO\.?\s?S\.?\b.*(APORTE|LEY)|ANSSAL|23\.?660/ },
    { k: 'd_sind', n: 'Cuota sindical', re: /SINDIC|GREMI|CUOTA\s*SIND/ },
    { k: 'd_gan', n: 'Impuesto a las ganancias', re: /GANANCIA|IMP.*4.?\s*CAT/ },
    { k: 'd_ant', n: 'Anticipo', re: /ANTICIPO|ADELANTO/ },
    { k: 'd_seg', n: 'Seguro', re: /SEGURO/ }
  ];
  const norm = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const aNum = s => { const n = SS.numAR(s); return n == null ? NaN : n; };
  const numeros = l => (l.match(/-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{1,2}|-?\d+(?:\.\d+)?/g) || []).map(aNum).filter(n => isFinite(n));

  /** Lo leído del PDF, separado en secciones con títulos de columna. */
  const GRUPOS_LEE = [
    { t: 'Sueldo y adicionales', s: 'Lo fijo del mes', ks: ['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'presentismo'] },
    { t: 'Horas extras', s: 'Cantidad en horas', u: 'h', ks: ['e50', 'e100', 'e50n', 'e100n'] },
    { t: 'Desarraigo', s: 'Cantidad en días', u: 'días', ks: ['desarraigo'] },
    { t: 'Viandas y comidas', s: 'Cantidad en unidades', u: 'u.', ks: ['v8', 'v10', 'v22', 'desayuno', 'merienda'] }
  ];
  function leidoAgrupado(conceptos, malK) {
    const usados = new Set(), filaL = (c, u) => { if (u === 'días' && c.cantidad === 1) u = 'día'; return filaL0(c, u); }, filaL0 = (c, u) => { usados.add(c); return `<div class="pl-f${malK.has(c.k) ? ' mal' : ''}"><span class="pl-cod">${esc(c.cod || '')}</span><span>${esc(c.nombre)}</span><span class="pl-cant">${c.cantidad == null ? '' : SS.fmtN(c.cantidad) + (u ? ' ' + u : '')}</span><span class="pl-imp">${c.monto == null ? '—' : SS.fmtPesos(c.monto)}</span></div>`; };
    const cab = '<div class="pl-cab"><span>Cód.</span><span>Concepto</span><span>Cant.</span><span>Importe</span></div>';
    let html = '';
    const sec = (t, sub, filas, tot) => filas ? `<div class="pl-sec"><div class="pl-tit"><b>${t}</b><small>${sub}</small>${tot != null ? `<span>${SS.fmtPesos(tot)}</span>` : ''}</div>${cab}${filas}</div>` : '';
    for (const g of GRUPOS_LEE) {
      const cs = conceptos.filter(c => g.ks.includes(c.k));
      html += sec(g.t, g.s, cs.map(c => filaL(c, g.u)).join(''), cs.length > 1 ? cs.reduce((a, c) => a + (c.monto || 0), 0) : null);
    }
    const desc = conceptos.filter(c => /^d_/.test(c.k) && c.k !== 'd_tot'), dTot = conceptos.find(c => c.k === 'd_tot');
    desc.forEach(c => usados.add(c)); if (dTot) usados.add(dTot);
    const otros = conceptos.filter(c => !usados.has(c) && c.k !== 'bruto' && c.k !== 'neto');
    html += sec('Otros conceptos', 'Lo que no se reconoció', otros.map(c => filaL(c)).join(''), null);
    if (desc.length || dTot) html += `<div class="pl-sec pl-desc"><div class="pl-tit"><b>Descuentos</b><small>Aportes y retenciones</small><span>− ${SS.fmtPesos(dTot ? dTot.monto : desc.reduce((a, c) => a + (c.monto || 0), 0))}</span></div>${cab}${desc.map(c => `<div class="pl-f"><span class="pl-cod">${esc(c.cod || '')}</span><span>${esc(c.nombre)}</span><span class="pl-cant">${c.cantidad == null ? '' : SS.fmtN(c.cantidad) + (c.cantidad === 1 ? ' día' : ' días')}</span><span class="pl-imp">− ${SS.fmtPesos(c.monto)}</span></div>`).join('')}</div>`;
    const tots = conceptos.filter(c => c.k === 'bruto' || c.k === 'neto');
    if (tots.length) html += `<div class="pl-sec pl-tots">${tots.map(c => `<div class="pl-tot${c.k === 'neto' ? ' neto' : ''}"><span>${c.k === 'neto' ? 'Neto a cobrar' : 'Total bruto'}<small>${c.k === 'neto' ? 'Lo que te depositan' : 'Antes de los descuentos'}</small></span><b>${SS.fmtPesos(c.monto)}</b></div>`).join('')}</div>`;
    return html;
  }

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
      // se agrupan los textos por renglón con tolerancia (antes, si el importe quedaba un poco más arriba o abajo que el concepto, se separaban)
      const its = tc.items.filter(it => String(it.str).trim()).map(it => ({ x: it.transform[4], y: it.transform[5], s: it.str })).sort((a, b) => b.y - a.y);
      const filas = [];
      its.forEach(it => { const f = filas.find(f => Math.abs(f.y - it.y) <= 3.5); if (f) f.it.push(it); else filas.push({ y: it.y, it: [it] }); });
      filas.sort((a, b) => b.y - a.y).forEach(f => out.push(f.it.sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    return out.filter(Boolean);
  }
  /** Interpreta el recibo: conceptos encontrados, horas (cantidad) y montos (último número de la línea). */
  function interpretar(lineas) {
    const r = { conceptos: [], horas: {}, montos: {}, cantidades: {}, periodo: '' };
    const txt = norm(lineas.join('\n'));
    // período: primero "FEBRERO 2026" (la primera vez que aparece es el período del recibo), después "Período 02/2026".
    // Las fechas sueltas (dd/mm/aaaa) se usan solo como último recurso y se descarta la de ingreso: antes un recibo de 2026 se iba a 2022.
    const MESES_N = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    const mm = txt.match(/(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\s*(?:DE\s*|\/\s*)?(20\d{2})/);
    const mp = txt.match(/(?:PERIODO|LIQUIDACION)[^\n]{0,30}?\b(0?[1-9]|1[0-2])\s*[\/-]\s*(20\d{2})\b/);
    if (mm) r.periodo = mm[2] + '-' + String(MESES_N.indexOf(mm[1].replace('SETIEMBRE', 'SEPTIEMBRE')) + 1).padStart(2, '0');
    else if (mp) r.periodo = mp[2] + '-' + String(mp[1]).padStart(2, '0');
    else {
      const fechas = [];
      txt.split('\n').forEach(l => { if (/INGRES|ANTIG|ALTA|NACIM/.test(l)) return; for (const x of l.matchAll(/\b(?:\d{1,2}\s*\/\s*)?(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})\b/g)) fechas.push(x[2] + '-' + String(x[1]).padStart(2, '0')); });
      if (fechas.length) r.periodo = fechas.sort()[0];   // la más vieja que queda es el período (la de pago o depósito es posterior)
    }
    // categoría: "Categoria: IX" o el número romano que sigue al período ("JULIO 2024 IX TS 644…")
    const ROM = '(XII|XI|X|IX|VIII|VII|VI|V|IV)';
    const mc = txt.match(new RegExp('CATEGORIA\\s*:?\\s*' + ROM + '\\b')) || txt.match(new RegExp('(?:ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\\s+20\\d{2}\\s+' + ROM + '\\b'));
    r.categoria = mc ? mc[1] : '';
    const soloNum = l => /^[\s\d.,\-]+$/.test(l || '') && /\d,\d{2}/.test(l || '');
    lineas.forEach((l, li) => {
      // el nombre del concepto: sin el código del principio ni los importes (se dejan los "50%", "8 HS", etc.)
      const nombre = norm(l).replace(/^\s*\d{2,6}\s+/, '').replace(/-?\b\d{1,3}(?:\.\d{3})*,\d{1,2}\b/g, ' ').replace(/\s+/g, ' ').trim();
      const dsc = DESCUENTOS.find(x => x.re.test(nombre));
      if (dsc) {
        r.descuentos = r.descuentos || {};
        if (r.descuentos[dsc.k] != null) return;
        let nd = numeros(l.replace(/^\s*\d{2,6}\s+/, '').replace(/\b\d{1,2}(,\d+)?\s*%/g, ''));
        if (!/\d,\d{2}/.test(l)) { const vec = [lineas[li + 1], lineas[li - 1]].find(soloNum); if (!vec) return; nd = numeros(vec); }
        if (!nd.length) return;
        const m = Math.abs(nd[nd.length - 1]); r.descuentos[dsc.k] = m;
        r.conceptos.push({ k: dsc.k, cod: (l.match(/^\s*(\d{2,6})\s/) || [])[1] || '', nombre: dsc.n, linea: l.slice(0, 120), monto: m, cantidad: dsc.k === 'd_dnt' && nd.length >= 2 && nd[nd.length - 2] > 0 && nd[nd.length - 2] < 32 ? nd[nd.length - 2] : null });
        return;
      }
      const c = CONCEPTOS.find(x => x.re.test(nombre));
      if (!c || r.montos[c.k] != null) return;
      const limpia = x => x.replace(/^\s*\d{2,6}\s+/, '').replace(/\b(50|100)\s*%/g, '').replace(/\b(22|10|8)\s*H(S)?\b/gi, '').replace(/\b\d{1,2}\s*%/g, '');
      let ns = numeros(limpia(l));
      // sin importe con decimales en el renglón: el importe quedó en el renglón de al lado (pasa con algunos PDF)
      if (!/\d,\d{2}/.test(limpia(l))) { const vec = [lineas[li + 1], lineas[li - 1]].find(soloNum); if (vec) ns = ns.concat(numeros(vec)); else if (!ns.length || ns.every(n => Number.isInteger(n) && n < 1000)) return; }
      if (!ns.length) return;
      const monto = ns[ns.length - 1];
      r.montos[c.k] = monto;
      if ((c.horas || c.cant) && ns.length >= 2) { const q = ns[ns.length - 2]; if (q > 0 && q < 500) (c.horas ? r.horas : r.cantidades)[c.k] = q; }
      r.conceptos.push({ k: c.k, cod: (l.match(/^\s*(\d{2,6})\s/) || [])[1] || '', nombre: c.n, linea: l.slice(0, 120), monto, cantidad: (c.horas ? r.horas : r.cantidades)[c.k] || null });
    });
    return r;
  }
  SS.reciboInterpretar = interpretar; // para las pruebas

  /** Si el recibo es de una categoría cuyos valores todavía no ve, el servidor la habilita cuando el básico coincide con la escala. */
  async function habilitarCategoria(r) {
    const vistas = (SS.sesion || {}).categoriasVistas || [];
    if (!r.categoria || vistas.includes(r.categoria) || SS.esAdmin()) return;
    if (!r.periodo || !r.montos.basico) { SS.toast('El recibo es de categoría ' + r.categoria + ', pero no se pudo leer el período o el básico para habilitarla.', true); return; }
    try {
      const x = await SS.api('desbloquearCategoria', r.categoria, r.periodo, r.montos.basico);
      if (x.ok) { await SS.cargarDatos(); SS.toast('Recibo de categoría ' + r.categoria + ': ya ves sus valores'); }
      else SS.toast(x.motivo, true);
    } catch (e) { SS.toast(e.message, true); }
  }
  SS.habilitarCategoria = habilitarCategoria;

  // ================= PANTALLA RECIBO =================
  SS.pantallas.recibo = async (p) => {
    const mes = /^\d{4}-\d{2}$/.test(p.m || '') ? p.m : (SS.estado.mesRecibo || SS.masMeses(SS.mesISO(), -SS.desfasePago()));
    SS.estado.mesRecibo = mes;
    // mes = mes trabajado. A mes vencido el recibo del mes siguiente trae estas horas; si cobra en el mismo mes, es el recibo de ese mes.
    const mesRec = SS.masMeses(mes, SS.desfasePago());
    const v = SS.pintar('recibo', 'Control del recibo', 'Recibo de ' + nombreMes(mesRec).toLowerCase() + ' · horas ' + (SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase()), '<div id="rc"><div class="esqueleto" style="height:260px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mesRecibo, m => { location.hash = 'recibo?m=' + m; });
    let guardado = null;
    try { await SS.diasDeMeses([mes, SS.masMeses(mes, -1)]); const r = await SS.api('recibos', mes); guardado = r[0] || null; } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('rc'); if (!cont) return;
    const calc = SS.calcularMes(mes);
    let datos = guardado ? guardado.datos : null;
    const pintar = () => {
      const D = SS.D(), pend = (D.deuda || []).filter(x => x.estado === 'pendiente');
      const deudaTot = pend.reduce((s, x) => s + x.monto, 0), deudaPer = new Set(pend.map(x => x.periodo)).size;
      const L = calc.liquidacion, H = L.horas;
      const filas = filasComparacion(datos, calc);
      const malos = filas.filter(f => f.ok === false);
      const nConc = datos && datos.conceptos ? datos.conceptos.length : 0;
      const chip = datos ? (datos.archivo ? esc(datos.archivo) + ' · ' : '') + (nConc ? nConc + ' conceptos leídos' : 'cargado a mano') : 'Todavía no cargaste el recibo';
      const faltan = diferencias(datos || { horas: {} }, calc).difs.filter(x => x.horas > 0);
      let kpis;
      if (datos) {
        const dB = (datos.bruto || 0) - L.bruto, menos = dB < -1;
        const nocR = ['e50n', 'e100n'].reduce((s, k) => s + (datos.horas[k] || 0), 0), nocA = H.e50n + H.e100n;
        kpis = kpi('Total haberes', (dB > 0 ? '+ ' : dB < 0 ? '− ' : '') + fmtPesos(Math.abs(dB)), menos ? 'Te pagaron de menos' : Math.abs(dB) <= 1 ? 'Coincide con la app' : 'Te pagaron de más', menos ? 'mal' : 'bien')
          + kpi('Neto del recibo', datos.neto ? fmtPesos(datos.neto) : '—', 'La app estimó ' + fmtPesos(L.neto) + ' (sin ganancias)')
          + (datos.horas.e50n == null && datos.horas.e100n == null
            ? kpi('Horas nocturnas leídas', '—', 'El recibo no las trae · la app tiene ' + fmtH(nocA), 'noc')
            : kpi('Horas nocturnas leídas', fmtH(nocR), fmtH(datos.horas.e50n || 0) + ' al 50% · ' + fmtH(datos.horas.e100n || 0) + ' al 100% · ' + (Math.abs(nocR - nocA) < 0.25 ? 'coinciden' : 'la app tiene ' + fmtH(nocA)), 'noc'))
          + kpi('Deuda acumulada', fmtPesos(deudaTot), deudaPer ? deudaPer + (deudaPer === 1 ? ' mes pendiente' : ' meses pendientes') + ' · <a href="#deuda">ver</a>' : 'Nada pendiente · <a href="#deuda">ver</a>', deudaTot > 0 ? 'deuda' : '');
      } else {
        kpis = kpi('Bruto estimado', fmtPesos(L.bruto), 'Lo que la app calcula para estas horas')
          + kpi('Neto estimado', fmtPesos(L.neto), 'Sin impuesto a las ganancias')
          + kpi('Horas nocturnas', fmtH(H.e50n + H.e100n), fmtH(H.e50n) + ' al 50% · ' + fmtH(H.e100n) + ' al 100%', 'noc')
          + kpi('Deuda acumulada', fmtPesos(deudaTot), deudaPer ? deudaPer + (deudaPer === 1 ? ' mes pendiente' : ' meses pendientes') + ' · <a href="#deuda">ver</a>' : 'Nada pendiente · <a href="#deuda">ver</a>', deudaTot > 0 ? 'deuda' : '');
      }
      const malK = new Set(malos.flatMap(f => f.keys || []));
      const leido = datos && nConc
        ? `<div class="pdf-lee pl2">${leidoAgrupado(datos.conceptos, malK)}</div>
          <p class="sub" style="margin:10px 0 0">Las líneas en naranja son las que no coinciden con tus días cargados.</p>`
        : datos ? `<div class="pdf-lee pl2">${leidoAgrupado(CONCEPTOS.filter(c => datos.montos[c.k] != null || datos.horas[c.k] != null || (datos.cantidades || {})[c.k] != null).map(c => ({ k: c.k, nombre: c.n, cantidad: datos.horas[c.k] != null ? datos.horas[c.k] : (datos.cantidades || {})[c.k], monto: datos.montos[c.k] != null ? datos.montos[c.k] : null })), malK)}</div>
          <p class="sub" style="margin:10px 0 0">Estos números los cargaste a mano. Las líneas en naranja no coinciden con tus días.</p>`
        : `<div class="rc-vacio">${SS.ic.subir}<b>Subí el PDF del recibo de ${esc(nombreMes(mesRec).toLowerCase())}</b>
            <p class="sub">Se lee en tu dispositivo y <b>no se sube a ningún lado</b>: solo se guardan los números para comparar con las horas de ${esc(nombreMes(mes).toLowerCase())}.</p>
            <label class="btn" style="cursor:pointer">${SS.ic.subir}<span>Elegir PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
            <button class="btn sec" data-manual>Cargar los números a mano</button></div>`;
      cont.innerHTML = `<div class="grilla">
        <div class="g12 rc-barra">${SS.mesbarHTML(mes)}<span class="chip">${chip}</span><span class="esp"></span>
          ${datos ? `<button class="btn sec chico" data-manual>Editar<span class="solo-web"> números</span></button><label class="btn sec chico" style="cursor:pointer"><span><span class="solo-web">Subir otro PDF</span><span class="solo-cel">Otro PDF</span></span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
            <button class="btn-ic" data-borrar aria-label="Borrar recibo" title="Borrar recibo">${SS.ic.basura}</button>
            ${faltan.length ? `<button class="btn chico" data-adeudar='${esc(JSON.stringify(faltan))}'>Armar reclamo</button>` : ''}`
          : `<button class="btn sec chico" data-manual>Cargar a mano</button><label class="btn chico" style="cursor:pointer"><span>Subir PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>`}</div>
        ${datos ? '' : `<div class="g12 rc-guia">${SS.ic.recibo || ''}<p>Estos montos se calcularon con las horas <b>${esc(SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase())}</b>. Para que coincida, subí el recibo de <b>${esc(nombreMes(mesRec).toLowerCase())}</b>. <a href="#perfil">¿Te pagan distinto?</a></p></div>`}
        <div class="rc-kpis">${kpis}</div>
        <section class="c g7 col"><div class="cmp-t cmp-cab"><span>Concepto</span><span>La app calculó</span><span>El recibo dice</span><span></span></div>
          ${filas.map(f => `<div class="cmp-t${f.total ? ' tot' : ''}"><span>${esc(f.n)}${f.nota ? `<small class="${f.ok === false ? 'mal' : ''}">${esc(f.nota)}</small>` : ''}</span><span>${f.app}</span><span class="${f.ok === false ? 'mal' : ''}">${f.rec}</span><span class="${f.ok === false ? 'x' : f.ok ? 'ok' : ''}">${f.ok === false ? '✕' : f.ok ? '✓' : '·'}</span></div>`).join('')}
          ${datos && datos.neto ? `<div class="cmp-t neto"><span>Neto<small>La diferencia incluye ganancias</small></span><span>${fmtPesos(L.neto)}</span><span>${fmtPesos(datos.neto)}</span><span></span></div>` : ''}</section>
        <section class="c g5 col"><div class="tit"><span class="k">${datos ? 'Lo que leyó del recibo' : 'Recibo de ' + esc(nombreMes(mesRec).toLowerCase())}</span><span class="sub">${datos ? 'Recibo de ' + esc(nombreMes(mesRec).toLowerCase()) : 'Horas de ' + esc(nombreMes(mes).toLowerCase())}</span></div>${leido}
          <p class="sub" style="margin:12px 0 0">El recibo de <b>${esc(nombreMes(mesRec).toLowerCase())}</b> trae las horas de <b>${esc(nombreMes(mes).toLowerCase())}</b> (${SS.desfasePago() ? 'se cobra a mes vencido' : 'se cobra en el mismo mes'}).</p></section></div>`;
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
        const r = interpretar(lineas); r.archivo = f.name.slice(0, 60);
        await habilitarCategoria(r);
        if (r.periodo && r.periodo !== mesRec) {
          const mt = SS.masMeses(r.periodo, -SS.desfasePago());
          if (await SS.confirmar('Otro período', 'El PDF dice ' + nombreMes(r.periodo) + '. Con tu configuración (' + (SS.desfasePago() ? 'te pagan a mes vencido' : 'te pagan el mismo mes') + '), ese recibo trae las horas ' + (SS.rangoTxt(mt) || 'de ' + nombreMes(mt).toLowerCase()) + '. ¿Lo cargo ahí? Si no es así, cambiá en Mi perfil con qué horas te pagan.', 'Sí, cambiar')) { SS.estado.reciboPendiente = r; location.hash = 'recibo?m=' + mt; return; }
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
      const campo = (k, n, valor, tipo) => `<label class="campo" style="margin-bottom:8px"><span>${esc(n)}</span><input class="in num${tipo === 'm' ? ' monto' : ''}" inputmode="decimal" data-${tipo}="${k}" value="${valor == null ? '' : tipo === 'm' ? SS.fmtMonto(valor) : String(valor).replace('.', ',')}"></label>`;
      const { h, cerrar } = SS.hoja(`<h2>Revisá el recibo de ${esc(nombreMes(mesRec))}</h2><p class="sub" style="margin-top:-6px">Se compara con las horas ${esc(SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase())}.</p>
        <p class="sub" style="margin-top:-6px">${r.conceptos ? 'Esto es lo que se leyó del PDF. Corregí lo que haga falta.' : 'Escribí lo que dice tu recibo.'}</p>
        <p class="k" style="margin:12px 0 8px">Horas</p><div class="segs" style="flex-wrap:wrap">${['e50', 'e50n', 'e100', 'e100n'].map(k => `<div style="flex:1 1 45%">${campo(k, { e50: 'Extras 50%', e50n: '50% nocturnas', e100: 'Extras 100%', e100n: '100% nocturnas' }[k], r.horas[k], 'h')}</div>`).join('')}</div>
        <p class="k" style="margin:12px 0 8px">Montos ($)</p>
        ${['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'e50', 'e50n', 'e100', 'e100n', 'desarraigo', 'presentismo', 'bruto', 'neto'].map(k => campo(k, (CONCEPTOS.find(c => c.k === k) || { n: k }).n, r.montos[k], 'm')).join('')}
        <p class="k" style="margin:12px 0 8px">Días y viandas (cantidad)</p><div class="segs" style="flex-wrap:wrap">${['desarraigo', 'v8', 'v10', 'v22', 'desayuno', 'merienda'].map(k => `<div style="flex:1 1 30%">${campo(k, (k === 'desarraigo' ? 'Días de desarraigo' : CONCEPTOS.find(c => c.k === k).n), r.cantidades[k], 'q')}</div>`).join('')}</div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Comparar y guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const lee = a => { const o = {}; h.querySelectorAll(`[data-${a}]`).forEach(i => { const t = i.value.trim(); if (t !== '') { const n = aNum(t); if (isFinite(n)) o[i.dataset[a]] = n; } }); return o; };
        const d = { periodo: mes, horas: lee('h'), montos: lee('m'), cantidades: lee('q'), conceptos: (r.conceptos || []).map(c => ({ k: c.k, cod: c.cod || '', nombre: c.nombre, monto: c.monto, cantidad: c.cantidad })) };
        if (r.archivo) d.archivo = r.archivo;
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

  const kpi = (k, val, sub, tono) => `<section class="c g3 kpi${tono ? ' ' + tono : ''}"><span class="k">${k}</span><div class="kv num">${val}</div><div class="ks">${sub}</div></section>`;
  const r0 = n => Math.round(n * 100) / 100;
  /** Filas de la tabla "la app calculó / el recibo dice". ok: true coincide, false no coincide, null sin dato del recibo. */
  function filasComparacion(d, calc) {
    const L = calc.liquidacion, H = L.horas, vh = L.valorHora, C = SSMotor.COEF, V = (calc.sueldo && calc.sueldo.viandas) || {};
    const rh = (d && d.horas) || {}, rm = (d && d.montos) || {}, rq = (d && d.cantidades) || {};
    const filas = [];
    // valor hora del recibo: monto / (horas × coeficiente) del primer concepto de extras que tenga los dos
    let vhR = null;
    for (const k of ['e50', 'e100', 'e50n', 'e100n']) if (rh[k] > 0 && rm[k] > 0) { vhR = rm[k] / (rh[k] * C[k]); break; }
    filas.push({ n: 'Valor hora', app: fmtPesos(vh), rec: vhR == null ? '—' : fmtPesos(vhR), ok: vhR == null ? null : Math.abs(vhR - vh) <= Math.max(5, vh * 0.002), keys: [] });
    [['e50', 'Horas al 50%'], ['e100', 'Horas al 100%'], ['e50n', 'Horas 50% nocturnas'], ['e100n', 'Horas 100% nocturnas']].forEach(([k, n]) => {
      const a = H[k], r = rh[k];
      if (r == null) return filas.push({ n, app: fmtH(a), rec: '—', ok: null, keys: [k] });
      const dif = r0(a - r), ok = Math.abs(dif) < 0.25;
      filas.push({ n, app: fmtH(a), rec: fmtH(r), ok, keys: [k], nota: ok ? '' : dif > 0 ? 'Faltan ' + fmtH(dif) + ' · ' + fmtPesos(dif * vh * C[k]) : 'Te pagaron ' + fmtH(-dif) + ' de más' });
    });
    const dA = L.desarraigo.dias10 + L.desarraigo.dias20, dR = rq.desarraigo;
    filas.push({ n: 'Desarraigo (días)', app: String(dA), rec: dR == null ? '—' : SS.fmtN(dR), ok: dR == null ? null : dR === dA, keys: ['desarraigo'], nota: dR != null && dR < dA ? 'Faltan ' + (dA - dR) + (dA - dR === 1 ? ' día' : ' días') : '' });
    filas.push(fMonto('Desarraigo ($)', L.montos.desarraigo || 0, rm.desarraigo, 'desarraigo'));
    if (L.licencia) filas.push({ n: 'Licencia (' + L.licencia.dias + ' días)', app: fmtPesos(L.licencia.pago + L.licencia.descuento), rec: '—', nota: fmtPesos(L.licencia.valorDia) + ' por día menos ' + fmtPesos(L.licencia.fijoDia) + ' de día no trabajado', ok: null, keys: [] });
    [['v8', 'Vianda 8 h'], ['v10', 'Vianda 10 h'], ['v22', 'Vianda 22 h'], ['desayuno', 'Desayuno'], ['merienda', 'Merienda']].forEach(([k, n]) => {
      const a = L.viandas[k] || 0, r = rq[k];
      if (!a && r == null) return;
      const ok = r == null ? null : r === a;
      filas.push({ n, app: String(a), rec: r == null ? '—' : SS.fmtN(r), ok, keys: [k], nota: r != null && r < a ? 'Faltan ' + (a - r) + ' · ' + fmtPesos((a - r) * (V[k] || 0)) : '' });
    });
    filas.push(fMonto('Presentismo', L.montos.presentismo || 0, rm.presentismo, 'presentismo'));
    const fb = fMonto('Total haberes', L.bruto, d ? d.bruto : null, 'bruto'); fb.total = true;
    if (fb.ok === false) fb.nota = 'Diferencia ' + fmtPesos(Math.abs((d.bruto || 0) - L.bruto));
    filas.push(fb);
    return filas;
  }
  function fMonto(n, a, r, k) {
    const ok = r == null ? null : Math.abs(r - a) <= Math.max(2, Math.abs(a) * 0.001);
    return { n, app: fmtPesos(a), rec: r == null ? '—' : fmtPesos(r), ok, keys: [k], nota: ok === false ? (r < a ? 'Faltan ' : 'De más ') + fmtPesos(Math.abs(a - r)) : '' };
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
  // ================= HORAS ADEUDADAS =================
  SS.pantallas.deuda = () => {
    const D = SS.D(), lista = (D.deuda || []).slice().sort((a, b) => b.periodo.localeCompare(a.periodo));
    const pend = lista.filter(x => x.estado === 'pendiente');
    const tot = pend.reduce((s, x) => s + x.monto, 0), horas = pend.reduce((s, x) => s + x.horas, 0);
    const cobrado = lista.filter(x => x.estado === 'cobrado').reduce((s, x) => s + x.monto, 0);
    const meses = new Set(pend.map(x => x.periodo)).size;
    const filtro = SS.estado.filtroDeuda || 'todos';
    const vis = lista.filter(x => filtro === 'todos' || x.estado === filtro);
    const mesC = per => SS.MES_C[Number(per.slice(5)) - 1] + ' ' + per.slice(0, 4);
    // horas sin cobrar agrupadas por concepto
    const porC = {}; pend.forEach(x => { porC[x.concepto] = (porC[x.concepto] || 0) + x.horas; });
    const maxC = Math.max(1, ...Object.values(porC));
    const COL = ['var(--ok)', '#B9C7FF', 'var(--c100)', 'var(--franco)', 'var(--vac)'];
    const estadoTag = x => x.estado === 'pendiente' ? '<span class="pill p-pend">Pendiente</span>'
      : x.estado === 'cobrado' ? `<span class="pill p-cob">${x.cobradoEn ? 'Cobrado en ' + esc(SS.MES_C[Number(x.cobradoEn.slice(5)) - 1].toLowerCase()) : 'Cobrado'}</span>` : '<span class="pill p-per">Perdido</span>';
    const v = SS.pintar('deuda', 'Horas faltantes y deuda', 'Lo que el recibo no te pagó', `<div class="grilla">
      <div class="g12 rc-barra"><div class="segs filtro-d" role="tablist">${[['todos', 'Todos'], ['pendiente', 'Pendientes'], ['cobrado', 'Cobrados'], ['perdido', 'Perdidos']].map(([k, n]) => `<button class="seg${filtro === k ? ' on' : ''}" data-filtro="${k}" role="tab" aria-selected="${filtro === k}">${n}</button>`).join('')}</div>
        <span class="esp"></span><button class="btn sec chico" data-nueva>Agregar a mano</button>${pend.length ? '<button class="btn chico" data-reclamo>Copiar reclamo</button>' : ''}</div>
      <div class="g6 pila"><section class="c col kpi deuda-hero"><span class="k">Te deben en total</span><div class="kv num">${fmtPesos(tot)}</div>
        <div class="ks">${fmtH(horas)} sin cobrar${meses ? ' · ' + meses + (meses === 1 ? ' mes pendiente' : ' meses pendientes') : ''} · <span style="white-space:nowrap">ya recuperaste ${fmtPesos(cobrado)}</span></div></section>
      <section class="c col hsc"><div class="tit"><span class="k">Horas sin cobrar</span><span class="sub">Por concepto</span></div>
        ${Object.keys(porC).length ? `<div class="hc-lista">${Object.keys(porC).map((c, i) => `<div class="hc"><span>${esc(c)}</span><span class="barra-h"><i style="width:${Math.round(porC[c] / maxC * 100)}%;background:${COL[i % COL.length]}"></i></span><b class="num">${fmtH(porC[c])}</b></div>`).join('')}</div>` : '<p class="vacio">No tenés horas pendientes de cobro.</p>'}
        <p class="sub al-pie" style="margin:10px 0 0">Sale de comparar tus días cargados con cada recibo, incluidas las horas nocturnas que figuran en él.</p></section>
      </div>
      <section class="c g6"><div class="tit"><span class="k">Por recibo</span><span class="sub">${vis.length} ${vis.length === 1 ? 'registro' : 'registros'}</span></div>
      ${vis.length ? `<div class="deu-lista">${vis.map(x => `<div class="deu-f"><div><b>${esc(mesC(x.periodo))}</b><small>${esc(x.concepto)} · ${SS.fmtN(x.horas)} h${x.nota ? ' · ' + esc(x.nota) : ''}</small></div>
          <div class="d"><b class="h num">${fmtPesos(x.monto)}</b>${estadoTag(x)}</div>
          <button class="btn-ic" data-editar="${x.id}" aria-label="Editar">${SS.ic.lapiz}</button></div>`).join('')}</div>`
        : '<p class="vacio">No hay registros. Cuando compares un recibo y falten horas, aparecen acá.</p>'}</section></div>`);
    const editar = x => {
      x = x || { periodo: SS.masMeses(SS.mesISO(), -1), concepto: 'Extras 50%', horas: 0, monto: 0, estado: 'pendiente', cobradoEn: '', nota: '' };
      const { h, cerrar } = SS.hoja(`<h2>${x.id ? 'Editar' : 'Nueva'} deuda</h2>
        <label class="campo"><span>Período (mes trabajado)</span><input class="in" type="month" name="periodo" value="${x.periodo}"></label>
        <label class="campo"><span>Concepto</span><input class="in" name="concepto" maxlength="80" value="${esc(x.concepto)}"></label>
        <div class="segs"><label class="campo" style="flex:1"><span>Horas</span><input class="in" type="number" step="0.25" name="horas" value="${x.horas}"></label><label class="campo" style="flex:1"><span>Monto</span><input class="in monto" inputmode="decimal" name="monto" value="${x.monto ? SS.fmtMonto(x.monto) : ''}"></label></div>
        <label class="campo"><span>Estado</span><select class="in" name="estado">${['pendiente', 'cobrado', 'perdido'].map(s => `<option ${x.estado === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="campo"><span>Cobrado en (si ya lo cobraste)</span><input class="in" type="month" name="cobradoEn" value="${x.cobradoEn || ''}"></label>
        <div class="acciones">${x.id ? '<button class="btn peligro" data-borrar>Borrar</button>' : '<button class="btn sec" data-cerrar>Cancelar</button>'}<button class="btn" data-ok>Guardar</button></div>`);
      h.querySelector('[data-ok]').onclick = e => SS.conBoton(e.currentTarget, async () => {
        const q = n => h.querySelector(`[name=${n}]`).value;
        SS.D().deuda = await SS.api('guardarDeuda', { id: x.id, periodo: q('periodo'), concepto: q('concepto'), horas: Number(q('horas')) || 0, monto: SS.numAR(q('monto')) || 0, estado: q('estado'), cobradoEn: q('cobradoEn') });
        cerrar(); SS.toast('Guardado'); SS.ir();
      });
      const b = h.querySelector('[data-borrar]'); if (b) b.onclick = e => SS.conBoton(e.currentTarget, async () => { SS.D().deuda = await SS.api('borrarDeuda', x.id); cerrar(); SS.ir(); });
    };
    v.addEventListener('click', e => {
      const fb = e.target.closest('[data-filtro]'); if (fb) { SS.estado.filtroDeuda = fb.dataset.filtro; SS.ir(); return; }
      if (e.target.closest('[data-reclamo]')) {
        const txt = 'Reclamo de horas y conceptos no liquidados\n\n' + pend.map(x => `- ${mesC(x.periodo)} (horas trabajadas): ${x.concepto}, ${SS.fmtN(x.horas)} h, ${fmtPesos(x.monto)}`).join('\n') + `\n\nTotal: ${fmtPesos(tot)}`;
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => SS.toast('Reclamo copiado. Pegalo en un mail o mensaje.'), () => SS.toast('No se pudo copiar', true));
        return;
      }
      if (e.target.closest('[data-nueva]')) editar(); const b = e.target.closest('[data-editar]'); if (b) editar(lista.find(x => String(x.id) === b.dataset.editar)); });
  };
})();
