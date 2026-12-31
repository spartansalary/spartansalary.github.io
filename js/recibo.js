/* Spartan Salary · recibo: lectura del PDF en el celular (no se sube), comparación con lo calculado y libro de horas adeudadas. */
(function () {
  'use strict';
  /** Cartel de arriba del recibo: verde si ya está cargado, rojo si falta. */
  const estadoCarga = (datos, falta) => { const n = datos && (datos.conceptos || []).length; return `<span class="chip rc-est ${datos ? 'si' : 'no'}"${datos && datos.archivo ? ` title="${SS.esc(datos.archivo)}"` : ''}>${datos ? n ? `Recibo cargado: se ${n === 1 ? 'leyó 1 concepto' : `leyeron ${n} conceptos`}` : 'Recibo cargado a mano' : falta}</span>`; };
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
    { k: 'sac', n: 'Aguinaldo (SAC)', re: /AGUINALDO|\bS\.?\s?A\.?\s?C\b|SUELDO\s*ANUAL/ },
    { k: 'basico', n: 'Básico', re: /BASICO|SUELDO\s*BAS/ },
    { k: 'desayuno', n: 'Desayuno', re: /DESAYUNO/, cant: true },
    { k: 'merienda', n: 'Merienda', re: /MERIENDA/, cant: true },
    // la hora va pegada a la H ("8HS", "22 HS"): así la cantidad (10, 22) no se confunde con el tipo de vianda
    { k: 'v22', n: 'Vianda 22 h', re: /VIANDA.*\b22\s*H|\b22\s*H.*VIANDA/, cant: true },
    { k: 'v10', n: 'Vianda 10 h', re: /VIANDA.*\b10\s*H|\b10\s*H.*VIANDA/, cant: true },
    { k: 'v8', n: 'Vianda 8 h', re: /VIANDA.*\b8\s*H|\b8\s*H.*VIANDA|^VIANDA$/, cant: true },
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
    { k: 'd_sind', n: 'Cuota sindical', re: /CUOTA\s*SIND|GREMI|MUTUAL|SOLIDARIO/ },
    { k: 'd_gan', n: 'Impuesto a las ganancias', re: /GANANCIA|IMP.*4.?\s*CAT|INGRESO\s*PERSONAL|27\.?743/ },
    { k: 'd_ant', n: 'Anticipo', re: /ANTICIPO|ADELANTO/ },
    { k: 'd_seg', n: 'Seguro', re: /SEGURO/ }
  ];
  const norm = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const aNum = s => { const n = SS.numAR(s); return n == null ? NaN : n; };
  const numeros = l => (l.match(/-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{1,2}|-?\d+(?:\.\d+)?/g) || []).map(aNum).filter(n => isFinite(n));

  /** Lo leído del PDF, separado en secciones con títulos de columna. */
  // no remunerativos que la app también calcula (en este orden: el primero que coincide)
  const NO_REM = [
    { k: 'nrAsigVda', n: 'Asig. vianda comp. fija', re: /ASIG.*(VDA|VIANDA).*COMP|COMP\.?\s*FIJA/ },
    { k: 'nrVacaMuerta', n: 'Asignación Vaca Muerta', re: /VACA\s*MUERTA/ },
    { k: 'nrSnrVianda', n: 'SNR del acta sobre viandas', re: /(\bSNR\b|ACTA).*VIANDA/ },
    { k: 'nrSnr', n: 'SNR del acta', re: /\bSNR\b|ACTA\s*MTE|SUMA\s*NO\s*REM/ },
    { k: 'nrAsigVianda', n: 'Asignación vianda', re: /ASIG(NACION)?\.?\s*(DE\s*)?VIANDA/ }
  ];
  const K_EXT = ['e50', 'e100', 'e50n', 'e100n'], K_VIA = ['v8', 'v10', 'v22', 'desayuno', 'merienda', 'vcomp'];
  // todo lo de desarraigo va junto (los días y las horas extras de desarraigo, "HE 50% DESARR/DFD 10%")
  const esDesarr = c => c.k === 'desarraigo' || /desarr/i.test(c.nombre || '');
  const GRUPOS_LEE = [
    { t: 'Sueldo y adicionales', s: 'Remunerativo', es: c => (c.g === 'rem' && !K_EXT.includes(c.k) && !K_VIA.includes(c.k) && !esDesarr(c)) || (!c.g && ['sac', 'basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'presentismo'].includes(c.k)) },
    { t: 'Licencias', s: 'Días pagados y descontados', u: 'días', es: c => c.g === 'lic' },
    { t: 'Horas extras', s: 'Cantidad en horas', u: 'h', es: c => K_EXT.includes(c.k) },
    { t: 'Desarraigo', s: 'Días y horas extras', u: c => /^\s*he\b|hora/i.test(c.nombre || '') ? 'h' : 'días', es: esDesarr },
    { t: 'Viandas y comidas', s: 'Cantidad en unidades', u: 'u.', es: c => K_VIA.includes(c.k) },
    { t: 'No remunerativos', s: 'Sumas exentas', es: c => c.g === 'nr' && !esDesarr(c) },
    { t: 'Otros conceptos', s: 'Lo que no se pudo ubicar', es: c => c.g === 'otro' || (!c.g && c.k === 'x') }
  ];
  function leidoAgrupado(conceptos, malK, totales, netoApp, descApp, solo) {
    const usados = new Set(), sg = v => (v < 0 ? '− ' : '') + SS.fmtPesos(Math.abs(v));
    const filaL = (c, u, desc) => {
      usados.add(c);
      if (u === 'días' && c.cantidad === 1) u = 'día';
      const neg = desc ? c.monto > 0 : c.monto < 0, imp = c.monto == null ? '—' : desc ? (c.monto < 0 ? '+ ' : '− ') + SS.fmtPesos(Math.abs(c.monto)) : sg(c.monto);
      return `<div class="pl-f${malK.has(c.k) || (c.k === 'bonos' && malK.has(/MONTAJE/.test(norm(c.nombre)) ? 'bonoMont' : 'bonoProd')) ? ' mal' : ''}"><span class="pl-cod">${esc(c.cod || '')}</span><span>${esc(c.nombre)}${desc && c.monto < 0 ? '<small>Devolución</small>' : ''}</span><span class="pl-cant">${c.cantidad == null ? '' : SS.fmtN(c.cantidad) + (u ? ' ' + u : '')}</span><span class="pl-imp${neg ? ' neg' : desc ? ' pos' : ''}">${imp}</span></div>`;
    };
    const cab = '<div class="pl-cab"><span>Cód.</span><span>Concepto</span><span>Cant.</span><span>Importe</span></div>';
    const suma = cs => cs.reduce((a, c) => a + (c.monto || 0), 0);
    const sec = (t, sub, filas, tot, cls) => filas ? `<div class="pl-sec${cls ? ' ' + cls : ''}"><div class="pl-tit"><b>${t}</b><small>${sub}</small>${tot != null ? `<span><em>Total</em> ${tot}</span>` : ''}</div>${cab}${filas}</div>` : '';
    const esDesc = c => c.g === 'desc' || (!c.g && /^d_/.test(c.k));
    const G = {};
    for (const g of GRUPOS_LEE) {
      const cs = conceptos.filter(c => !usados.has(c) && !esDesc(c) && c.k !== 'bruto' && c.k !== 'neto' && g.es(c));
      cs.forEach(c => usados.add(c));
      G[g.t] = sec(g.t, g.s, cs.map(c => filaL(c, typeof g.u === 'function' ? g.u(c) : g.u)).join(''), cs.length ? sg(suma(cs)) : null);
    }
    const desc = conceptos.filter(c => esDesc(c) && c.k !== 'd_tot'), dTot = conceptos.find(c => c.k === 'd_tot');
    const totDesc = dTot ? dTot.monto : totales && totales.desc != null ? totales.desc : suma(desc);
    G.Descuentos = desc.length || dTot ? sec('Descuentos', 'Aportes y retenciones', desc.map(c => filaL(c, null, true)).join(''), '− ' + SS.fmtPesos(totDesc), 'pl-desc') : '';
    // de a dos por renglón, en este orden: sueldo · licencias · extras · viandas · no remunerativos · descuentos
    // si una sección no tiene datos, la siguiente ocupa su lugar (el hueco, si queda, va al final)
    const bloques = [G['Sueldo y adicionales'], G.Licencias, G['Horas extras'] + G.Desarraigo, G['Viandas y comidas'], G['No remunerativos'] + G['Otros conceptos'], G.Descuentos].filter(Boolean);
    let html = '';
    for (let i = 0; i < bloques.length; i += 2) html += `<div class="pl-par"><div>${bloques[i]}</div><div>${bloques[i + 1] || ''}</div></div>`;
    const tB = conceptos.find(c => c.k === 'bruto'), tN = conceptos.find(c => c.k === 'neto');
    // totales del recibo, en renglones debajo del detalle
    const fr = (n, sub, v, cls) => `<div class="pl-f pl-tf${cls ? ' ' + cls : ''}"><span></span><span>${n}<small class="sub">${sub}</small></span><span></span><span class="pl-imp${cls === 'desc' ? ' neg' : ''}">${v}</span></div>`;
    let tr = '';
    if (totales) tr += fr('Total remunerativo', 'Sujeto a aportes', SS.fmtPesos(totales.rem)) + fr('Total no remunerativo', 'Exento', SS.fmtPesos(totales.nr));
    if (tB) tr += fr('Total bruto', 'Antes de los descuentos', SS.fmtPesos(tB.monto));
    if (desc.length || dTot) tr += fr('Total descuentos', 'Aportes y retenciones', '− ' + SS.fmtPesos(totDesc), 'desc');
    // neto: según la app, el que cobraste y la diferencia
    if (tN) {
      const dif = netoApp != null ? Math.round((tN.monto - netoApp) * 100) / 100 : null, fav = dif != null && dif >= 0, igual = dif != null && Math.abs(dif) < TOL;
      html += `<div class="pl-netos">
        <div class="pl-n"><span>Neto según la app</span><b>${netoApp != null ? SS.fmtPesos(netoApp) : '—'}</b><small>${solo && solo.total ? 'Con las ganancias' + (solo.otros ? ' y otros descuentos' : '') + ' del recibo' : 'Sin impuesto a las ganancias'}</small></div>
        <div class="pl-n cob"><span>Neto que cobraste</span><b>${SS.fmtPesos(tN.monto)}</b><small>Lo que dice el recibo</small></div>
        ${dif != null ? `<div class="pl-n ${igual ? '' : fav ? 'fav' : 'con'}"><span>Diferencia en el neto</span><b>${igual ? '' : fav ? '+ ' : '− '}${igual ? '$ 0' : SS.fmtPesos(Math.abs(dif))}</b><small>${Math.abs(dif) <= 1 ? 'Coincide con la app' : igual ? 'Coincide, con ' + SS.fmtPesos(Math.abs(dif)) + ' de redondeos' : fav ? 'A favor tuyo: cobraste más de lo calculado' : 'En contra tuyo: cobraste menos de lo calculado'}</small>${descApp != null && !igual && Math.abs(descApp - totDesc) >= 1 ? `<small class="pl-n-x">Es distinta a la de haberes porque el recibo descontó ${SS.fmtPesos(Math.abs(descApp - totDesc))} ${descApp > totDesc ? 'menos' : 'más'} que la app${conceptos.some(c => c.k === 'd_gan' && c.monto < 0) ? ' (incluye la devolución de ganancias)' : ''}.</small>` : ''}</div>` : ''}
      </div>`;
    }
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
      const its = tc.items.filter(it => String(it.str).trim()).map(it => ({ x: it.transform[4], y: it.transform[5], w: it.width || 0, s: it.str })).sort((a, b) => b.y - a.y);
      const filas = [];
      its.forEach(it => { const f = filas.find(f => Math.abs(f.y - it.y) <= 3.5); if (f) f.it.push(it); else filas.push({ y: it.y, it: [it] }); });
      // columnas del recibo (remunerativo / exento / descuentos): se ubican por los títulos y cada importe va a la columna donde termina
      const hx = re => { const h = its.find(it => it.s.length < 30 && re.test(norm(it.s))); return h ? h.x : null; };
      const xNR = hx(/EXENTO|NO\s*REMUN/), xDesc = hx(/^DESCUENTOS?\b|DEDUCCION|RETENCIONES/);
      filas.sort((a, b) => b.y - a.y).forEach(f => {
        f.it.sort((a, b) => a.x - b.x);
        const nums = f.it.filter(i => /-?\d,\d{2}\s*$/.test(i.s.trim())), u = nums[nums.length - 1];
        let col = null;
        if (u && xNR != null && xDesc != null && xNR < xDesc) { const der = u.x + (u.w || 0); col = der < xNR ? 'rem' : der < xDesc ? 'nr' : 'desc'; }
        out.push({ t: f.it.map(i => i.s).join(' ').replace(/\s+/g, ' ').trim(), col });
      });
    }
    const ok = out.filter(o => o.t), lineas = ok.map(o => o.t);
    lineas.cols = ok.map(o => o.col);
    return lineas;
  }
  // ----- otro formato de recibo: "5000 - Concepto  unidad  base  monto", con títulos Remunerativo / No Remunerativo / Descuentos -----
  const TABLA = /^\s*(\/?[0-9A-Z]{3,4})\s*-\s*(?=\S)/;
  const TAB_K = [   // en orden: gana el primero que coincide
    ['e100n', /EXTRA.*100.*NOC/], ['e50n', /EXTRA.*50.*NOC/], ['e100', /EXTRA.*100/], ['e50', /EXTRA.*50/], ['sac', /\bS\.?A\.?C\b|AGUINALDO/],
    // en este formato el básico viene partido: básico + adicional por turno + zona desfavorable = el básico de la escala
    ['basico', /S(UEL)?DO\.?\s*BASICO|ADIC.*POR\s*TURNO|ZONA\s*DESFAV/], ['antiguedad', /ANTIG/], ['pazSocial', /PAZ\s*SOCIAL/], ['presentismo', /PRESENTISMO/], ['adicionalCampo', /ADIC.*(TORRE|CAMPO|YACIM)/],
    ['nrAsigVda', /VIANDA.*FIJA/], ['nrVacaMuerta', /VACA\s*MUERTA/], ['nrSnr', /\bSNR\b|SUMA\s*NO\s*REM/], ['vcomp', /VIANDA\s*COMPL/], ['v8', /^VIANDA\b/], ['desarraigo', /DESARR/], ['bonos', /\bBONO\b/]
  ];
  const TAB_D = [['d_jub', 'Jubilación', /SIJP|SIPA|JUBIL/], ['d_pami', 'Ley 19.032 (PAMI)', /INSSJP|19\.?032/], ['d_os', 'Obra social', /O\.?\s?SOC|OBRA\s*SOC/], ['d_sind', 'Cuota sindical', /SINDICAL/], ['d_sind', 'Cuota mutual', /MUTUAL/], ['d_sind', 'Aporte solidario', /SOLIDARIO/], ['d_gan', 'Impuesto a las ganancias', /GANANCIA|INGRESO\s*PERSONAL|27\.?743/]];
  function interpretarTabla(lineas, r) {
    const dos = n => Math.round(n * 100) / 100, plata = t => (String(t).match(/-?\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g) || []).map(aNum);
    if (!r.empresa) { const i = lineas.findIndex(l => /C\.?U\.?I\.?T/i.test(l)); r.empresa = (lineas.slice(0, i < 0 ? 4 : i).map(l => (l.trim().match(/^(.{2,}?\s(?:S\.? ?A\.?(?:[SU]\.?)?|S\.? ?R\.? ?L\.?))(?=\s|$)/i) || [])[1]).find(Boolean) || '').slice(0, 60); }
    if (!r.ingreso) { const i = lineas.findIndex(l => /FECHA\s*(DE\s*)?INGRESO/.test(norm(l))), m = i >= 0 && (lineas[i + 1] || '').match(/\b(\d{2})\/(\d{2})\/((?:19|20)\d{2})\b/); if (m) r.ingreso = m[3] + '-' + m[2] + '-' + m[1]; }
    let g = null, fin = false; r.totales = { rem: 0, nr: 0, desc: 0 };
    lineas.forEach(l => {
      if (fin) return; const n = norm(l).trim();
      if (/^REMUNERATIVO$/.test(n)) { g = 'rem'; return; } if (/^NO\s+REMUNERATIVO$/.test(n)) { g = 'nr'; return; } if (/^DESCUENTOS$/.test(n)) { g = 'desc'; return; }
      if (/^SUELDO\s+NETO/.test(n)) { const v = plata(l); if (g && v.length) { r.montos.neto = v[v.length - 1]; fin = true; } return; }
      const c = g && l.match(TABLA); if (!c) return;   // antes del primer título está lo que paga la empresa: no es del trabajador
      const resto = l.slice(c[0].length), ns = plata(resto); if (!ns.length) return;
      const monto = ns[ns.length - 1], nombre = resto.replace(/\s+-?\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g, '').replace(/\s+/g, ' ').trim(), nn = norm(nombre), cant = ns.length > 1 && ns[0] > 0 && ns[0] < 500 ? ns[0] : null;
      r.totales[g] = dos(r.totales[g] + monto);
      if (g === 'desc') {
        const d = TAB_D.find(x => x[2].test(nn)), k = d ? d[0] : 'd_otro'; r.descuentos[k] = dos((r.descuentos[k] || 0) + monto);
        return r.conceptos.push({ k, g, cod: c[1], nombre: d ? d[1] + (/ASIG/.test(nn) ? ' (Vaca Muerta)' : /SAC/.test(nn) ? ' (aguinaldo)' : '') : nombre, linea: l.slice(0, 120), monto, cantidad: null });
      }
      const x = TAB_K.find(y => y[1].test(nn)), k = x ? x[0] : 'x';
      if (x) {
        r.montos[k] = dos((r.montos[k] || 0) + monto);
        if (cant && /^e(50|100)n?$/.test(k)) r.horas[k] = dos((r.horas[k] || 0) + cant);
        if (cant && /^(v8|vcomp|desarraigo)$/.test(k)) r.cantidades[k] = dos((r.cantidades[k] || 0) + cant);
      }
      // "Traslado 20,00" son unidades; en turno, zona y presentismo el número es el porcentaje
      r.conceptos.push({ k: k === 'vcomp' ? 'vcomp' : k, g, cod: c[1], nombre, linea: l.slice(0, 120), monto, cantidad: /^(x|v8|vcomp|desarraigo|bonos|e50n?|e100n?)$/.test(k) ? cant : null });
    });
    r.montos.bruto = dos(r.totales.rem + r.totales.nr); r.descuentos.d_tot = r.totales.desc;
    r.conceptos.push({ k: 'bruto', g: 'tot', cod: '', nombre: 'Total bruto', monto: r.montos.bruto });
    if (r.montos.neto != null) r.conceptos.push({ k: 'neto', g: 'tot', cod: '', nombre: 'Neto', monto: r.montos.neto });
    return r;
  }
  /** Interpreta el recibo: conceptos encontrados, horas (cantidad) y montos (último número de la línea). */
  function interpretar(lineas) {
    const r = { conceptos: [], horas: {}, montos: {}, cantidades: {}, periodo: '' };
    const txt = norm(lineas.join('\n'));
    const tab = lineas.filter(l => TABLA.test(l)).length >= 2 && lineas.findIndex(l => /^\s*COD\s*\/\s*CONCEPTO/i.test(l)) >= 0;   // recibos con "5000 - Concepto  unidad  base  monto"
    // empresa y fecha de ingreso: para la cuenta y para pedir la categoría (están en el encabezado, en el renglón de abajo del título)
    const bajo = re => { const i = lineas.findIndex(l => re.test(norm(l))); return i < 0 ? [] : [lineas[i].replace(/^.*?:/, ''), lineas[i + 1] || '']; };
    r.empresa = bajo(/RAZON SOCIAL/).map(l => (l.trim().match(/^(.{2,}?\s(?:S\.? ?A\.?(?:[SU]\.?)?|S\.? ?R\.? ?L\.?))(?=\s|$)/i) || [])[1] || '').filter(Boolean).join('').slice(0, 60);
    const ing = bajo(/FECHA DE INGRESO/).map(l => l.match(/\b(\d{2})\/(\d{2})\/((?:19|20)\d{2})\b/)).find(Boolean);
    r.ingreso = ing ? ing[3] + '-' + ing[2] + '-' + ing[1] : '';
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
    const cols = Array.isArray(lineas.cols) && lineas.cols.some(Boolean) ? lineas.cols : null;
    const LIC = /\bLIC\b|LICENC|ENFERM|ACCIDENT|NO\s*TRAB/;
    const bonito = t => { const x = t.toLowerCase().replace(/\s+/g, ' ').trim(); return x.charAt(0).toUpperCase() + x.slice(1); };
    const limpia = x => x.replace(/^\s*\d{2,6}\s+/, '').replace(/\b(50|100)\s*%/g, '').replace(/\b(22|10|8)\s*H(S)?\b/gi, '').replace(/\b\d{1,2}\s*%/g, '');
    r.descuentos = {};
    if (tab) return interpretarTabla(lineas, r);
    // lo que paga el empleador (contribuciones "050", costo total empleador, ART, seguridad social) no es tuyo: se ignora.
    // Si el recibo tiene un apartado "Costo total empleador", todo lo que sigue se ignora.
    const EMPL = /CONTRIBUC|\bCONTRIB\b|EMPLEADOR|PATRONAL|COSTO\s*(TOTAL|ART|LABORAL)|TOTAL\s*SEG\.?\s*SOCIAL|SEGURIDAD\s*SOCIAL\s*EMPL/;
    let enEmpleador = false;
    lineas.forEach((l, li) => {
      const ln = norm(l);
      if (/COSTO\s*TOTAL\s*(DEL\s*)?EMPLEADOR|CONTRIBUCIONES\s*(PATRONALES|DEL\s*EMPLEADOR)|APORTES\s*PATRONALES/.test(ln)) enEmpleador = true;
      if (enEmpleador || EMPL.test(ln)) return;
      // el nombre del concepto: sin el código del principio ni los importes (se dejan los "50%", "8 HS", etc.)
      const nombre = norm(l).replace(/^\s*\d{2,6}\s+/, '').replace(/-?\b\d{1,3}(?:\.\d{3})*,\d{1,2}\b/g, ' ').replace(/\s+/g, ' ').trim();
      const nomPDF = String(l).replace(/^\s*\d{2,6}\s+/, '').replace(/-?\b\d{1,3}(?:\.\d{3})*,\d{1,2}\b/g, ' ').replace(/\s+\d{1,3}\s*$/, '').replace(/\s+/g, ' ').trim();
      const cod = (l.match(/^\s*(\d{3,6})\s/) || [])[1] || '';
      let ns = numeros(limpia(l));
      // sin importe con decimales en el renglón: el importe quedó en el renglón de al lado (pasa con algunos PDF)
      const sinImp = !/\d,\d{2}/.test(limpia(l));
      if (sinImp) { const vec = [lineas[li + 1], lineas[li - 1]].find(soloNum); if (vec) ns = ns.concat(numeros(vec)); }
      const dsc = DESCUENTOS.find(x => x.re.test(nombre));
      const col = cols ? cols[li] : dsc && dsc.k !== 'd_tot' && !LIC.test(nombre) ? 'desc' : null;
      const cantDe = () => ns.length >= 2 && ns[ns.length - 2] > 0 && ns[ns.length - 2] < 500 && Number.isInteger(ns[ns.length - 2]) ? ns[ns.length - 2] : null;
      if (dsc && dsc.k === 'd_tot') {
        if (!ns.length || r.descuentos.d_tot != null) return;
        r.descuentos.d_tot = Math.abs(ns[ns.length - 1]); r.conceptos.push({ k: 'd_tot', g: 'desc', cod, nombre: dsc.n, monto: r.descuentos.d_tot }); return;
      }
      if (col === 'desc' && (cod || !cols)) {
        if (!ns.length || (cols && !cod) || (sinImp && !cod)) return;
        const m = ns[ns.length - 1], k = dsc ? dsc.k : 'd_otro';
        r.descuentos[k] = Math.round(((r.descuentos[k] || 0) + m) * 100) / 100;
        r.conceptos.push({ k, g: 'desc', cod, nombre: cols ? bonito(nomPDF) : dsc ? dsc.n : bonito(nomPDF), linea: l.slice(0, 120), monto: m, cantidad: null });
        return;
      }
      // conceptos que se suman aunque haya varios renglones: desarraigo (días y horas extras de desarraigo),
      // bonos y los no remunerativos (asig. vianda comp. fija, vaca muerta, SNR del acta, asignación vianda)
      const sumK = /DESARR|\bDFD\b/.test(nombre) ? 'desarraigo' : (/\bBONO\b/.test(nombre) && !/PAZ\s*SOCIAL/.test(nombre)) ? 'bonos' : (NO_REM.find(x => x.re.test(nombre)) || {}).k;
      if (sumK && ns.length && !(sinImp && ns.every(n => Number.isInteger(n) && n < 1000)) && !(LIC.test(nombre) && cod)) {
        // las horas de un bono pueden traer decimales (149,2)
        const monto = ns[ns.length - 1], q = sumK === 'bonos' && ns.length >= 2 && ns[ns.length - 2] > 0 && ns[ns.length - 2] < 1000 ? ns[ns.length - 2] : cantDe();
        r.montos[sumK] = Math.round(((r.montos[sumK] || 0) + monto) * 100) / 100;
        if (sumK === 'desarraigo' && /\bDIAS?\b/.test(nombre) && q) r.cantidades.desarraigo = (r.cantidades.desarraigo || 0) + q;
        const nc = NO_REM.find(x => x.k === sumK);
        r.conceptos.push({ k: sumK, g: nc ? 'nr' : col === 'nr' ? 'nr' : 'rem', cod, nombre: bonito(nomPDF), linea: l.slice(0, 120), monto, cantidad: q });
        return;
      }
      const c = CONCEPTOS.find(x => x.re.test(nombre));
      if (c && r.montos[c.k] == null && !(LIC.test(nombre) && cod)) {
        if (sinImp && (!ns.length || ns.every(n => Number.isInteger(n) && n < 1000))) return;
        if (!ns.length) return;
        const monto = ns[ns.length - 1];
        r.montos[c.k] = monto;
        if ((c.horas || c.cant) && ns.length >= 2) { const q = ns[ns.length - 2]; if (q > 0 && q < 500) (c.horas ? r.horas : r.cantidades)[c.k] = q; }
        r.conceptos.push({ k: c.k, g: c.k === 'bruto' || c.k === 'neto' ? 'tot' : col === 'nr' ? 'nr' : 'rem', cod, nombre: c.n, linea: l.slice(0, 120), monto, cantidad: (c.horas ? r.horas : r.cantidades)[c.k] || null });
        return;
      }
      // cualquier otro renglón con código: se muestra igual, con el nombre del recibo
      if (!cod || !ns.length || (sinImp && ns.every(n => Number.isInteger(n) && n < 1000))) return;
      r.conceptos.push({ k: 'x', g: LIC.test(nombre) ? 'lic' : col === 'nr' ? 'nr' : col === 'rem' ? 'rem' : 'otro', cod, nombre: bonito(nomPDF), linea: l.slice(0, 120), monto: ns[ns.length - 1], cantidad: cantDe() });
    });
    // totales por columna: si el recibo no trae "total haberes", el bruto es remunerativo + no remunerativo
    if (cols) {
      const suma = g => Math.round(r.conceptos.filter(c => g.includes(c.g)).reduce((a, c) => a + (c.monto || 0), 0) * 100) / 100;
      r.totales = { rem: suma(['rem', 'lic']), nr: suma(['nr']), desc: suma(['desc']) };
      if (r.montos.bruto == null) { r.montos.bruto = Math.round((r.totales.rem + r.totales.nr) * 100) / 100; r.conceptos.push({ k: 'bruto', g: 'tot', cod: '', nombre: 'Total bruto', monto: r.montos.bruto }); }
      if (r.descuentos.d_tot == null && r.totales.desc) r.descuentos.d_tot = r.totales.desc;
    }
    return r;
  }
  SS.reciboInterpretar = interpretar; SS.reciboLineas = lineasPDF; SS.reciboCompletar = d => completarLectura(d); SS.reciboEstimarNR = (c, a) => estimarNoRem(c, a); SS.reciboCalcular = (m, d, a) => calcularConRecibo(m, d, a); SS.reciboAsigVianda = (c, d) => tomarAsigVianda(c, d); SS.reciboFilas = (d, c) => filasComparacion(d, c); // para las pruebas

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
    const mes = /^\d{4}-\d{2}S?$/.test(p.m || '') && (!/S$/.test(p.m) || SS.esSAC(p.m)) ? p.m : (SS.estado.mesRecibo || SS.masMeses(SS.mesISO(), -SS.desfasePago()));
    SS.estado.mesRecibo = mes;
    if (SS.esSAC(mes)) return aguinaldo(mes);
    // mes = mes trabajado. A mes vencido el recibo del mes siguiente trae estas horas; si cobra en el mismo mes, es el recibo de ese mes.
    const mesRec = SS.masMeses(mes, SS.desfasePago());
    const v = SS.pintar('recibo', 'Control del recibo', 'Recibo de ' + nombreMes(mesRec).toLowerCase() + ' · horas ' + (SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase()), '<div id="rc"><div class="esqueleto" style="height:260px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mesRecibo, m => { location.hash = 'recibo?m=' + m; }, false, true);
    let guardado = null;
    let previo = null;
    try { await SS.diasDeMeses(mesesDeCalculo(mes)); [guardado, previo] = await Promise.all([SS.reciboDe(mes), SS.reciboDe(SS.masMeses(mes, -1)).catch(() => null)]); } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('rc'); if (!cont) return;
    let datos = guardado ? guardado.datos : null;
    let calc = calcularConRecibo(mes, datos, previo && previo.datos);
    cont.addEventListener('click', e => { if (e.target.closest('[data-ver-av]')) verAsigVianda(); });
    const pintar = () => {
      calc = calcularConRecibo(mes, datos, previo && previo.datos);
      const L = calc.liquidacion, H = L.horas;
      const filas = filasComparacion(datos, calc);
      const malos = filas.filter(f => f.ok === false);
      const nConc = datos && datos.conceptos ? datos.conceptos.length : 0;
      const chip = estadoCarga(datos, 'Todavía no cargaste el recibo');
      const faltan = diferencias(datos || { horas: {} }, calc).difs.filter(x => x.horas > 0);
      let kpis;
      if (datos) {
        // diferencia en el neto (lo que cobraste − lo que calculó la app), igual que abajo en "Diferencia en el neto"
        const dB = datos.neto ? datos.neto - L.neto : (datos.bruto || 0) - L.bruto, menos = dB <= -TOL;
        const nocR = ['e50n', 'e100n'].reduce((s, k) => s + (datos.horas[k] || 0), 0), nocA = H.e50n + H.e100n;
        kpis = kpi(menos ? 'Te faltan en este recibo' : dB >= TOL ? 'Te pagaron de más' : 'En este recibo no te falta nada', Math.abs(dB) < TOL ? '$ 0' : fmtPesos(Math.abs(dB)), (menos ? 'Cobraste de menos' : Math.abs(dB) < TOL ? (Math.abs(dB) <= 1 ? 'Coincide con la app' : 'Coincide con la app, con ' + fmtPesos(Math.abs(dB)) + ' de redondeos') : 'Cobraste de más') + (datos.neto ? ' · en mano, después de los descuentos' : ' · bruto (el recibo no trae el neto)'), menos ? 'mal' : Math.abs(dB) < TOL ? '' : 'fav')
          + kpi('Neto del recibo', datos.neto ? fmtPesos(datos.neto) : '—', 'La app estimó ' + fmtPesos(L.neto) + (L.soloRecibo.total ? ', con las ganancias del recibo' : ' (sin ganancias)'))
          + kpi('Saldo a favor acumulado', '<span data-favacu>Calculando…</span>', '<span data-favacu-s>Sumando todos tus recibos</span>', 'fav')
          + kpiDeuda();
      } else {
        kpis = kpi('Bruto estimado', fmtPesos(L.bruto), 'Lo que la app calcula para estas horas')
          + kpi('Neto estimado', fmtPesos(L.neto), 'Sin impuesto a las ganancias')
          + kpi('Saldo a favor acumulado', '<span data-favacu>Calculando…</span>', '<span data-favacu-s>Sumando todos tus recibos</span>', 'fav')
          + kpiDeuda();
      }
      const malK = new Set(malos.flatMap(f => f.keys || []));
      const leido = datos && nConc
        ? `<div class="pdf-lee pl2">${leidoAgrupado(datos.conceptos, malK, datos.totales, L.neto, L.descuentos ? r0(L.descuentos.total + L.soloRecibo.total) : null, L.soloRecibo)}</div>
          <p class="sub" style="margin:10px 0 0">Las líneas en naranja son las que no coinciden con tus días cargados.</p>`
        : datos ? `<div class="pdf-lee pl2">${leidoAgrupado(CONCEPTOS.filter(c => datos.montos[c.k] != null || datos.horas[c.k] != null || (datos.cantidades || {})[c.k] != null).map(c => ({ k: c.k, nombre: c.n, cantidad: datos.horas[c.k] != null ? datos.horas[c.k] : (datos.cantidades || {})[c.k], monto: datos.montos[c.k] != null ? datos.montos[c.k] : null })), malK)}</div>
          <p class="sub" style="margin:10px 0 0">Estos números los cargaste a mano. Las líneas en naranja no coinciden con tus días.</p>`
        : `<div class="rc-vacio">${SS.ic.subir}<b>Subí el PDF del recibo de ${esc(nombreMes(mesRec).toLowerCase())}</b>
            <p class="sub">Se lee en tu dispositivo y <b>no se sube a ningún lado</b>: solo se guardan los números para comparar con las horas de ${esc(nombreMes(mes).toLowerCase())}.</p>
            <label class="btn" style="cursor:pointer">${SS.ic.subir}<span>Elegir PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
            <button class="btn sec" data-manual>Cargar los números a mano</button></div>`;
      cont.innerHTML = `<div class="grilla">
        <div class="g12 rc-barra">${SS.mesbarHTML(mes)}${chip}<div class="rc-bot">
          ${datos ? `<button class="btn sec chico" data-manual><span>Editar<span class="solo-web"> números</span></span></button><label class="btn sec chico" style="cursor:pointer"><span><span class="solo-web">Subir otro PDF</span><span class="solo-cel">Otro PDF</span></span><input type="file" accept="application/pdf" class="sr" data-pdf></label>
            <button class="btn-ic" data-borrar aria-label="Borrar recibo" title="Borrar recibo">${SS.ic.basura}</button>
            ${faltan.length ? `<button class="btn chico" data-adeudar='${esc(JSON.stringify(faltan))}'>Armar reclamo</button>` : ''}`
          : `<button class="btn sec chico" data-manual>Cargar a mano</button><label class="btn chico" style="cursor:pointer"><span>Subir PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>`}</div></div>
        ${datos ? '' : `<div class="g12 rc-guia">${SS.ic.recibo || ''}<p>Estos montos se calcularon con las horas <b>${esc(SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase())}</b>. Para que coincida, subí el recibo de <b>${esc(nombreMes(mesRec).toLowerCase())}</b>. <a href="#perfil">¿Te pagan distinto?</a></p></div>`}
        <div class="rc-kpis">${kpis}</div>
        ${datos ? (() => {
          // a favor y en contra, en plata: la suma de los dos da la diferencia en haberes de arriba
          const conPlata = filas.filter(f => !f.total && f.dif != null && Math.abs(f.dif) >= TOL_FILA);
          const sinPlata = filas.filter(f => !f.total && f.ok === false && (f.dif == null) && !f.info);
          const fv = conPlata.filter(f => f.dif > 0).concat(sinPlata.filter(f => f.favor > 0)), cn = conPlata.filter(f => f.dif < 0).concat(sinPlata.filter(f => f.favor < 0));
          const tF = r0(conPlata.filter(f => f.dif > 0).reduce((t, f) => t + f.dif, 0)), tC = r0(conPlata.filter(f => f.dif < 0).reduce((t, f) => t - f.dif, 0));
          const it = f => `<li><b>${esc(f.n)}</b>${f.dif != null && Math.abs(f.dif) >= 1 ? (f.notaH ? ' · ' + esc(f.notaH) : '') + ' · ' + fmtPesos(Math.abs(f.dif)) : f.nota ? ' · ' + esc(f.nota) : ': el recibo dice ' + f.rec + ' y la app ' + f.app}</li>`;
          // presentismo, desarraigo y SNR cambian solos cuando faltan (o sobran) horas o viandas: van juntos en un renglón
          const lista = fs => {
            const der = fs.filter(esArrastre), cau = fs.filter(f => !esArrastre(f));
            if (!cau.length || !der.length) return fs.map(it).join('');
            const ns = der.map(f => f.keys[0] === 'desarraigo' ? 'desarraigo' : f.keys[0] === 'presentismo' ? 'presentismo' : 'SNR').filter((x, i, a) => a.indexOf(x) === i);
            return cau.map(it).join('') + `<li><b>Lo que eso cambia en ${ns.length > 1 ? ns.slice(0, -1).join(', ') + ' y ' + ns[ns.length - 1] : ns[0]}</b> · ${fmtPesos(Math.abs(der.reduce((t, f) => t + f.dif, 0)))}</li>`;
          };
          const dcL = calc.liquidacion.descansoCorto || { total: 0 }, sdL = calc.liquidacion.sinDescanso || { total: 0, lista: [] }, inf = dcL.total + sdL.total > 0 ? [{ n: 'Descansos de 7 h o menos', dc: dcL, coincide: true }] : [];
          const cajaInf = inf.map(f => {
            // un chip por día (si hay dos descansos el mismo día se suman), el total y si coincide con el recibo
            const porDia = {}; (f.dc.lista || []).forEach(x => porDia[x.fecha] = (porDia[x.fecha] || 0) + x.horas);
            const dias = Object.keys(porDia).sort();
            return `<div class="inf dc-box"><div class="dc-cab"><b>${esc(f.n)}</b><span class="dc-tot">Total <b>${fmtH(f.dc.total)}</b></span></div>
              <div class="dc-sub">${dias.length} ${dias.length === 1 ? 'día' : 'días'}</div>
              <div class="dc-chips">${dias.map(d => `<span class="dc-chip">Día ${Number(d.slice(8))} <b>( ${fmtH(porDia[d])} )</b></span>`).join('')}</div>
              ${f.dc.total ? `<div class="dc-est si">✓ La app te suma estas horas al 50%${f.dc.e100 + f.dc.e100n > 0 ? ', y al 100% las que caen en feriado' : ''} (nocturnas si caen de 21 a 6)</div>` : ''}
              ${sdL.total ? `<div class="dc-sub" style="margin-top:8px"><b>Días sin descanso suficiente:</b> las horas normales también van al 50%</div><div class="dc-chips">${sdL.lista.map(x => `<span class="dc-chip">Día ${Number(x.fecha.slice(8))} <b>( ${fmtH(x.horas)} )</b></span>`).join('')}</div>` : ''}${f.dc.total && sdL.total ? `<div class="dc-pie"><span class="dc-tot">Total general <b>${fmtH(f.dc.total + sdL.total)}</b></span></div>` : ''}</div>`;
          }).join('');
          // siempre los tres carteles; si alguno no tiene nada, lo dice
          const cab = (t, tot) => `<div class="fv-cab"><b>${t}</b>${tot ? `<span>Total <b>${fmtPesos(tot)}</b></span>` : ''}</div>`;
          const cajaDc = cajaInf || `<div class="inf dc-box"><div class="dc-cab"><b>Descansos de 7 h o menos</b><span class="dc-tot">Total <b>0 h</b></span></div><div class="dc-sub">Este mes no tuviste descansos de 7 h o menos.</div></div>`;
          // la cuenta de abajo cierra con los dos carteles; lo que falta para la diferencia real son redondeos de centavos y pocos pesos
          const dB = datos.bruto != null ? r0(tF - tC) : null, red = datos.bruto != null ? r0(datos.bruto - L.bruto - dB) : 0, dN = datos.neto ? r0(datos.neto - L.neto) : null;
          const conSigno = x => (x < 0 ? '− ' : '+ ') + fmtPesos(Math.abs(x));
          return `<div class="g12 rc-fav"><div class="fav">${cab('A favor tuyo', tF)}${fv.length ? `<ul>${lista(fv)}</ul>` : '<p class="fv-nada">No hay conceptos a favor tuyo este mes.</p>'}</div>
            <div class="con">${cab('En contra tuyo', tC)}${cn.length ? `<ul>${lista(cn)}</ul>` : '<p class="fv-nada">No hay conceptos en contra tuyo este mes.</p>'}</div>${cajaDc}
            ${dB != null ? `<p class="fv-suma sub">${dB ? `A favor ${fmtPesos(tF)} − en contra ${fmtPesos(tC)} = <b class="${dB < 0 ? 'neg' : 'pos'}">${conSigno(dB)}</b> en el bruto.${dN != null ? ` Después de los descuentos son <b class="${dN < 0 ? 'neg' : 'pos'}">${conSigno(dN)}</b> en el neto.` : ''}` : 'Este recibo coincide con la app.'}${Math.abs(red) >= 1 ? ` Redondeos: ${fmtPesos(Math.abs(red))}.` : ''}</p>` : ''}</div>`; })() : ''}
        <section class="c ${datos ? 'g12 rc-app' : 'g7 col'}">${datos ? `<div class="tit"><span class="k">Según la app</span><span class="sub">Lo que calculó con tus días cargados</span></div>` : ''}<div class="rc-app-in"><div class="cmp-t cmp-cab"><span>Concepto</span><span>La app calculó</span><span>El recibo dice</span><span></span></div>
          ${filas.map(f => `<div class="cmp-t${f.total ? ' tot' : ''}${f.ok === false ? ' no' : ''}"><span>${f.ok == null ? '<i class="pt"></i>' : `<i class="pt ${f.ok || f.favor > 0 ? 'v' : 'r'}"></i>`}<span class="cmp-n">${esc(f.n)}${(f.det || []).map(x => `<small>${esc(x)}</small>`).join('')}${f.link ? '<small><a href="#bonos?m=${mes}">Ver de qué sale cada bono</a></small>' : ''}${f.verAV ? '<small><button type="button" class="lk" data-ver-av>Ver mes por mes</button></small>' : ''}</span></span><span>${f.app}</span><span class="${f.ok === false ? (f.favor > 0 ? 'fav' : 'con') : ''}">${f.rec}</span><span class="${f.ok === false ? 'x' : f.ok ? 'ok' : ''}">${f.ok === false ? '✕' : f.ok ? '✓' : '·'}</span></div>`).join('')}
          ${datos && datos.neto ? `<div class="cmp-t neto"><span>Neto<small>${L.soloRecibo.total ? 'El de la app ya lleva lo que el recibo ' + (L.soloRecibo.gan < 0 ? 'te devolvió' : 'te descontó') + ' de ganancias (' + fmtPesos(Math.abs(L.soloRecibo.gan)) + ')' + (L.soloRecibo.otros ? ' y otros descuentos (' + fmtPesos(L.soloRecibo.otros) + ')' : '') : 'Sin ganancias'}</small></span><span>${fmtPesos(L.neto)}</span><span>${fmtPesos(datos.neto)}</span><span></span></div>` : ''}</div></section>
        <section class="c ${datos ? 'g12 rc-leido' : 'g5 col rc-sube'}"><div class="tit"><span class="k">${datos ? 'Lo que leyó del recibo' : 'Recibo de ' + esc(nombreMes(mesRec).toLowerCase())}</span><span class="sub">${datos ? 'Recibo de ' + esc(nombreMes(mesRec).toLowerCase()) : 'Horas de ' + esc(nombreMes(mes).toLowerCase())}</span></div>${leido}
          <p class="sub rc-trae">El recibo de <b>${esc(nombreMes(mesRec).toLowerCase())}</b> trae las horas de <b>${esc(nombreMes(mes).toLowerCase())}</b> (${SS.desfasePago() ? 'se cobra a mes vencido' : 'se cobra en el mismo mes'}).</p></section></div>`;
    };
    pintar();
    pintarAcumulado(cont);
    cont.addEventListener('change', async e => {
      const inp = e.target.closest('[data-pdf]'); if (!inp || !inp.files[0]) return;
      const f = inp.files[0]; inp.value = '';
      if (f.size > 8e6) return SS.toast('El PDF es muy grande (máximo 8 MB)', true);
      SS.toast('Leyendo el recibo…');
      try {
        const lineas = await lineasPDF(f);
        if (!lineas.length) throw new Error('El PDF no tiene texto (puede ser una foto escaneada). Cargá los números a mano.');
        const r = interpretar(lineas); r.archivo = f.name.slice(0, 60);
        // subieron el del aguinaldo acá: se abre y se guarda donde corresponde
        if (r.montos.sac && !r.montos.basico && r.periodo) { const ms = r.periodo.slice(0, 5) + (Number(r.periodo.slice(5)) <= 7 ? '06S' : '12S'); SS.completarEmpresa(r); SS.estado.sacPendiente = { mes: ms, r }; SS.toast('Es el recibo del aguinaldo: lo abro ahí'); location.hash = 'recibo?m=' + ms; return; }
        if (!(r.conceptos || []).some(c => c.monto) && !Object.keys(r.montos).length) throw new Error('No pude leer los importes de este PDF: es un formato que la app todavía no conoce. Cargalo a mano o mandáselo al administrador.');
        SS.completarEmpresa(r); await habilitarCategoria(r);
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
        await SS.conBoton(bd, async () => { SS.olvidarRecibo(mes); SS.D().recibos = await SS.api('borrarRecibo', mes); await SS.leerLicencias().catch(() => { }); datos = null; pintar(); SS.toast('Recibo borrado'); });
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
      const { h, cerrar } = SS.hoja(`<div class="hp-cab"><button type="button" class="btn-ic" data-cerrar aria-label="Volver">${SS.ic.izq}</button><h2>Revisá el recibo de ${esc(nombreMes(mesRec))}</h2></div><p class="sub" style="margin-top:-6px">Se compara con las horas ${esc(SS.rangoTxt(mes) || 'de ' + nombreMes(mes).toLowerCase())}.</p>
        <p class="sub" style="margin-top:-6px">${r.conceptos ? 'Esto es lo que se leyó del PDF. Corregí lo que haga falta.' : 'Escribí lo que dice tu recibo.'}</p>
        <p class="k" style="margin:12px 0 8px">Horas</p><div class="segs" style="flex-wrap:wrap">${['e50', 'e50n', 'e100', 'e100n'].map(k => `<div style="flex:1 1 45%">${campo(k, { e50: 'Extras 50%', e50n: '50% nocturnas', e100: 'Extras 100%', e100n: '100% nocturnas' }[k], r.horas[k], 'h')}</div>`).join('')}</div>
        <p class="k" style="margin:12px 0 8px">Montos ($)</p>
        ${['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'e50', 'e50n', 'e100', 'e100n', 'desarraigo', 'presentismo', 'bruto', 'neto'].map(k => campo(k, (CONCEPTOS.find(c => c.k === k) || { n: k }).n, r.montos[k], 'm')).join('')}
        <p class="k" style="margin:12px 0 8px">Días y viandas (cantidad)</p><div class="segs" style="flex-wrap:wrap">${['desarraigo', 'v8', 'v10', 'v22', 'desayuno', 'merienda'].map(k => `<div style="flex:1 1 30%">${campo(k, (k === 'desarraigo' ? 'Días de desarraigo' : CONCEPTOS.find(c => c.k === k).n), r.cantidades[k], 'q')}</div>`).join('')}</div>
        <div class="acciones"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" data-ok>Comparar y guardar</button></div>`, null, true);
      h.querySelector('[data-ok]').onclick = ev => SS.conBoton(ev.currentTarget, async () => {
        const lee = a => { const o = {}; h.querySelectorAll(`[data-${a}]`).forEach(i => { const t = i.value.trim(); if (t !== '') { const n = aNum(t); if (isFinite(n)) o[i.dataset[a]] = n; } }); return o; };
        const d = { periodo: mes, horas: lee('h'), montos: lee('m'), cantidades: lee('q'), conceptos: (r.conceptos || []).map(c => ({ k: c.k, g: c.g || '', cod: c.cod || '', nombre: c.nombre, monto: c.monto, cantidad: c.cantidad })) };
        if (r.totales) d.totales = r.totales;
        if (r.archivo) d.archivo = r.archivo;
        if (d.montos.bruto == null) d.montos.bruto = ['basico', 'antiguedad', 'pazSocial', 'adicionalCampo', 'e50', 'e50n', 'e100', 'e100n', 'desarraigo', 'presentismo'].reduce((s, k) => s + (d.montos[k] || 0), 0);
        d.bruto = d.montos.bruto || 0; d.neto = d.montos.neto || 0; d.brutoApp = calc.liquidacion.bruto;
        const cmp = diferencias(d, calc);
        SS.olvidarRecibo(mes); SS.D().recibos = await SS.api('guardarRecibo', d, { difs: cmp.difs, brutoApp: calc.liquidacion.bruto });
        const H = calc.liquidacion.horas;
        SS.api('guardarResumen', { periodo: mes, horas: Object.values(H).reduce((a, b) => a + b, 0) - H.viaje, e50: H.e50 + H.e50n, e100: H.e100 + H.e100n, nocturnas: calc.liquidacion.nocturnas, brutoApp: calc.liquidacion.bruto, brutoRecibo: d.bruto, netoRecibo: d.neto, diferencia: d.bruto - calc.liquidacion.bruto }).catch(() => { });
        // el valor del día de licencia sale de los recibos: la app lo toma sola para los próximos cálculos
        const lic = licenciaDelRecibo(d); await SS.leerLicencias(true).catch(() => { });
        if (lic && lic.valorDia > 0) { cerrar(); SS.toast('Recibo guardado. El día de licencia vale ' + fmtPesos(lic.valorDia) + ', como en el recibo'); return SS.ir(); }
        datos = d; cerrar(); pintar(); SS.toast('Recibo guardado y comparado');
      });
    }
  };

  const kpi = (k, val, sub, tono) => `<section class="c g3 kpi${tono ? ' ' + tono : ''}"><span class="k">${k}</span><div class="kv num">${val}</div><div class="ks">${sub}</div></section>`;
  const r0 = n => Math.round(n * 100) / 100;
  /** Filas de la tabla "la app calculó / el recibo dice". ok: true coincide, false no coincide, null sin dato del recibo. */
  /** No remunerativos que la app no tiene cargados (da $ 0): se estiman con el recibo del mes anterior.
   *  SNR del acta: el mismo % sobre el remunerativo; SNR sobre viandas: el mismo % sobre viandas + asig. vda. comp. fija;
   *  los fijos (asig. vda. comp. fija, Vaca Muerta, asignación vianda): el mismo monto. Se suman al bruto y al neto de la app. */
  // de lo no remunerativo estimado, las sumas del acta también pagan mutual
  function mutualDe(calc, est) { const m = ((calc.liquidacion.descuentos || {}).items || []).find(x => x.k === 'mutual'); return m ? ((est.nrSnr || 0) + (est.nrSnrVianda || 0)) * m.pct / 100 : 0; }
  function estimarNoRem(calc, ant) {
    ant = completarLectura(ant);
    const L = calc.liquidacion, Sd = calc.sueldo || {}, snr = L.snr || {}, am = (ant && ant.montos) || {};
    if (!ant || !am) return;
    const V = Sd.viandas || {}, viaApp = Object.keys(L.viandas || {}).reduce((t, k) => t + (L.viandas[k] || 0) * (V[k] || 0), 0);
    const viaAnt = ['v8', 'v10', 'v22', 'vcomp', 'desayuno', 'merienda'].reduce((t, k) => t + (am[k] || 0), 0);
    const remAnt = ant.totales && ant.totales.rem > 0 ? ant.totales.rem : null;
    const appNR = { nrAsigVda: Sd.asigVdaCompFija || 0, nrVacaMuerta: Sd.asigVacaMuerta || 0, nrSnr: (snr.rem || 0) + (Sd.paritariaNoRem || 0), nrSnrVianda: snr.viandas || 0, nrAsigVianda: 0 };
    const est = {};
    // la asignación vianda (0699) es un agregado de un mes: no se estima con el recibo anterior
    ['nrAsigVda', 'nrVacaMuerta'].forEach(k => { if (!appNR[k] && am[k] > 0) est[k] = am[k]; });
    const asigVda = appNR.nrAsigVda || est.nrAsigVda || 0;
    if (!appNR.nrSnrVianda && am.nrSnrVianda > 0 && viaAnt + (am.nrAsigVda || 0) > 0) est.nrSnrVianda = r0(am.nrSnrVianda / (viaAnt + (am.nrAsigVda || 0)) * (viaApp + asigVda));
    if (!appNR.nrSnr && am.nrSnr > 0 && remAnt) est.nrSnr = r0(am.nrSnr / remAnt * (L.remunerativo || 0));
    const extra = r0(Object.values(est).reduce((t, v) => t + v, 0));
    if (!extra) return;
    L.estimadoNR = est;
    L.noRemunerativo = r0(L.noRemunerativo + extra); L.bruto = r0(L.bruto + extra); L.neto = r0(L.neto + extra - mutualDe(calc, est));
  }
  /** Asignación vianda (0699): es la mitad del impuesto a las ganancias que descuenta el mismo recibo. Si ese mes no descuentan
   *  (o devuelven), no se paga. Si el recibo no trae el impuesto, se toma lo que pagó y queda marcado (calculada: false). */
  function asigViandaDe(d) {
    const c = completarLectura(d), pago = r0((c && c.montos && c.montos.nrAsigVianda) || 0);
    const gs = ((c && c.conceptos) || []).filter(x => x.monto != null && /INGRESO\s*PERSONAL|27\.?743|IMP.*GANANCIA|IMP.*4.?\s*CAT/.test(norm(x.nombre || '')) && !/RECT|DEV/.test(norm(x.nombre || '')));
    const gan = r0(gs.reduce((t, x) => t + x.monto, 0));
    return { pago, gan, calculada: gs.length > 0, monto: gs.length ? r0(Math.max(0, gan) / 2) : pago };
  }
  /** Descuentos que la app no puede calcular (ganancias y los personales): se toman del recibo, así el neto se compara en igualdad. */
  function soloDelRecibo(d) {
    const cs = ((d && d.conceptos) || []).filter(c => c.g === 'desc' && c.k !== 'd_tot' && c.monto != null && !/JUBIL|19\.?032|INSSJP|PAMI|OBRA\s*SOC|ANSSAL|SINDICAL|MUTUAL|SOLIDAR|^TOTAL/.test(norm(c.nombre || '')));
    const esGan = c => /INGRESO\s*PERSONAL|27\.?743|GANANCIA|GCIAS|4.?\s*CAT/.test(norm(c.nombre || '')), sm = ls => r0(ls.reduce((t, c) => t + c.monto, 0));
    return { gan: sm(cs.filter(esGan)), otros: sm(cs.filter(c => !esGan(c))), total: sm(cs) };
  }
  /** "Aj. per. anterior": es de meses anteriores y la app no puede calcularlo. Se toma del recibo. */
  function ajustesDe(d) {
    const cs = ((d && d.conceptos) || []).filter(c => c.monto != null && c.g !== 'desc' && c.g !== 'tot' && c.g !== 'lic' && /^\s*(AJ|AJUSTE)\b/.test(norm(c.nombre || '')) && !/REDONDEO/.test(norm(c.nombre)));
    const sm = f => r0(cs.filter(f).reduce((t, c) => t + c.monto, 0));
    return { rem: sm(c => c.g !== 'nr'), nr: sm(c => c.g === 'nr') };
  }
  function tomarAjustes(calc, d) {
    const L = calc.liquidacion; if (L.ajustes || !L.descuentos) return;
    const a = L.ajustes = ajustesDe(d); if (!a.rem && !a.nr) return;
    const antes = L.descuentos.total;
    L.remunerativo = r0(L.remunerativo + a.rem); L.noRemunerativo = r0(L.noRemunerativo + a.nr); L.bruto = r0(L.bruto + a.rem + a.nr); L.baseMutualNR = r0((L.baseMutualNR || 0) + a.nr);
    L.descuentos = SSMotor.descuentos(L, calc.sueldo);
    L.neto = r0(L.neto + a.rem + a.nr - (L.descuentos.total - antes));
  }
  /** Suma la asignación vianda a lo que calcula la app. Se puede llamar de nuevo si el recibo cambia: primero saca lo que había sumado. */
  function tomarAsigVianda(calc, d) {
    const L = calc.liquidacion, a = asigViandaDe(d), extra = a.monto - (L.asigVianda ? L.asigVianda.monto : 0);
    L.asigVianda = a;
    // lo no remunerativo que se había estimado con el recibo anterior y este recibo (leído del PDF) no trae, ese mes no se paga
    const c = d && Array.isArray(d.conceptos) && d.conceptos.some(x => x.k !== 'bruto' && x.k !== 'neto') ? completarLectura(d) : null, est = L.estimadoNR || {};
    if (c) Object.keys(est).forEach(k => { if (c.montos[k] != null) return; ['noRemunerativo', 'bruto', 'neto'].forEach(q => { L[q] = r0(L[q] - est[k]); }); L.neto = r0(L.neto + mutualDe(calc, { [k]: est[k] })); delete est[k]; });
    tomarAjustes(calc, d);
    const s = soloDelRecibo(d); L.neto = r0(L.neto + (L.soloRecibo ? L.soloRecibo.total : 0) - s.total); L.soloRecibo = s;
    if (extra) ['noRemunerativo', 'bruto', 'neto'].forEach(k => { L[k] = r0(L[k] + extra); });
    return L;
  }
  /** La asignación vianda recibo por recibo, al lado del impuesto del que sale. */
  async function verAsigVianda() {
    const { h } = SS.hoja('<h2>Asignación vianda</h2><div data-av-lista><div class="esqueleto" style="height:160px"></div></div>');
    let recs = [];
    try { recs = await SS.api('recibos'); } catch (e) { SS.toast(e.message, true); }
    const ls = recs.filter(r => !SS.esSAC(r.periodo) && r.datos && Array.isArray(r.datos.conceptos) && r.datos.conceptos.length).sort((a, b) => b.periodo.localeCompare(a.periodo)).map(r => Object.assign({ mes: SS.masMeses(r.periodo, SS.desfasePago()) }, asigViandaDe(r.datos)));
    const caja = h.querySelector('[data-av-lista]'); if (!caja) return;
    caja.innerHTML = `<p class="sub">Es la mitad del impuesto a las ganancias que te descuentan en el mismo recibo. Si ese mes no te descuentan, o te devuelven, no la pagan.</p>
      <div class="av-l"><div class="av-f av-c"><span>Recibo</span><span>Ganancias</span><span>La mitad</span><span>Te pagaron</span></div>${ls.map(x => { const ok = Math.abs(x.pago - x.monto) <= 2; return `<div class="av-f"><span>${esc(nombreMes(x.mes))}</span><span class="num">${!x.calculada ? '—' : x.gan < 0 ? 'Devolución' : fmtPesos(x.gan)}</span><span class="num">${x.calculada ? fmtPesos(x.monto) : '—'}</span><b class="num">${fmtPesos(x.pago)} ${x.calculada ? `<i class="${ok ? 'pos' : 'neg'}">${ok ? '✓' : '✕'}</i>` : ''}</b></div>`; }).join('') || '<p class="sub">Todavía no hay recibos leídos.</p>'}</div>`;
  }
  /** Recibos leídos con una versión anterior: se completan los conceptos que ahora se suman (desarraigo, bonos y no remunerativos)
   *  a partir de los renglones guardados, sin tener que volver a subir el PDF. */
  function completarLectura(d) {
    if (!d || !Array.isArray(d.conceptos) || !d.conceptos.length) return d;
    const m = Object.assign({}, d.montos || {}), q = Object.assign({}, d.cantidades || {});
    const claveDe = c => { const n = norm(c.nombre || ''); if (c.k === 'desarraigo' || /DESARR|\bDFD\b/.test(n)) return 'desarraigo'; if (c.k === 'bonos' || (/\bBONO\b/.test(n) && !/PAZ\s*SOCIAL/.test(n))) return 'bonos'; const x = NO_REM.find(y => y.k === c.k || y.re.test(n)); return x ? x.k : null; };
    const sum = {}, dias = { v: 0, hay: false, conHoras: 0 };
    d.conceptos.forEach(c => {
      if (c.g === 'desc' || c.g === 'tot' || c.monto == null) return;
      const k = claveDe(c); if (!k) return;
      sum[k] = Math.round(((sum[k] || 0) + c.monto) * 100) / 100;
      // las horas extras de desarraigo ("HE 50% DESARR") también son de desarraigo, pero su cantidad son horas: no se suman a los días
      if (k === 'desarraigo' && c.cantidad) { dias.conHoras += c.cantidad; if (!/^\s*HE\b|HORA/.test(norm(c.nombre || ''))) { dias.v += c.cantidad; dias.hay = true; } }
    });
    // si el número se editó a mano y es mayor, queda el editado
    Object.keys(sum).forEach(k => { if (m[k] == null || m[k] < sum[k]) m[k] = sum[k]; });
    if (dias.hay && (!(q.desarraigo > dias.v) || Math.abs(q.desarraigo - dias.conHoras) < 0.01)) q.desarraigo = dias.v;
    return Object.assign({}, d, { montos: m, cantidades: q });
  }
  function filasComparacion(d, calc) {
    d = completarLectura(d);
    // si el recibo se leyó del PDF, lo que no aparece es que no lo pagaron (0); si se cargó a mano, no se sabe (sin dato)
    const pdf = !!(d && Array.isArray(d.conceptos) && d.conceptos.some(c => c.k !== 'bruto' && c.k !== 'neto'));
    const L = calc.liquidacion, H = L.horas, vh = L.valorHora, C = SSMotor.COEF, V = (calc.sueldo && calc.sueldo.viandas) || {};
    const rh = (d && d.horas) || {}, rm = (d && d.montos) || {}, rq = (d && d.cantidades) || {};
    const filas = [];
    // valor hora del recibo: monto / (horas × coeficiente) del primer concepto de extras que tenga los dos
    let vhR = null;
    for (const k of ['e50', 'e100', 'e50n', 'e100n']) if (rh[k] > 0 && rm[k] > 0) { vhR = rm[k] / (rh[k] * C[k]); break; }
    filas.push({ n: 'Valor hora', app: fmtPesos(vh), rec: vhR == null ? '—' : fmtPesos(vhR), ok: vhR == null ? null : Math.abs(vhR - vh) <= Math.max(5, vh * 0.002), favor: vhR == null ? 0 : Math.sign(vhR - vh), keys: [] });
    [['e50', 'Horas al 50%'], ['e100', 'Horas al 100%'], ['e50n', 'Horas 50% nocturnas'], ['e100n', 'Horas 100% nocturnas']].forEach(([k, n]) => {
      const a = H[k], r = rh[k];
      // las horas de descansos de 7 h o menos ya van sumadas: se muestran como "+28 h" al lado del total
      const dcK = (L.descansoCorto || {})[k] || 0, sdK = (L.sinDescanso || {})[k] || 0, appH = dcK + sdK > 0 ? `${fmtH(r0(a - dcK - sdK))}${dcK ? ` <small class="dc-mas">+ ${fmtH(dcK)} descanso</small>` : ''}${sdK ? ` <small class="dc-mas">+ ${fmtH(sdK)} sin descansar</small>` : ''} = <b>${fmtH(a)}</b>` : fmtH(a);
      if (r == null) return filas.push({ n, app: appH, rec: '—', ok: null, keys: [k] });
      const dif = r0(a - r), ok = Math.abs(dif) < 0.25;
      const dm = rm[k] != null ? r0(rm[k] - (L.montos[k] || 0)) : r0((r - a) * vh * C[k]);
      filas.push({ n, app: appH, rec: fmtH(r), ok, favor: Math.sign(r - a), keys: [k], dif: dm, notaH: ok ? (Math.abs(dm) >= 1 ? 'mismas horas, otro valor' : '') : dif > 0 ? 'faltan ' + fmtH(dif) : 'te pagaron ' + fmtH(-dif) + ' de más',
        nota: ok ? '' : dif > 0 ? 'Faltan ' + fmtH(dif) + ' · ' + fmtPesos(dif * vh * C[k]) : 'Te pagaron ' + fmtH(-dif) + ' de más' });
    });
    // descansos de 7 h o menos: la app ya los suma al 50% (o al 50% nocturno si caen de 21 a 6)
    const dA = L.desarraigo.dias10 + L.desarraigo.dias20, dR = rq.desarraigo;
    filas.push({ n: 'Desarraigo (días)', app: String(dA), rec: dR == null ? '—' : SS.fmtN(dR), ok: dR == null ? null : dR === dA, favor: dR == null ? 0 : Math.sign(dR - dA), keys: ['desarraigo'], nota: dR != null && dR < dA ? 'Faltan ' + (dA - dR) + (dA - dR === 1 ? ' día' : ' días') : '' });
    filas.push(fMonto('Desarraigo ($)', L.montos.desarraigo || 0, rm.desarraigo == null && pdf ? 0 : rm.desarraigo, 'desarraigo'));
    const lic = licenciaDelRecibo(d);
    if (L.licencia || lic) {
      const aL = L.licencia ? L.licencia.pago + L.licencia.descuento : 0, dL = L.licencia ? L.licencia.dias : 0;
      const f = fMonto('Licencia (' + (lic ? lic.dias + ' días en el recibo' : dL + ' días') + ')', aL, lic ? lic.neto : null, 'licencia');
      f.nota = (L.licencia ? 'App: ' + dL + (dL === 1 ? ' día' : ' días') + ' a ' + fmtPesos(L.licencia.valorDia) + ' menos ' + fmtPesos(L.licencia.fijoDia) + ' de día no trabajado' : 'No cargaste días de licencia') + (lic ? ' · Recibo: ' + fmtPesos(lic.valorDia) + ' por día' : '');
      if (lic && dL && lic.dias !== dL) f.nota += ' · El recibo paga ' + lic.dias + ' días y cargaste ' + dL;
      if (L.licencia && L.licencia.delRecibo) f.det = ['Valor del día tomado de este recibo: ' + fmtPesos(L.licencia.valorDia)];
      f.sinNota = true;   // el detalle va en el resumen de arriba
      filas.push(f);
    }
    // hay recibos que traen juntas las viandas de 10 h y de 22 h ("Vianda complementaria"): se comparan juntas
    const vc = ((d && d.conceptos) || []).filter(c => c.k === 'vcomp');
    if (vc.length) {
      const a = (L.viandas.v10 || 0) + (L.viandas.v22 || 0), r = vc.reduce((t, c) => t + (c.cantidad || 0), 0), dm = r0(vc.reduce((t, c) => t + c.monto, 0) - (L.viandas.v10 || 0) * (V.v10 || 0) - (L.viandas.v22 || 0) * (V.v22 || 0));
      filas.push({ n: 'Viandas de 10 h y 22 h', app: String(a), rec: SS.fmtN(r), ok: r === a, keys: ['vcomp'], favor: Math.sign(r - a), dif: dm, notaH: r < a ? 'faltan ' + SS.fmtN(a - r) : r > a ? SS.fmtN(r - a) + ' de más' : Math.abs(dm) >= 1 ? 'misma cantidad, otro valor: ' + fmtPesos(Math.abs(dm)) + (dm > 0 ? ' de más' : ' de menos') : '', nota: '' });
    }
    [['v8', 'Vianda 8 h'], ['v10', 'Vianda 10 h'], ['v22', 'Vianda 22 h'], ['desayuno', 'Desayuno'], ['merienda', 'Merienda']].forEach(([k, n]) => {
      if (vc.length && (k === 'v10' || k === 'v22')) return;
      const a = L.viandas[k] || 0, r = rq[k];
      if (!a && r == null) return;
      const ok = r == null ? null : r === a;
      const dm = rm[k] != null ? r0(rm[k] - a * (V[k] || 0)) : r == null ? null : r0((r - a) * (V[k] || 0));
      filas.push({ n, app: String(a), rec: r == null ? '—' : SS.fmtN(r), ok, keys: [k], favor: r == null ? 0 : Math.sign(r - a), dif: dm, notaH: r == null || r === a ? (dm && Math.abs(dm) >= 1 ? 'misma cantidad, otro valor: ' + fmtPesos(Math.abs(dm)) + (dm > 0 ? ' de más' : ' de menos') : '') : r < a ? (a - r === 1 ? 'falta ' : 'faltan ') + (a - r) : (r - a) + ' de más',
        nota: r != null && r < a ? 'Faltan ' + (a - r) + ' · ' + fmtPesos((a - r) * (V[k] || 0)) : '' });
    });
    // sueldo fijo y bonos: lo que la app calculó contra lo que dice el recibo
    [['basico', 'Básico'], ['antiguedad', 'Antigüedad'], ['pazSocial', 'Paz social'], ['adicionalCampo', 'Adicional torre/campo']].forEach(([k, n]) => {
      const a = L.montos[k] || 0; if (!a && rm[k] == null) return; filas.push(fMonto(n, a, rm[k] == null ? (pdf ? 0 : null) : rm[k], k));
    });
    // el montaje/desmontaje va aparte de los demás bonos (si el recibo se cargó a mano y no los separa, van juntos)
    const bs = ((d && d.conceptos) || []).filter(c => c.g !== 'desc' && c.g !== 'tot' && c.monto > 0 && /\bBONO\b/.test(norm(c.nombre)) && !/PAZ\s*SOCIAL/.test(norm(c.nombre)));
    const aB = L.montos.bonos || 0, aM = (calc.sueldo && calc.sueldo.bonoMontaje) || 0;
    if (d && !pdf && !bs.length) { if (aB || rm.bonos != null) filas.push(fMonto('Bonos', aB, rm.bonos, 'bonos')); }
    else {
      const rM = r0(bs.filter(c => /MONTAJE/.test(norm(c.nombre))).reduce((t, c) => t + c.monto, 0)), rP = r0((rm.bonos || 0) - rM), aP = r0(aB - aM);
      if (aP || rP) filas.push(Object.assign(fMonto('Bono productividad', aP, d ? rP : null, 'bonoProd'), { det: SS.bonosDeMes && calc.mes ? SS.bonosDeMes(calc.mes, false) : [], link: true }));
      if (aM || rM) filas.push(Object.assign(fMonto('Bono montaje/desmontaje', aM, d ? rM : null, 'bonoMont'), { det: SS.bonosDeMes && calc.mes ? SS.bonosDeMes(calc.mes, true) : [] }));
    }
    // no remunerativos: cada uno contra el recibo (si la app no lo calcula y el recibo lo paga, figura igual)
    const Sd = calc.sueldo || {}, snr = L.snr || { rem: 0, viandas: 0 };
    const appNR = { nrAsigVda: Sd.asigVdaCompFija || 0, nrVacaMuerta: Sd.asigVacaMuerta || 0, nrSnr: r0((snr.rem || 0) + (Sd.paritariaNoRem || 0)), nrSnrVianda: snr.viandas || 0, nrAsigVianda: 0 };
    const estNR = L.estimadoNR || {}, aj = L.ajustes || { rem: 0, nr: 0 };
    if (aj.nr && rm.nrSnr != null) rm.nrSnr = r0(rm.nrSnr - aj.nr);   // el ajuste de la suma del mes anterior va en su renglón
    NO_REM.forEach(x => {
      const est = estNR[x.k] || 0, a = (appNR[x.k] || 0) + est; if (!a && rm[x.k] == null && !(x.k === 'nrAsigVianda' && L.asigVianda && L.asigVianda.monto)) return;
      const f = fMonto(x.n, a, rm[x.k] == null ? (pdf ? 0 : null) : rm[x.k], x.k);
      if (x.k === 'nrAsigVianda') {
        const av = L.asigVianda || { monto: 0 };
        Object.assign(f, fMonto(x.n, av.monto, rm[x.k] == null ? (pdf ? 0 : null) : rm[x.k], x.k), { verAV: true });
        if (av.calculada) f.det = av.gan > 0 ? ['La mitad del impuesto a las ganancias de este recibo (' + fmtPesos(av.gan) + ')'] : ['Este mes no te descontaron ganancias'];
        else if (av.monto) { f.ok = null; f.det = ['Tomada del recibo: falta el impuesto a las ganancias para calcularla']; }
      }
      else if (est) { f.app = '≈ ' + f.app; f.notaH = 'estimado con el recibo del mes anterior'; }
      else if (!a && rm[x.k] != null) f.notaH = 'la app no lo calcula';
      filas.push(f);
    });
    filas.push(fMonto('Presentismo', L.montos.presentismo || 0, rm.presentismo == null && pdf ? 0 : rm.presentismo, 'presentismo'));
    // se paga en el recibo que cierra cada trimestre, si no se perdió el presentismo
    const cp = r0(((d && d.conceptos) || []).filter(c => c.g !== 'desc' && c.g !== 'tot' && c.monto && /COMPL.*PRES.*TRIM/.test(norm(c.nombre))).reduce((t, c) => t + c.monto, 0));
    const aCp = L.montos.complPres || 0;
    if (cp || aCp) filas.push(Object.assign(fMonto('Complemento presentismo trimestral', aCp, d ? cp : null, 'compPres'), { det: aCp ? ['Se paga cada 3 meses: 8,39% del básico'] : ['No corresponde: hubo licencia por enfermedad o accidente en el trimestre'] }));
    if (aj.rem || aj.nr) filas.push(Object.assign(fMonto('Ajuste de meses anteriores', r0(aj.rem + aj.nr), r0(aj.rem + aj.nr), 'ajAnt'), { det: ['Tomado del recibo: la app no puede saber de qué mes es'] }));
    // lo que no se pudo comparar concepto por concepto: así la suma de los renglones da la diferencia en haberes
    if (d && d.bruto != null) {
      const resto = r0((d.bruto - L.bruto) - filas.reduce((t, f) => t + (f.dif || 0), 0));
      if (Math.abs(resto) >= TOL_FILA) filas.push({ n: 'Otros conceptos', app: '—', rec: (resto > 0 ? '+ ' : '− ') + fmtPesos(Math.abs(resto)), ok: false, favor: Math.sign(resto), keys: [], dif: resto, notaH: 'no se pudieron comparar uno por uno' });
    }
    const fb = fMonto('Total haberes', L.bruto, d ? d.bruto : null, 'bruto'); fb.total = true; if (fb.dif != null) { fb.ok = Math.abs(fb.dif) < TOL; if (fb.ok) fb.nota = ''; }
    if (fb.ok === false) fb.nota = ((d.bruto || 0) > L.bruto ? 'A favor ' : 'En contra ') + fmtPesos(Math.abs((d.bruto || 0) - L.bruto));
    filas.push(fb);
    return filas;
  }
  // ================= AGUINALDO =================
  /** Aguinaldo (SAC): 50% de la mejor remuneración mensual del semestre. Se calcula con los días cargados y se compara con su recibo. */
  /** Meses trabajados que cuentan para un aguinaldo. Va por los recibos cobrados en el semestre: a mes vencido, el de junio
   *  mira las horas de diciembre a mayo y el de diciembre las de junio a noviembre. */
  SS.mesesSAC = mes => { const m0 = SS.masMeses(mes.slice(0, 4) + (mes.slice(5, 7) === '06' ? '-01' : '-07'), -SS.desfasePago()); return [0, 1, 2, 3, 4, 5].map(i => SS.masMeses(m0, i)); };
  /** Aguinaldo bruto: la mitad del mejor remunerativo del semestre. det = recibos leídos por mes trabajado. */
  function calcularSAC(mes, det) {
    const M = SS.mesesSAC(mes).map(m => { const L = calcularConRecibo(m, det[m], det[SS.masMeses(m, -1)]).liquidacion; return { m, rem: L.remunerativo || 0, dias: L.diasTrabajados || 0 }; });
    const mejor = M.slice().sort((a, b) => b.rem - a.rem)[0];
    return { M, mejor, sacApp: r0(mejor.rem / 2) };
  }
  /** Neto del aguinaldo. Tiene su propio tope: la mitad del que rige en el mes en que se cobra. Ganancias y descuentos personales, del recibo. */
  function netoSAC(mes, sacApp, d) {
    const sueldo = SSMotor.sueldoDe(mes.slice(0, 7), (SS.sesion || {}).categoria, SS.D().config, SS.perfilCalc()), solo = soloDelRecibo(d);
    const descApp = SSMotor.descuentos({ remunerativo: sacApp }, Object.assign({}, sueldo, { asigVacaMuerta: 0, topePrevisional: (sueldo.topePrevisional || 0) / 2 }));
    return { descApp, solo, netoApp: r0(sacApp - descApp.total - solo.total) };
  }
  async function aguinaldo(mes) {
    const meses = SS.mesesSAC(mes), venc = SS.desfasePago() > 0;
    const v = SS.pintar('recibo', 'Control del recibo', SS.nombrePeriodo(mes) + ' · horas de ' + nombreMes(meses[0]).toLowerCase() + ' a ' + nombreMes(meses[5]).toLowerCase(), '<div id="rc"><div class="esqueleto" style="height:260px"></div></div>');
    SS.conectarMesbar(v, () => SS.estado.mesRecibo, m => { location.hash = 'recibo?m=' + m; }, false, true);
    const det = {};
    try { const [rs] = await Promise.all([SS.api('recibos'), SS.diasDeMeses([...new Set(meses.flatMap(mesesDeCalculo))])]); rs.forEach(r => { det[r.periodo] = r.datos; }); } catch (e) { SS.toast(e.message, true); }
    const cont = document.getElementById('rc'); if (!cont) return;
    let datos = det[mes] || null;
    const { M, mejor, sacApp } = calcularSAC(mes, det);
    const pintar = () => {
      const { descApp, netoApp, solo } = netoSAC(mes, sacApp, datos);
      const recSac = datos ? (datos.montos && datos.montos.sac != null ? datos.montos.sac : datos.bruto || null) : null;
      const fila = (n, a, r, inv) => { const ok = r == null ? null : Math.abs(r - a) < TOL_FILA, fav = r == null ? 0 : Math.sign(r - a) * (inv ? -1 : 1);
        return `<div class="cmp-t${ok === false ? ' no' : ''}"><span>${ok == null ? '<i class="pt"></i>' : `<i class="pt ${ok || fav > 0 ? 'v' : 'r'}"></i>`}${esc(n)}</span><span>${fmtPesos(a)}</span><span class="${ok === false ? (fav > 0 ? 'fav' : 'con') : ''}">${r == null ? '—' : fmtPesos(r)}</span><span class="${ok === false ? 'x' : ok ? 'ok' : ''}">${ok === false ? '✕' : ok ? '✓' : '·'}</span></div>`; };
      const dif = recSac == null ? null : datos.neto ? r0(datos.neto - netoApp) : r0(recSac - sacApp);
      const kpis = kpi('Aguinaldo según la app', fmtPesos(sacApp), '50% del mejor mes: ' + nombreMes(mejor.m).toLowerCase())
        + kpi(datos ? 'Neto del recibo' : 'Neto estimado', datos && datos.neto ? fmtPesos(datos.neto) : fmtPesos(netoApp), datos && datos.neto ? 'La app estimó ' + fmtPesos(netoApp) : 'Después de jubilación, obra social y sindicato')
        + (dif != null ? kpi(dif <= -TOL ? 'Te faltan en este aguinaldo' : dif >= TOL ? 'Te pagaron de más' : 'En este aguinaldo no te falta nada', Math.abs(dif) < TOL ? '$ 0' : fmtPesos(Math.abs(dif)), (Math.abs(dif) <= 1 ? 'Coincide con la app' : Math.abs(dif) < TOL ? 'Coincide con la app, con ' + fmtPesos(Math.abs(dif)) + ' de redondeos' : dif > 0 ? 'Cobraste de más' : 'Cobraste de menos') + (datos.neto ? ' · en mano, después de los descuentos' : ' · bruto'), dif <= -TOL ? 'mal' : dif >= TOL ? 'fav' : '')
          : kpi('Mejor mes del semestre', fmtPesos(mejor.rem), nombreMes(mejor.m) + ' · remunerativo'))
        + (datos ? kpiDeuda() : kpi('Saldo a favor acumulado', '<span data-favacu>Calculando…</span>', '<span data-favacu-s>Sumando todos tus recibos</span>', 'fav'));
      cont.innerHTML = `<div class="grilla">
        <div class="g12 rc-barra">${SS.mesbarHTML(mes)}${estadoCarga(datos, 'Todavía no cargaste el recibo del aguinaldo')}<div class="rc-bot">
          ${datos ? `<label class="btn sec chico" style="cursor:pointer"><span>Subir otro PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label><button class="btn-ic" data-borrar aria-label="Borrar recibo">${SS.ic.basura}</button>`
            : `<label class="btn chico" style="cursor:pointer"><span>Subir PDF del aguinaldo</span><input type="file" accept="application/pdf" class="sr" data-pdf></label>`}</div></div>
        <div class="g12 rc-guia">${SS.ic.recibo || ''}<p>El aguinaldo es el <b>50% de la mejor remuneración mensual</b> del semestre. ${venc ? 'Cuentan los recibos de ' + esc(nombreMes(SS.masMeses(meses[0], 1)).toLowerCase()) + ' a ' + esc(nombreMes(SS.masMeses(meses[5], 1)).toLowerCase()) + ', que pagan las horas de ' + esc(nombreMes(meses[0]).toLowerCase()) + ' a ' + esc(nombreMes(meses[5]).toLowerCase()) + '.' : 'Cuentan los meses de ' + esc(nombreMes(meses[0]).toLowerCase()) + ' a ' + esc(nombreMes(meses[5]).toLowerCase()) + '.'}</p></div>
        <div class="rc-kpis">${kpis}</div>
        <section class="c g12 rc-app"><div class="tit"><span class="k">Según la app</span><span class="sub">Remunerativo de cada mes del semestre</span></div><div class="rc-app-in">
          <div class="cmp-t cmp-cab"><span>Mes trabajado</span><span>Días trabajados</span><span>Remunerativo</span><span></span></div>
          ${M.map(x => `<div class="cmp-t${x === mejor ? ' mejor' : ''}"><span>${esc(nombreMes(x.m))}${x === mejor ? ' <b class="pill p-vig">Mejor mes</b>' : ''}</span><span>${x.dias}</span><span>${x.rem ? fmtPesos(x.rem) : '—'}</span><span></span></div>`).join('')}
          <div class="cmp-t cmp-cab" style="margin-top:14px"><span>Concepto</span><span>La app calculó</span><span>El recibo dice</span><span></span></div>
          ${fila('Aguinaldo (SAC)', sacApp, recSac)}${fila('Descuentos', r0(descApp.total + solo.total), datos && datos.totales ? datos.totales.desc : null, true)}
          <div class="cmp-t tot"><span>Neto</span><span>${fmtPesos(netoApp)}</span><span>${datos && datos.neto ? fmtPesos(datos.neto) : '—'}</span><span></span></div></div></section>
        ${datos ? `<section class="c g12 rc-leido"><div class="tit"><span class="k">Lo que leyó del recibo</span><span class="sub">${esc(SS.nombrePeriodo(mes))}</span></div><div class="pdf-lee pl2">${leidoAgrupado(datos.conceptos || [], new Set(), datos.totales, netoApp, r0(descApp.total + solo.total), solo)}</div></section>`
          : `<section class="c g12"><div class="rc-vacio">${SS.ic.subir}<b>Subí el PDF del recibo de ${esc(SS.nombrePeriodo(mes).toLowerCase())}</b><p class="sub">Se lee en tu dispositivo y <b>no se sube a ningún lado</b>: solo se guardan los números para comparar.</p><label class="btn" style="cursor:pointer">${SS.ic.subir}<span>Elegir PDF</span><input type="file" accept="application/pdf" class="sr" data-pdf></label></div></section>`}
      </div>`;
      pintarAcumulado(cont);
    };
    pintar();
    cont.addEventListener('change', async e => {
      const inp = e.target.closest('[data-pdf]'); if (!inp || !inp.files[0]) return;
      const f = inp.files[0]; inp.value = '';
      if (f.size > 8e6) return SS.toast('El PDF es muy grande (máximo 8 MB)', true);
      SS.toast('Leyendo el recibo…');
      try {
        const lineas = await lineasPDF(f);
        if (!lineas.length) throw new Error('El PDF no tiene texto (puede ser una foto escaneada).');
        const r = interpretar(lineas);
        await guardarSAC(r, f.name.slice(0, 60));
      } catch (er) { SS.toast(er.message, true); }
    });
    cont.addEventListener('click', async e => {
      const bd = e.target.closest('[data-borrar]'); if (!bd) return;
      if (!await SS.confirmar('Borrar recibo', 'Se borra lo que se leyó del recibo de ' + SS.nombrePeriodo(mes).toLowerCase() + '.', 'Borrar', true)) return;
      await SS.conBoton(bd, async () => { SS.olvidarRecibo(mes); SS.D().recibos = await SS.api('borrarRecibo', mes); await SS.leerLicencias().catch(() => { }); datos = null; pintar(); SS.toast('Recibo borrado'); });
    });
    async function guardarSAC(r, archivo) {
      const d = { periodo: mes, horas: r.horas, montos: r.montos, cantidades: r.cantidades, conceptos: (r.conceptos || []).map(c => ({ k: c.k, g: c.g || '', cod: c.cod || '', nombre: c.nombre, monto: c.monto, cantidad: c.cantidad })), archivo, brutoApp: sacApp };
      if (r.totales) d.totales = r.totales;
      d.bruto = (r.montos && r.montos.bruto) || (r.montos && r.montos.sac) || 0; d.neto = (r.montos && r.montos.neto) || 0;
      SS.olvidarRecibo(mes); SS.D().recibos = await SS.api('guardarRecibo', d, { sacApp, netoApp: netoSAC(mes, sacApp, d).netoApp });
      datos = d; pintar(); SS.toast('Recibo del aguinaldo guardado y comparado');
    }
    if (SS.estado.sacPendiente && SS.estado.sacPendiente.mes === mes) { const x = SS.estado.sacPendiente; SS.estado.sacPendiente = null; guardarSAC(x.r, x.r.archivo).catch(e => SS.toast(e.message, true)); }
    SS.estado.guardarSACPrueba = guardarSAC;   // para las pruebas
  }

  /** Diferencias más chicas que esto (en pesos) son redondeos: el mes cuenta como que coincide. */
  const TOL = 500;
  /** Lo mismo para un solo renglón: con menos de esto va con ✓ y no figura ni a favor ni en contra. */
  const TOL_FILA = 100;
  const esArrastre = f => f.dif != null && !!(f.keys && ['presentismo', 'desarraigo', 'nrSnr', 'nrSnrVianda'].includes(f.keys[0])) && f.n !== 'Desarraigo (días)';
  /** Meses que hacen falta para calcular uno: el anterior (turnos y recibo) y, al cierre de un trimestre, los tres. */
  const mesesDeCalculo = m => [m, SS.masMeses(m, -1)].concat(Number(m.slice(5)) % 3 ? [] : [SS.masMeses(m, -2)]);
  /** Lo que calcula la app para un mes, con lo que solo se sabe por el recibo (ganancias, ajustes de meses anteriores y valor del día de licencia). */
  function calcularConRecibo(mes, d, dAnt) {
    const lic = licenciaDelRecibo(d), calc = SS.calcularMes(mes, null, false, lic ? lic.valorDia : 0); calc.mes = mes;
    if (lic && lic.valorDia > 0 && calc.liquidacion.licencia) calc.liquidacion.licencia.delRecibo = true;
    estimarNoRem(calc, dAnt); tomarAsigVianda(calc, d);
    return calc;
  }
  const claveDif = () => 'ss-difneto-' + ((SS.sesion || {}).usuario || (SS.sesion || {}).id || '');
  /** Diferencia en el neto de cada recibo guardado (recibo − app), la última que se calculó: [{ periodo, dif, conceptos }]. */
  function difsGuardadas() {
    let x = []; try { x = JSON.parse(localStorage.getItem(claveDif()) || '[]'); } catch (_) { }
    const hay = new Set((SS.D().recibos || []).map(r => r.periodo));
    return Array.isArray(x) ? x.filter(y => y && hay.has(y.periodo)) : [];
  }
  async function difsNetas() {
    const recs = (SS.D().recibos || []).filter(r => r.resumen && r.resumen.neto > 0);
    let ls = [];
    if (recs.length) {
      const [det0] = await Promise.all([SS.api('recibos'), SS.diasDeMeses([...new Set(recs.flatMap(r => SS.esSAC(r.periodo) ? SS.mesesSAC(r.periodo).flatMap(mesesDeCalculo) : mesesDeCalculo(r.periodo)))])]);
      SS.tomarLicencias(det0); const det = {}; det0.forEach(r => { det[r.periodo] = r.datos; });
      ls = recs.map(r => {
        if (SS.esSAC(r.periodo)) return { periodo: r.periodo, dif: r0(r.resumen.neto - netoSAC(r.periodo, calcularSAC(r.periodo, det).sacApp, det[r.periodo]).netoApp), conceptos: [] };
        const d = det[r.periodo], c = calcularConRecibo(r.periodo, d, det[SS.masMeses(r.periodo, -1)]);
        const con = d ? filasComparacion(d, c).filter(f => !f.total && f.dif <= -TOL).sort((a, b) => a.dif - b.dif) : [];
        const cau = con.filter(f => !esArrastre(f)), porque = (cau.length ? cau : con).slice(0, 3).map(f => f.n + (/^faltan? /.test(f.notaH || '') ? ' (' + f.notaH + ')' : ''));
        return { periodo: r.periodo, dif: r0(r.resumen.neto - c.liquidacion.neto), conceptos: porque };
      });
    }
    try { localStorage.setItem(claveDif(), JSON.stringify(ls)); } catch (_) { }
    return ls;
  }
  SS.difsNetas = difsNetas;
  /** Lo que te deben: los recibos en los que cobraste de menos en el neto, más lo cargado a mano en otros meses, menos lo que cobraste de más.
   *  Si un mes ya tiene algo anotado a mano como cobrado o perdido, ese mes no se suma solo. */
  SS.deudaAcumulada = ls => {
    const man = SS.D().deuda || [], cerrado = new Set(man.filter(x => x.estado !== 'pendiente').map(x => x.periodo));
    const auto = (ls || difsGuardadas()).filter(x => x.dif <= -TOL && !cerrado.has(x.periodo)), enAuto = new Set(auto.map(x => x.periodo));
    const pend = man.filter(x => x.estado === 'pendiente' && !enAuto.has(x.periodo));
    const contra = r0(auto.reduce((t, x) => t - x.dif, 0) + pend.reduce((t, x) => t + x.monto, 0));
    const aFavor = (ls || difsGuardadas()).filter(x => x.dif >= TOL), favor = r0(aFavor.reduce((t, x) => t + x.dif, 0));
    return { total: Math.max(0, r0(contra - favor)), contra, favor, aFavor, auto, pend, meses: new Set(auto.concat(pend).map(x => x.periodo)).size };
  };
  const txtDeuda = x => (!x.meses ? 'Nada pendiente' : x.favor ? 'En contra ' + fmtPesos(x.contra) + ' − a favor ' + fmtPesos(x.favor) : 'En contra en ' + x.meses + (x.meses === 1 ? ' recibo' : ' recibos') + ' · neto cobrado de menos') + ' · <a href="#deuda">ver</a>';
  const kpiDeuda = () => { const x = SS.deudaAcumulada(); return kpi('Deuda acumulada', '<span data-deuacu>' + fmtPesos(x.total) + '</span>', '<span data-deuacu-s>' + txtDeuda(x) + '</span>', x.total > 0 ? 'deuda' : ''); };
  /** Saldo a favor y deuda acumulada: primero lo último calculado y después lo de ahora. */
  function pintarAcumulado(cont) {
    const pf = ls => {
      const de = SS.deudaAcumulada(ls), tot = de.favor;
      const pon = (s, h) => cont.querySelectorAll(s).forEach(e => { e.innerHTML = h; });
      pon('[data-favacu]', fmtPesos(tot)); pon('[data-favacu-s]', de.aFavor.length ? 'A favor en ' + de.aFavor.length + (de.aFavor.length === 1 ? ' recibo' : ' recibos') + ' · neto cobrado de más' : 'Ningún recibo a favor');
      pon('[data-deuacu]', fmtPesos(de.total)); pon('[data-deuacu-s]', txtDeuda(de));
      cont.querySelectorAll('[data-deuacu]').forEach(e => { const k = e.closest('.kpi'); if (k) k.classList.toggle('deuda', de.total > 0); });
    };
    const g = difsGuardadas(); if (g.length) pf(g);
    difsNetas().then(pf).catch(() => { });
  }
  /** Licencia según el recibo: días pagados, lo pagado, lo descontado y el valor por día. */
  function licenciaDelRecibo(d) {
    const cs = ((d && d.conceptos) || []).filter(c => c.g === 'lic' && c.monto != null);
    if (!cs.length) return null;
    const pagos = cs.filter(c => c.monto > 0), desc = cs.filter(c => c.monto < 0);
    const dias = pagos.reduce((a, c) => a + (c.cantidad || 0), 0), pago = pagos.reduce((a, c) => a + c.monto, 0), descuento = desc.reduce((a, c) => a + c.monto, 0);
    return { dias, pago, descuento, neto: Math.round((pago + descuento) * 100) / 100, valorDia: dias ? Math.round(pago / dias * 100) / 100 : 0 };
  }
  SS.licenciaDelRecibo = licenciaDelRecibo;
  function fMonto(n, a, r, k) {
    const ok = r == null ? null : Math.abs(r - a) < TOL_FILA;
    return { n, app: fmtPesos(a), rec: r == null ? '—' : fmtPesos(r), ok, favor: r == null ? 0 : Math.sign(r - a), keys: [k], dif: r == null ? null : Math.round((r - a) * 100) / 100, nota: ok === false ? (r < a ? 'Faltan ' : 'De más ') + fmtPesos(Math.abs(a - r)) : '' };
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
    const ac = SS.deudaAcumulada(), tot = ac.total, horas = pend.reduce((s, x) => s + x.horas, 0);
    const cobrado = lista.filter(x => x.estado === 'cobrado').reduce((s, x) => s + x.monto, 0);
    const meses = ac.meses;
    const filtro = SS.estado.filtroDeuda || 'todos';
    const vis = lista.filter(x => filtro === 'todos' || x.estado === filtro);
    // meses en los que el recibo pagó menos que lo calculado: salen solos de comparar cada recibo
    const autoVis = filtro === 'todos' || filtro === 'pendiente' ? ac.auto.concat(ac.aFavor).sort((a, b) => b.periodo.localeCompare(a.periodo)) : [];
    const mesC = per => (SS.esSAC(per) ? 'Aguinaldo ' : '') + SS.MES_C[Number(per.slice(5)) - 1] + ' ' + per.slice(0, 4);
    // horas sin cobrar agrupadas por concepto
    const porC = {}; pend.forEach(x => { porC[x.concepto] = (porC[x.concepto] || 0) + x.horas; });
    const maxC = Math.max(1, ...Object.values(porC));
    const COL = ['var(--ok)', '#B9C7FF', 'var(--c100)', 'var(--franco)', 'var(--vac)'];
    const estadoTag = x => x.estado === 'pendiente' ? '<span class="pill p-pend">Pendiente</span>'
      : x.estado === 'cobrado' ? `<span class="pill p-cob">${x.cobradoEn ? 'Cobrado en ' + esc(SS.MES_C[Number(x.cobradoEn.slice(5)) - 1].toLowerCase()) : 'Cobrado'}</span>` : '<span class="pill p-per">Perdido</span>';
    const v = SS.pintar('deuda', 'Horas faltantes y deuda', 'Lo que el recibo no te pagó', `<div class="grilla" id="deuda-pag">
      <div class="g12 rc-barra"><div class="segs filtro-d" role="tablist">${[['todos', 'Todos'], ['pendiente', 'Pendientes'], ['cobrado', 'Cobrados'], ['perdido', 'Perdidos']].map(([k, n]) => `<button class="seg${filtro === k ? ' on' : ''}" data-filtro="${k}" role="tab" aria-selected="${filtro === k}">${n}</button>`).join('')}</div>
        <span class="esp"></span><button class="btn sec chico" data-nueva>Agregar a mano</button>${pend.length || ac.auto.length ? '<button class="btn chico" data-reclamo>Copiar reclamo</button>' : ''}</div>
      <div class="g6 pila"><section class="c col kpi deuda-hero"><span class="k">Te deben en total</span><div class="kv num">${fmtPesos(tot)}</div>
        <div class="ks">${horas ? fmtH(horas) + ' sin cobrar' : ac.favor ? 'En contra ' + fmtPesos(ac.contra) + ' − a favor ' + fmtPesos(ac.favor) : 'Neto, según tus recibos'}${meses ? ' · ' + meses + (meses === 1 ? ' mes pendiente' : ' meses pendientes') : ''} · <span style="white-space:nowrap">ya recuperaste ${fmtPesos(cobrado)}</span></div></section>
      <section class="c col hsc"><div class="tit"><span class="k">Horas sin cobrar</span><span class="sub">Por concepto</span></div>
        ${Object.keys(porC).length ? `<div class="hc-lista">${Object.keys(porC).map((c, i) => `<div class="hc"><span>${esc(c)}</span><span class="barra-h"><i style="width:${Math.round(porC[c] / maxC * 100)}%;background:${COL[i % COL.length]}"></i></span><b class="num">${fmtH(porC[c])}</b></div>`).join('')}</div>` : '<p class="vacio">No tenés horas pendientes de cobro.</p>'}
        <p class="sub al-pie" style="margin:10px 0 0">Sale de comparar tus días cargados con cada recibo, incluidas las horas nocturnas que figuran en él.</p></section>
      </div>
      <section class="c g6"><div class="tit"><span class="k">Por recibo</span><span class="sub">${vis.length + autoVis.length} ${vis.length + autoVis.length === 1 ? 'registro' : 'registros'}</span></div>
      ${vis.length || autoVis.length ? `<div class="deu-lista">${autoVis.map(x => `<div class="deu-f" data-auto="${x.periodo}"><div><b>${esc(mesC(x.periodo))}</b><small>${x.dif > 0 ? 'Cobraste de más en el neto: se resta de la deuda' : x.conceptos && x.conceptos.length ? 'Falta: ' + esc(x.conceptos.join(', ')) : 'Cobraste de menos en el neto'}</small></div>
          <div class="d"><b class="h num">${x.dif > 0 ? '− ' : ''}${fmtPesos(Math.abs(x.dif))}</b>${x.dif > 0 ? '<span class="pill p-cob">A favor</span>' : '<span class="pill p-pend">Pendiente</span>'}</div>
          <a class="btn-ic" href="#recibo?m=${x.periodo}" aria-label="Ver el recibo">${SS.ic.recibo}</a></div>`).join('')}${vis.map(x => `<div class="deu-f"><div><b>${esc(mesC(x.periodo))}</b><small>${esc(x.concepto)} · ${SS.fmtN(x.horas)} h${x.nota ? ' · ' + esc(x.nota) : ''}</small></div>
          <div class="d"><b class="h num">${fmtPesos(x.monto)}</b>${estadoTag(x)}</div>
          <button class="btn-ic" data-editar="${x.id}" aria-label="Editar">${SS.ic.lapiz}</button></div>`).join('')}</div>`
        : '<p class="vacio">No hay registros. Cuando compares un recibo y falten horas, aparecen acá.</p>'}</section></div>`);
    // con los recibos de ahora: si cambió algo desde la última vez, se vuelve a dibujar
    difsNetas().then(ls => { if (document.getElementById('deuda-pag') && Math.abs(SS.deudaAcumulada(ls).total - tot) >= 1) SS.ir(); }).catch(() => { });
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
      const b = h.querySelector('[data-borrar]'); if (b) b.onclick = e => SS.conBoton(e.currentTarget, async () => { SS.D().deuda = await SS.api('borrarDeuda', x.id); cerrar(); SS.ir(); }, 'rojo');
    };
    v.addEventListener('click', e => {
      const fb = e.target.closest('[data-filtro]'); if (fb) { SS.estado.filtroDeuda = fb.dataset.filtro; SS.ir(); return; }
      if (e.target.closest('[data-reclamo]')) {
        const txt = 'Reclamo de horas y conceptos no liquidados\n\n' + ac.auto.map(x => `- ${mesC(x.periodo)}${SS.esSAC(x.periodo) ? '' : ' (horas trabajadas)'}: ${fmtPesos(-x.dif)} de menos en el neto${(x.conceptos || []).length ? ' (' + x.conceptos.join(', ') + ')' : ''}\n`).join('') + ac.pend.map(x => `- ${mesC(x.periodo)} (horas trabajadas): ${x.concepto}, ${SS.fmtN(x.horas)} h, ${fmtPesos(x.monto)}`).join('\n') + `\n\nTotal: ${fmtPesos(ac.contra)}`;
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => SS.toast('Reclamo copiado. Pegalo en un mail o mensaje.'), () => SS.toast('No se pudo copiar', true));
        return;
      }
      if (e.target.closest('[data-nueva]')) editar(); const b = e.target.closest('[data-editar]'); if (b) editar(lista.find(x => String(x.id) === b.dataset.editar)); });
  };
})();
