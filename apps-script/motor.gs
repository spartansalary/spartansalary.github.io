/* Spartan Salary · motor de cálculo (mismo archivo en la web y en Apps Script) */
(function (raiz) {
  'use strict';
  const VENTANAS = { dia: [[8, 12], [13, 17]], noche: [[0, 4], [20, 24]], base: [[8, 12], [13, 17]] };
  const NOCHE = [[0, 6], [21, 24]];
  const COEF = { e50: 1.5, e50n: 1.6995, e100: 2, e100n: 2.266 };

  // "HH:MM" -> horas decimales
  const h = t => { if (typeof t === 'number') return t; const [a, b] = String(t).split(':').map(Number); return a + (b || 0) / 60; };
  const solapa = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  const r2 = n => Math.round(n * 100) / 100;

  // Parte los tramos de un turno en días del calendario. Un tramo { desde:'20:00', hasta:'08:00', tipo:'trabajo'|'viaje' }
  // que pasa la medianoche va la parte de después de las 24 al día siguiente.
  function partirTramos(fecha, tramos) {
    const out = {};
    const add = (f, t) => (out[f] = out[f] || []).push(t);
    const masDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    // los tramos van en orden: si uno empieza antes de que termine el anterior, ya es del día siguiente
    let off = 0, fin = -1;
    for (const t of tramos) {
      let a = h(t.desde) + off;
      if (a < fin - 1e-9) { off += 24; a += 24; }
      let b = h(t.hasta) + off;
      if (b <= a) b += 24;
      fin = b;
      for (let k = Math.floor(a / 24); k * 24 < b; k++) {
        const x = Math.max(a, k * 24), y = Math.min(b, (k + 1) * 24);
        if (y > x) add(masDias(fecha, k), { a: x - k * 24, b: y - k * 24, tipo: t.tipo });
      }
    }
    return out;
  }

  // Clasifica las horas de UN día del calendario.
  // dia = { tramos:[{a,b,tipo}], turno:'dia'|'noche'|'base', clase:'normal'(base)|'pozo'|'subida'|'bajada'|'feriado'|'franco_trabajado', alojamiento:'hotel'|'trailer'|'casa' }
  function clasificarDia(dia) {
    // el descanso que se marca en el día no se paga: solo queda anotado
    const tr = dia.tramos.filter(t => t.tipo !== 'descanso').sort((x, y) => x.a - y.a);
    const res = { normales: 0, normN: 0, e50: 0, e50n: 0, e100: 0, e100n: 0, viaje: 0, total: 0 };
    const noct = (a, b) => NOCHE.reduce((s, [c, d]) => s + solapa(a, b, c, d), 0);
    // la subida se liquida como un día normal; solo es al 100% si subís en tu franco (eso llega como 'franco_trabajado')
    const todo100 = dia.clase === 'feriado' || dia.clase === 'franco_trabajado';
    // horas sueltas de a 1/4 para repartir con precisión
    const piezas = [];
    for (const t of tr) for (let x = t.a; x < t.b - 1e-9; x += 0.25) piezas.push({ a: x, b: Math.min(x + 0.25, t.b), tipo: t.tipo });
    piezas.forEach(p => { p.n = noct(p.a, p.b) > 0; p.d = p.b - p.a; res.total += p.d; if (p.tipo === 'viaje') res.viaje += p.d; });
    if (todo100) {
      piezas.forEach(p => { if (p.n) res.e100n += p.d; else res.e100 += p.d; });
    } else {
      // hasta 8 normales: solo las trabajadas dentro de la ventana del turno
      const vent = VENTANAS[dia.turno] || VENTANAS.dia;
      let quedan = 8;
      const enVentana = p => vent.some(([c, d]) => p.a >= c - 1e-9 && p.b <= d + 1e-9);
      // como en la planilla de la empresa: normales son solo las horas trabajadas dentro del horario del turno
      // (día 08–12 y 13–17, noche 20–24 y 00–04); todo lo demás es extra, aunque en el horario hayas descansado
      for (const p of piezas) if (quedan > 1e-9 && p.tipo === 'trabajo' && enVentana(p)) { p.normal = true; quedan -= p.d; }
      piezas.forEach(p => { if (p.normal) { res.normales += p.d; if (p.n) res.normN += p.d; } else if (p.n) res.e50n += p.d; else res.e50 += p.d; });
    }
    Object.keys(res).forEach(k => res[k] = r2(res[k]));
    // viandas (reglas contrastadas con 10 recibos de 2026): el viaje cuenta; la de 10 h es desde 10 h justas y la merienda, si se sigue después de las 18
    const ini = tr.length ? tr[0].a : 0, fin = tr.length ? tr[tr.length - 1].b : 0;
    res.viandas = tr.length ? {
      v8: 1,
      v10: res.total >= 10 - 1e-9 ? 1 : 0,
      desayuno: ini <= 7 ? 1 : 0,
      merienda: ini <= 18 && fin > 18 + 1e-9 ? 1 : 0,
      v22: fin >= 22 ? 1 : 0
    } : { v8: 0, v10: 0, desayuno: 0, merienda: 0, v22: 0 };
    res.alojamiento = dia.alojamiento || 'casa';
    return res;
  }

  // Valor hora con los 4 ítems fijos
  const valorHora = s => (s.basico + (s.antiguedad || 0) + (s.pazSocial || 0) + (s.adicionalCampo || 0)) / 180;

  // Liquidación estimada de un mes a partir de los días ya clasificados
  // sueldo = { basico, antiguedad, pazSocial, adicionalCampo, viandas:{v8,v10,desayuno,merienda,v22}, bonos:[montos], presentismo:0.06 }
  function liquidar(dias, sueldo) {
    const vh = valorHora(sueldo);
    const L = { valorHora: r2(vh), horas: { normales: 0, e50: 0, e50n: 0, e100: 0, e100n: 0, viaje: 0 }, montos: {}, viandas: { v8: 0, v10: 0, desayuno: 0, merienda: 0, v22: 0 }, desarraigo: { dias10: 0, dias20: 0, monto: 0 } };
    for (const d of dias) {
      ['normales', 'e50', 'e50n', 'e100', 'e100n', 'viaje'].forEach(k => L.horas[k] += d[k] || 0);
      Object.keys(L.viandas).forEach(k => L.viandas[k] += (d.viandas && d.viandas[k]) || 0);
      const pct = d.alojamiento === 'trailer' ? 0.2 : d.alojamiento === 'hotel' ? 0.1 : 0;
      if (pct) {
        const extras = (d.e50 * COEF.e50 + d.e50n * COEF.e50n + d.e100 * COEF.e100 + d.e100n * COEF.e100n) * vh;
        L.desarraigo.monto += extras * pct + vh * (pct === 0.2 ? 1.2 : 0.6);
        L.desarraigo[pct === 0.2 ? 'dias20' : 'dias10']++;
      }
    }
    const H = L.horas, M = L.montos;
    M.basico = sueldo.basico; M.antiguedad = sueldo.antiguedad || 0; M.pazSocial = sueldo.pazSocial || 0; M.adicionalCampo = sueldo.adicionalCampo || 0;
    M.e50 = H.e50 * vh * COEF.e50; M.e50n = H.e50n * vh * COEF.e50n; M.e100 = H.e100 * vh * COEF.e100; M.e100n = H.e100n * vh * COEF.e100n;
    M.desarraigo = L.desarraigo.monto;
    M.bonos = (sueldo.bonos || []).reduce((s, b) => s + b, 0);
    const remSinPres = Object.values(M).reduce((s, v) => s + v, 0);
    M.presentismo = remSinPres * (sueldo.presentismo == null ? 0.06 : sueldo.presentismo);
    const V = sueldo.viandas || {};
    L.noRemunerativo = Object.keys(L.viandas).reduce((s, k) => s + L.viandas[k] * (V[k] || 0), 0);
    Object.keys(M).forEach(k => M[k] = r2(M[k]));
    L.remunerativo = r2(Object.values(M).reduce((s, v) => s + v, 0));
    L.bruto = r2(L.remunerativo + L.noRemunerativo);
    L.desarraigo.monto = r2(L.desarraigo.monto);
    return L;
  }

  // Diagrama rotativo. Historial: [{ desde:'YYYY-MM-DD', bloques:[{tipo:'trabajo'|'franco', dias:14, turno:'dia'|'noche'|'base'}] }].
  // Rige el más nuevo que ya empezó: un cambio nunca toca los días anteriores a su "desde". (Acepta también el formato viejo tipo:'dia'|'noche'.)
  function tipoDelDia(fecha, historial) {
    const vig = (historial || []).filter(v => v.desde <= fecha).sort((a, b) => a.desde < b.desde ? 1 : -1)[0];
    if (!vig || !vig.bloques || !vig.bloques.length) return null;
    const ciclo = vig.bloques.reduce((s, b) => s + b.dias, 0);
    const dif = Math.round((new Date(fecha + 'T12:00:00') - new Date(vig.desde + 'T12:00:00')) / 864e5);
    let o = ((dif % ciclo) + ciclo) % ciclo;
    for (const b of vig.bloques) {
      if (o < b.dias) {
        const franco = b.tipo === 'franco';
        const turno = franco ? null : (b.turno || (['dia', 'noche', 'base'].indexOf(b.tipo) >= 0 ? b.tipo : 'dia'));
        return { tipo: franco ? 'franco' : 'trabajo', turno: turno, diaDelBloque: o + 1, largo: b.dias, primero: o === 0, ultimo: o === b.dias - 1 };
      }
      o -= b.dias;
    }
    return null;
  }

  // Qué clase de día le corresponde a una fecha (la app la propone; el usuario la puede cambiar).
  function claseSugerida(fecha, historial, feriados) {
    const t = tipoDelDia(fecha, historial);
    const fer = (feriados || []).some(f => (f.fecha || f) === fecha);
    if (!t) return { clase: fer ? 'feriado' : 'normal', turno: 'dia', franco: false, feriado: fer };
    if (t.tipo === 'franco') return { clase: 'franco_trabajado', turno: 'dia', franco: true, feriado: fer };
    return { clase: t.primero ? 'subida' : fer ? 'feriado' : t.ultimo ? 'bajada' : t.turno === 'base' ? 'normal' : 'pozo', turno: t.turno, franco: false, feriado: fer, primero: t.primero, ultimo: t.ultimo };
  }

  // Clase con la que se liquida un día cargado: una subida en día de franco va al 100% (franco trabajado);
  // una subida en día de trabajo es un día normal (o feriado, si lo es).
  function claseEfectiva(fecha, clase, historial, feriados) {
    const fer = (feriados || []).some(f => (f.fecha || f) === fecha);
    if (clase === 'pozo') clase = 'normal';               // pozo y base se liquidan igual: día normal
    if (clase !== 'subida' && clase !== 'bajada') return clase === 'normal' && fer ? 'feriado' : clase;
    const t = tipoDelDia(fecha, historial || []);
    if (t && t.tipo === 'franco') return 'franco_trabajado';
    return fer ? 'feriado' : 'normal';
  }

  // ---------- configuración por periodo ----------
  const vigente = (filas, periodo, filtro) => filas.filter(x => x.desde <= periodo && (!filtro || filtro(x))).sort((a, b) => a.desde < b.desde ? 1 : -1)[0];

  // Arma el "sueldo" de un mes: básico de la escala (o el último cargado) más las paritarias posteriores a esa escala.
  // Las remunerativas suman al básico; las no remunerativas se pagan aparte hasta el mes en que pasan al básico.
  // cfg = respuesta de config_() del servidor; perfil = { antiguedadAnios, bonos:[{mes,tipo,cantidad}] }
  /** Años de antigüedad cumplidos al último día del mes trabajado. ingreso = 'AAAA-MM-DD'. */
  function aniosCumplidos(ingreso, periodo) {
    const [iy, im, id] = String(ingreso).split('-').map(Number); if (!iy) return 0;
    const [py, pm] = periodo.split('-').map(Number), ult = new Date(py, pm, 0).getDate();
    let a = py - iy; if (pm < im || (pm === im && ult < id)) a--;
    return Math.max(0, a);
  }
  /** Bono que define cada usuario: valor fijo por unidad, o por tramos según un promedio (ej.: horas de bombeo de 12 a 13,99 → $ por hora). */
  function valorBono(def, x) {
    if (!def) return 0;
    const tr = (def.tramos || []).filter(t => t && t.valor > 0).sort((a, b) => a.desde - b.desde);
    if (!tr.length) return Number(def.valor) || 0;
    if (x < tr[0].desde) return 0;
    const t = tr.find(t => x >= t.desde && (t.hasta == null || t.hasta === '' || x <= t.hasta)) || tr.filter(t => x >= t.desde).slice(-1)[0];
    return t ? t.valor : 0;
  }
  // Base imponible máxima para jubilación, PAMI y obra social (valores oficiales de ANSES, ley 24.241 art. 9), por mes del recibo.
  // De un mes que no está se usa lo que cargó el administrador después del último, o si no el último conocido.
  const TOPES = { '2025-12': 3731212, '2026-02': 3932339, '2026-03': 4045590, '2026-04': 4162913, '2026-05': 4303619, '2026-06': 4414652, '2026-07': 4509567, '2026-08': 4594798, '2026-09': 4691748, '2026-10': 4769631, '2026-11': 4861685, '2026-12': 4967184 };
  function topeDe(periodo, cargado, desde) {
    const ms = Object.keys(TOPES).sort(), ult = ms[ms.length - 1], m = ms.filter(x => x <= periodo).pop();
    if (!m || (periodo > ult && cargado > 0 && desde > ult)) return cargado || 0;
    return TOPES[m];
  }
  function sueldoDe(periodo, categoria, cfg, perfil) {
    cfg = cfg || {}; perfil = perfil || {};
    const esc = vigente(cfg.escala || [], periodo, x => x.cat === categoria);
    const val = {}, valDesde = {};
    Object.keys(cfg.claves || {}).forEach(k => { const v = vigente(cfg.valores || [], periodo, x => x.clave === k); val[k] = v ? v.valor : ((cfg.defecto || {})[k] || 0); valDesde[k] = v ? v.desde : ''; });
    if (val.presentismo === 0 && !(cfg.valores || []).some(x => x.clave === 'presentismo')) val.presentismo = 0.06;
    const base = esc ? esc.basico : 0, desdeEsc = esc ? esc.desde : '0000-00';
    let pctRem = 0, noRem = 0, fPar = 1, nrLiq = 0, nrEf = 0;
    (cfg.paritarias || []).forEach(p => {
      if (p.grupo) return;
      if (!(p.mes > desdeEsc && p.mes <= periodo)) return;
      if (p.remunerativo || (p.pasaAlBasico && p.pasaAlBasico <= periodo)) pctRem += p.pct; else noRem += base * p.pct / 100;
    });
    // Paritarias con tramos (mismo "grupo"): los % remunerativos se cuentan sobre la base de antes de la paritaria (6 % + 4 % = 10 %, no 10,24 %).
    // Si la escala ya trae un tramo, solo se suma lo que falta desde esa escala. Los no remunerativos se pagan como "suma no rem." sobre el
    // remunerativo del mes (y sobre las viandas) desde su mes hasta el mes en que pasan al básico (ese tramo se carga aparte como remunerativo).
    const grupos = {};
    // factor de las paritarias por tramos desde un mes: un valor cargado en un mes ya trae los tramos de hasta ese mes (no se suben dos veces)
    let fParDe = () => 1;
    (cfg.paritarias || []).filter(p => p.grupo).forEach(p => (grupos[p.grupo] = grupos[p.grupo] || []).push(p));
    Object.values(grupos).forEach(ps => {
      const remA = m => ps.filter(p => p.remunerativo && p.mes <= m).reduce((t, p) => t + p.pct, 0);
      fPar *= (1 + remA(periodo) / 100) / (1 + remA(desdeEsc) / 100);
      const ant = fParDe; fParDe = d => ant(d) * (1 + remA(periodo) / 100) / (1 + remA(d) / 100);
      // el acta fija la suma no rem. sobre la escala de antes de la paritaria (ej. 4 % de abril): sobre el sueldo del mes, que ya trae
      // los tramos remunerativos (6 % de julio), se paga 4 % ÷ 1,06 = 3,77 %.
      // El recibo usa ese % redondeado a dos decimales (3,77 %; 2,73 %).
      const fBase = 1 + remA(periodo) / 100;
      ps.forEach(p => { if (!p.remunerativo && p.mes <= periodo && !(p.pasaAlBasico && p.pasaAlBasico <= periodo)) { nrLiq += p.pct; nrEf += p.pct / fBase; } });
    });
    // aumentos propios que carga cada usuario: { pct, desde, hasta, rem, pasaAlBasico, items:['basico','adicionales','viandas'] }
    let fBas = 1, fAdi = 1, fVia = 1, nrPct = { basico: 0, adicionales: 0 };
    (perfil.aumentos || []).forEach(a => {
      const pct = Number(a.pct) || 0, it = a.items || ['basico'];
      if (!pct || !a.desde || a.desde > periodo) return;
      const remAhora = a.rem || (a.pasaAlBasico && a.hasta && periodo > a.hasta);
      if (remAhora) { if (it.indexOf('basico') >= 0) fBas *= 1 + pct / 100; if (it.indexOf('adicionales') >= 0) fAdi *= 1 + pct / 100; }
      else if (!a.hasta || periodo <= a.hasta) { if (it.indexOf('basico') >= 0) nrPct.basico += pct; if (it.indexOf('adicionales') >= 0) nrPct.adicionales += pct; }
      if (it.indexOf('viandas') >= 0 && (remAhora || !a.hasta || periodo <= a.hasta)) fVia *= 1 + pct / 100;
    });
    const basico = r2(base * (1 + pctRem / 100) * fBas * fPar);
    const anios = perfil.ingreso ? aniosCumplidos(perfil.ingreso, periodo) : (Number(perfil.antiguedadAnios) || 0);
    const antiguedad = r2(basico * (val.antiguedadPct || 0) / 100 * anios);
    const bonos = (perfil.bonos || []).filter(b => b.mes === periodo).map(b => {
      if (/^u:/.test(b.tipo || '')) { const def = (perfil.misBonos || []).find(x => 'u:' + x.id === b.tipo); return r2(b.cantidad * valorBono(def, b.promedio != null && b.promedio !== '' ? Number(b.promedio) : b.cantidad) || 0); }
      return r2(b.cantidad * (b.tipo === 'productividad' ? (val['bonoProd_' + categoria] || val.bonoProductividad) : val.bonoDesmontaje) || 0);
    });
    const fK = k => fParDe(valDesde[k] > desdeEsc ? valDesde[k] : desdeEsc);
    const pazSocial = r2((val.pazSocial || 0) * fAdi * fK('pazSocial')), adicionalCampo = r2((val.adicionalCampo || 0) * fAdi * fK('adicionalCampo'));
    const asigVda = r2((val.asigVdaCompFija || 0) * fK('asigVdaCompFija')), asigVM = r2((val.asigVacaMuerta || 0) * fK('asigVacaMuerta'));
    noRem += basico * nrPct.basico / 100 + (pazSocial + adicionalCampo) * nrPct.adicionales / 100;
    return {
      periodo, categoria, sinEscala: !esc, basico, antiguedad, pazSocial, adicionalCampo,
      presentismo: val.presentismo == null ? 0.06 : val.presentismo,
      viandas: { v8: r2((val.v8 || 0) * fVia * fK('v8')), v10: r2((val.v10 || 0) * fVia * fK('v10')), desayuno: r2((val.desayuno || 0) * fVia * fK('desayuno')), merienda: r2((val.merienda || 0) * fVia * fK('merienda')), v22: r2((val.v22 || 0) * fVia * fK('v22')) },
      noRemFijos: r2(asigVda + asigVM + noRem), paritariaNoRem: r2(noRem), paritariaNoRemPct: nrLiq, paritariaNoRemEf: r2(nrEf), asigVdaCompFija: asigVda, bonos,
      asigVacaMuerta: asigVM, topePrevisional: topeDe(periodo, val.topePrevisional, valDesde.topePrevisional),
      pctSindical: val.pctSindical == null ? 2 : val.pctSindical, pctSolidario: val.pctSolidario == null ? 2 : val.pctSolidario, pctMutual: val.pctMutual == null ? 3.8 : val.pctMutual
    };
  }

  // ---------- el mes completo ----------
  // registros = días como los guarda el servidor: { fecha, turno, clase, alojamiento, tramos:[{desde,hasta,tipo}] }.
  // Un turno que pasa la medianoche reparte sus horas en el día siguiente. Devuelve los días del mes clasificados y la liquidación.
  // Descuentos del recibo. Jubilación 11%, Ley 19032 3% y obra social 3% (incluye ANSSAL 0,45%) van sobre el remunerativo con tope;
  // cuota sindical y aporte solidario sobre remunerativo + asignación Vaca Muerta. La mutual es el 3% de remunerativo + Vaca Muerta + viandas +
  // sumas no remunerativas del acta (no entran la asig. vianda comp. fija ni la asignación vianda): da justo en todos los recibos. Ganancias no se estima.
  function descuentos(liq, s) {
    const rem = liq.remunerativo, tope = s.topePrevisional > 0 ? Math.min(rem, s.topePrevisional) : rem, sind = rem + (s.asigVacaMuerta || 0);
    // la obra social también va sobre la asignación Vaca Muerta, hasta llegar al mismo tope
    const os = s.topePrevisional > 0 ? Math.min(sind, s.topePrevisional) : sind;
    // 3,8 era el valor aproximado de antes (solo sobre el remunerativo): si quedó guardado, se usa el 3% con la base completa
    const pMut = s.pctMutual == null || s.pctMutual === 3.8 ? 3 : s.pctMutual;
    const it = [
      { k: 'jubilacion', nombre: 'Jubilación', base: tope, pct: 11 },
      { k: 'ley19032', nombre: 'Ley 19032 (PAMI)', base: tope, pct: 3 },
      { k: 'obraSocial', nombre: 'Obra social', base: os, pct: 2.55 },
      { k: 'anssal', nombre: 'ANSSAL', base: os, pct: 0.45 },
      { k: 'sindical', nombre: 'Cuota sindical', base: sind, pct: s.pctSindical == null ? 2 : s.pctSindical },
      { k: 'solidario', nombre: 'Aporte solidario', base: sind, pct: s.pctSolidario == null ? 2 : s.pctSolidario },
      { k: 'mutual', nombre: 'Cuota mutual', base: sind + (liq.baseMutualNR || 0), pct: pMut }
    ].map(x => Object.assign(x, { base: r2(x.base), monto: r2(x.base * x.pct / 100) })).filter(x => x.pct > 0);
    return { items: it, total: r2(it.reduce((a, x) => a + x.monto, 0)), conTope: s.topePrevisional > 0 && rem > s.topePrevisional };
  }
  /** Días que entran en la liquidación de "periodo": el mes calendario, o del día "corte" del mes anterior al día anterior de este (corte 16 = del 16 al 15). */
  function rangoPeriodo(periodo, corte) {
    const [y, m] = periodo.split('-').map(Number), p2 = n => String(n).padStart(2, '0');
    corte = Math.min(28, Math.max(1, Math.round(Number(corte) || 1)));
    if (corte === 1) return { desde: periodo + '-01', hasta: periodo + '-' + p2(new Date(y, m, 0).getDate()) };
    const ant = new Date(y, m - 2, 1);
    return { desde: ant.getFullYear() + '-' + p2(ant.getMonth() + 1) + '-' + p2(corte), hasta: periodo + '-' + p2(corte - 1) };
  }
  function calcularMes(periodo, registros, sueldo, feriados, historial, corte) {
    const rg = rangoPeriodo(periodo, corte);
    const fer = new Set((feriados || []).map(f => f.fecha || f));
    const porDia = {};
    (registros || []).forEach(r => {
      const partes = partirTramos(r.fecha, r.tramos || []);
      Object.keys(partes).forEach(f => {
        const d = porDia[f] = porDia[f] || { fecha: f, tramos: [], turno: r.turno, clase: r.clase, alojamiento: r.alojamiento, origen: r.fecha };
        partes[f].forEach(t => d.tramos.push(t));
        if (f === r.fecha) { d.turno = r.turno; d.clase = r.clase; d.alojamiento = r.alojamiento; d.origen = r.fecha; }
      });
    });
    const dias = Object.keys(porDia).filter(f => f >= rg.desde && f <= rg.hasta).sort().map(f => {
      const d = porDia[f];
      let clase = d.clase || 'normal';
      if (d.origen !== f && (clase === 'subida' || clase === 'bajada' || clase === 'pozo')) clase = 'normal';   // la parte de después de las 24 ya no es día de subida
      clase = claseEfectiva(f, clase, historial, feriados);
      const c = clasificarDia({ tramos: d.tramos, turno: d.turno, clase, alojamiento: d.alojamiento });
      c.fecha = f; c.clase = clase; c.turno = d.turno;
      return c;
    });
    // con licencia por enfermedad o accidente se pierde el presentismo (así figura en el recibo; con mudanza u otras se mantiene)
    const licPierde = (registros || []).some(r => r.clase === 'licencia' && r.fecha >= rg.desde && r.fecha <= rg.hasta && /enfermedad|accidente/i.test(r.lugar || 'Enfermedad'));
    if (licPierde) sueldo = Object.assign({}, sueldo, { presentismo: 0 });
    // descansos de 7 h o menos (más de 2 h entre un horario y el siguiente): se pagan al 50% (nocturnas si caen de 21 a 6)
    // cada hora se paga según el día en que cae: la parte que cae en un feriado va al 100% (contrastado con el recibo de diciembre de 2026)
    // si lo que sigue es un franco trabajado, o un feriado y el descanso terminó antes de que empiece, no se paga aparte
    const cien = f => dias.some(d => d.fecha === f && (d.clase === 'feriado' || d.clase === 'franco_trabajado'));
    // tampoco el que viene después de un franco trabajado: ese día ya se pagó entero al 100% y el siguiente arranca como un día normal
    const francoTrab = f => dias.some(d => d.fecha === f && d.clase === 'franco_trabajado');
    const dc = descansosCortos(registros || [], rg.desde, rg.hasta, null, null, (sigue, antes, cruza) => (cien(sigue) && !(cruza && !francoTrab(sigue))) || francoTrab(antes));
    const dcT = { e50: 0, e50n: 0, e100: 0, e100n: 0 };
    dc.huecos.forEach(x => {
      let c = dias.find(d => d.fecha === x.fecha);
      if (!c) return;
      const k = c.clase === 'feriado' ? 'e100' : 'e50';
      c[k] = r2(c[k] + x.horas - x.noct); c[k + 'n'] = r2(c[k + 'n'] + x.noct); c.descanso50 = r2((c.descanso50 || 0) + x.horas);
      dcT[k] = r2(dcT[k] + x.horas - x.noct); dcT[k + 'n'] = r2(dcT[k + 'n'] + x.noct);
    });
    // sin descanso suficiente, las horas del horario normal también se pagan al 50% (ver sinDescanso)
    const sd = { total: 0, e50: 0, e50n: 0, lista: [] };
    sinDescanso(registros || [], dc.huecos, dias, rg.desde).forEach(x => {
      const c = dias.find(d => d.fecha === x.fecha); if (!c || !(c.normales > 0)) return;
      const n = r2(x.dia + x.noct); c.normales = r2(c.normales - n); c.normN = r2(Math.max(0, (c.normN || 0) - x.noct)); c.sinDesc = n; c.e50 = r2(c.e50 + x.dia); c.e50n = r2(c.e50n + x.noct);
      sd.total = r2(sd.total + n); sd.e50 = r2(sd.e50 + x.dia); sd.e50n = r2(sd.e50n + x.noct); sd.lista.push({ fecha: x.fecha, horas: n });
    });
    const liq = liquidar(dias, sueldo);
    liq.sinDescanso = sd;
    liq.descansoCorto = Object.assign({ total: dc.total, lista: dc.lista }, dcT);
    if (licPierde) liq.presentismoPerdido = true;
    // días de licencia (enfermedad, accidente, mudanza…): se descuenta el día del sueldo fijo (fijo ÷ 30) y se paga el promedio diario
    // (como en el recibo: "Días enfermedad" / "Lic. por …" y "Días no trabajados p/lic.")
    const lic = (registros || []).filter(r => r.clase === 'licencia' && r.fecha >= rg.desde && r.fecha <= rg.hasta);
    if (lic.length) {
      const fijoDia = (sueldo.basico + (sueldo.antiguedad || 0) + (sueldo.pazSocial || 0) + (sueldo.adicionalCampo || 0)) / 30;
      const pagoDia = sueldo.valorDiaLicencia > 0 ? sueldo.valorDiaLicencia : fijoDia;
      liq.licencia = { dias: lic.length, valorDia: r2(pagoDia), fijoDia: r2(fijoDia), pago: r2(lic.length * pagoDia), descuento: r2(-lic.length * fijoDia) };
      liq.montos.licencia = liq.licencia.pago; liq.montos.diasNoTrabLic = liq.licencia.descuento;
      liq.remunerativo = r2(liq.remunerativo + liq.licencia.pago + liq.licencia.descuento);
    }
    // la licencia (lo que se paga menos los días no trabajados) también suma presentismo, si no se perdió
    if (liq.licencia && !licPierde) {
      const p = r2((liq.licencia.pago + liq.licencia.descuento) * (sueldo.presentismo == null ? 0.06 : sueldo.presentismo));
      liq.montos.presentismo = r2(liq.montos.presentismo + p); liq.remunerativo = r2(liq.remunerativo + p);
    }
    // complemento de presentismo trimestral: lo decide quien llama (necesita ver los tres meses). No suma presentismo sobre sí mismo
    if (sueldo.complPresTrim > 0) { liq.montos.complPres = r2(sueldo.complPresTrim); liq.remunerativo = r2(liq.remunerativo + liq.montos.complPres); }
    const viandasMes = liq.noRemunerativo;
    liq.noRemunerativo = r2(liq.noRemunerativo + (sueldo.noRemFijos || 0));
    // suma no remunerativa de la paritaria (como "SNR Acta" del recibo): % del remunerativo sin bonos más la asignación Vaca Muerta, y % de las viandas
    if (sueldo.paritariaNoRemPct) {
      const pct = (sueldo.paritariaNoRemEf != null ? sueldo.paritariaNoRemEf : sueldo.paritariaNoRemPct) / 100, viandas = liq.noRemunerativo - (sueldo.noRemFijos || 0) + (sueldo.asigVdaCompFija || 0);
      // hasta el recibo de marzo de 2026 (acta anterior) la asignación Vaca Muerta no entraba en la cuenta
      const vm = sueldo.periodo && sueldo.periodo < '2026-04' ? 0 : (sueldo.asigVacaMuerta || 0);
      liq.snr = { pct: sueldo.paritariaNoRemPct, rem: r2((liq.remunerativo - (liq.montos.bonos || 0) + vm) * pct), viandas: r2(viandas * pct) };
      liq.noRemunerativo = r2(liq.noRemunerativo + liq.snr.rem + liq.snr.viandas);
    }
    liq.bruto = r2(liq.remunerativo + liq.noRemunerativo);
    liq.baseMutualNR = r2(viandasMes + (liq.snr ? liq.snr.rem + liq.snr.viandas : 0));
    liq.descuentos = descuentos(liq, sueldo);
    liq.neto = r2(liq.bruto - liq.descuentos.total);
    liq.nocturnas = r2(liq.horas.e50n + liq.horas.e100n);
    liq.diasTrabajados = dias.length;
    liq.rango = rg;
    return { dias, liquidacion: liq };
  }

  /** Tramos trabajados en horas corridas desde el día "desde" (0 = las 00:00 de ese día), en orden. */
  function corridos(registros, desde, hasta) {
    const dia0 = new Date(desde + 'T12:00:00'), idx = f => Math.round((new Date(f + 'T12:00:00') - dia0) / 864e5), seg = [];
    registros.filter(r => (!hasta || r.fecha <= hasta) && (r.tramos || []).length).sort((x, y) => x.fecha.localeCompare(y.fecha)).forEach(r => {
      let off = 0, fin = -1;
      for (const t of r.tramos) {
        let a = h(t.desde) + off; if (a < fin - 1e-9) { off += 24; a += 24; }
        let b = h(t.hasta) + off; if (b <= a) b += 24; fin = b;
        if (t.tipo !== 'descanso') seg.push({ a: a + idx(r.fecha) * 24, b: b + idx(r.fecha) * 24, tipo: t.tipo });
      }
    });
    return seg.sort((x, y) => x.a - y.a);
  }
  /** Horas del horario normal que se pagan como extra por falta de descanso (regla contrastada con los recibos de 2026):
      - si se sigue trabajando sin un descanso en el medio, normales son solo las primeras 8 h de esa corrida (al otro día ya no hay);
      - si la corrida empieza después de un descanso corto (el que ya se paga al 50%), no tiene horas normales.
      Devuelve [{ fecha, dia, noct }]. dias = los días del mes ya clasificados (de ahí salen el turno y la clase). */
  function sinDescanso(registros, huecos, dias, desde) {
    if (!dias.length) return [];
    const dia0 = new Date(desde + 'T12:00:00');
    const fechaDe = k => { const d = new Date(dia0); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
    const info = {}, turnos = {}; dias.forEach(d => { info[d.fecha] = d; }); registros.forEach(r => { turnos[r.fecha] = r; });
    const cortos = huecos.map(x => x.corte), sale = {}, normN = {};
    let cuota = 8, fin = null;
    corridos(registros, desde).forEach(s => {
      if (fin == null || s.a - fin > 2 + 1e-9 || cortos.some(x => Math.abs(x - s.a) < 1e-6)) cuota = cortos.some(x => Math.abs(x - s.a) < 1e-6) ? 0 : 8;
      fin = fin == null ? s.b : Math.max(fin, s.b);
      if (s.tipo !== 'trabajo') return;
      for (let x = s.a; x < s.b - 1e-9; x += 0.25) {
        const k = Math.floor(x / 24 + 1e-9), f = fechaDe(k), p = x - k * 24, d = info[f] || turnos[f] || {};
        if (d.clase === 'feriado' || d.clase === 'franco_trabajado') continue;
        const w = VENTANAS[d.turno] || VENTANAS.dia; if (!w.some(([c, e]) => p >= c - 1e-9 && p + 0.25 <= e + 1e-9)) continue;
        const noct = NOCHE.some(([c, e]) => solapa(p, p + 0.25, c, e) > 0);
        if (cuota > 1e-9) { cuota -= 0.25; if (noct) normN[f] = (normN[f] || 0) + 0.25; continue; }
        if (!info[f]) continue;
        const o = sale[f] = sale[f] || { fecha: f, dia: 0, noct: 0 };
        if (noct) o.noct += 0.25; else o.dia += 0.25;
      }
    });
    // de noche el corrido corta las 8 h normales entre dos días: el día que se trabajó de corrido va entero al 50% y las que quedan
    // normales son las del último, que es cuando descansó. Son las mismas horas en total, solo cambia en qué día figuran.
    const sig = f => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
    Object.keys(sale).sort().forEach(f => {
      let g = f; while (sale[sig(g)]) g = sig(g);
      if (g === f || !normN[f] || (info[f] || {}).alojamiento !== (info[g] || {}).alojamiento) return;
      const n = Math.min(normN[f], sale[g].noct); sale[f].noct += n; sale[g].noct -= n; normN[f] -= n;
    });
    return Object.keys(sale).sort().map(f => sale[f]).filter(x => x.dia + x.noct > 1e-9);
  }

  /** Descansos cortos entre turnos: los huecos de más de 2 h y hasta 7 h entre el fin de un horario y el comienzo del siguiente (aunque sea de otro día). */
  function descansosCortos(registros, desde, hasta, max, min, noSePaga) {
    max = max == null ? 7 : max; min = min == null ? 2 : min;
    const dia0 = new Date(desde + 'T12:00:00');
    const idx = f => Math.round((new Date(f + 'T12:00:00') - dia0) / 864e5);
    const seg = [], previo = new Date(dia0); previo.setDate(previo.getDate() - 1);   // el día anterior también: el descanso puede venir de ahí
    registros.filter(r => r.fecha >= previo.toISOString().slice(0, 10) && r.fecha <= hasta && (r.tramos || []).length).sort((x, y) => x.fecha.localeCompare(y.fecha)).forEach(r => {
      let off = 0, fin = -1;
      for (const t of r.tramos) {
        let a = h(t.desde) + off; if (a < fin - 1e-9) { off += 24; a += 24; }
        let b = h(t.hasta) + off; if (b <= a) b += 24; fin = b;
        if (t.tipo !== 'descanso') seg.push({ a: a + idx(r.fecha) * 24, b: b + idx(r.fecha) * 24, fecha: r.fecha });
      }
    });
    seg.sort((x, y) => x.a - y.a);
    // un hueco cuenta si dura más de `min` y hasta `max` horas (uno más largo es un descanso normal);
    // un día entra solo si la suma de los huecos que empiezan ahí no pasa de `max` horas; después cada hora va al día en que cae
    // (22:00 a 05:00 = 2 h de un día y 5 h del siguiente)
    const fechaDe = k => { const d = new Date(dia0); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
    // nocturnas del hueco: las que caen de 21 a 6
    const noct = (a, b) => { let n = 0; for (let k = Math.floor(a / 24); k * 24 < b; k++) NOCHE.forEach(([c, d]) => n += solapa(a, b, k * 24 + c, k * 24 + d)); return n; };
    const porDia = {}, huecos = [];
    let fin = seg.length ? seg[0].b : 0;
    for (let i = 1; i < seg.length; i++) {
      const g = seg[i].a - fin;
      // un corte de 2 h justas de día es el almuerzo; de noche (21 a 6) es un descanso corto
      const corte = g > min + 1e-9 || (g >= min - 1e-9 && noct(fin, seg[i].a) >= g - 1e-9);
      if (corte && g <= max + 1e-9 && !(noSePaga && noSePaga(fechaDe(Math.floor(seg[i].a / 24 + 1e-9)), fechaDe(Math.floor((fin - 1e-6) / 24)), Math.floor(fin / 24 + 1e-9) < Math.floor(seg[i].a / 24 + 1e-9) && seg[i].a % 24 > 1e-9))) { const f = fechaDe(Math.floor(fin / 24 + 1e-9)); porDia[f] = (porDia[f] || 0) + g; huecos.push({ fecha: f, a: fin, b: seg[i].a }); }
      fin = Math.max(fin, seg[i].b);
    }
    const det = [], suma = {};
    huecos.filter(x => porDia[x.fecha] <= max + 1e-9).forEach(x => {
      for (let k = Math.floor(x.a / 24 + 1e-9); k * 24 < x.b - 1e-9; k++) {
        const a = Math.max(x.a, k * 24), b = Math.min(x.b, k * 24 + 24), f = fechaDe(k);
        if (f < desde || f > hasta) continue;
        suma[f] = (suma[f] || 0) + b - a;
        det.push({ fecha: f, horas: r2(b - a), noct: r2(noct(a, b)), sigue: fechaDe(Math.floor(x.b / 24 + 1e-9)), a, b, corte: x.b });
      }
    });
    const lista = Object.keys(suma).sort().map(f => ({ fecha: f, horas: r2(suma[f]) }));
    return { lista, total: r2(lista.reduce((s, x) => s + x.horas, 0)), huecos: det };
  }
  const API = { sinDescanso, topeDe, descansosCortos, valorBono, rangoPeriodo, aniosCumplidos, descuentos, partirTramos, clasificarDia, valorHora, liquidar, tipoDelDia, claseSugerida, claseEfectiva, sueldoDe, calcularMes, COEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.SSMotor = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
