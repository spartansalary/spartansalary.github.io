/* Spartan Salary · bonos según tus recibos: con la tabla de cada bono (Mi perfil → Mis bonos) deduce de qué tramo y cuántas unidades
   salió lo que pagó cada recibo, y completa los bonos de esos meses.
   Las tablas pueden llegar en un enlace privado: #bonos?d=<base64url de [misBonos]>. Lo que va después de # no llega a ningún servidor. */
(function () {
  const { esc, nombreMes, fmtPesos } = SS;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const esMontaje = t => /MONTAJE/.test(norm(t));
  /** Un montaje que se paga por día según cuánto duró: tramos = días de duración. */
  SS.montajePorDias = b => !!b && esMontaje(b.nombre) && !!(b.tramos && b.tramos.length);
  const pl = (n, u) => SS.fmtN(n) + ' ' + (n === 1 ? u : u + 's');
  SS.duracion = t => t.hasta === '' || t.hasta == null ? 'más de ' + pl(t.desde - 1, 'día') : t.desde === t.hasta ? pl(t.desde, 'día') : t.desde <= 1 ? pl(t.hasta, 'día') + ' o menos' : SS.fmtN(t.desde) + ' a ' + pl(t.hasta, 'día');
  const r2 = n => Math.round(n * 100) / 100;

  /** Renglones de bonos de un recibo guardado (sin la paz social, que es fija). */
  SS.bonosDelRecibo = d => ((d && d.conceptos) || []).filter(c => c.g !== 'desc' && c.g !== 'tot' && c.monto > 0 && /\bBONO\b/.test(norm(c.nombre)) && !/PAZ\s*SOCIAL/.test(norm(c.nombre)));

  /** Tramos y valores que explican un importe. Con la cantidad del recibo, tiene que dar cantidad × valor
      (la tabla viene redondeada al peso, así que se acepta hasta $ 0,60 por hora). Sin la cantidad,
      importe ÷ valor tiene que dar un número con un solo decimal (o entero, si el bono es de valor fijo). */
  SS.deducirBono = (c, defs) => {
    const out = [];
    defs.filter(b => esMontaje(b.nombre) === esMontaje(c.nombre)).forEach(b => {
      if (SS.montajePorDias(b)) {
        b.tramos.forEach(t => { const n = c.cantidad > 0 ? c.cantidad : Math.round(c.monto / t.valor), dif = Math.abs(c.monto - n * t.valor); if (n > 0 && dif <= 0.6) out.push({ def: b, tramo: t, cantidad: n, dif }); });
        return;
      }
      const tabla = b.tramos && b.tramos.length, et = SS.bonoPorEtapa(b);
      (tabla ? b.tramos : [{ valor: b.valor }]).forEach(t => {
        if (!(t.valor > 0)) return;
        const paso = tabla ? 10 : et ? 2 : 1, n = Math.round(c.monto / t.valor * paso) / paso;
        // en un bono fijo la cantidad del recibo puede venir en 1 aunque se pague medio o doble: manda el importe
        const cant = tabla && c.cantidad > 0 ? c.cantidad : n, dif = Math.abs(c.monto - cant * t.valor);
        // el promedio por día no puede ser mayor que el total del mes: 6 h no entran en el tramo de 20
        if (cant > 0 && !(tabla && cant < t.desde) && dif <= (tabla && c.cantidad > 0 ? Math.max(2, cant * 0.6) : 0.6)) out.push({ def: b, tramo: tabla ? t : null, cantidad: cant, dif });
      });
    });
    // la escala por días que duró el montaje explica mejor que un valor suelto; sin la cantidad, se toma la de menos días pagados
    return out.sort((a, b) => (SS.montajePorDias(b.def) - SS.montajePorDias(a.def)) || (SS.montajePorDias(a.def) ? a.cantidad - b.cantidad : a.dif - b.dif));
  };

  const tasa = b => /mitad/i.test(b.como || '') ? 2 : 1;   // si el turno cobra la mitad, se bombeó el doble de lo que se paga
  const nivel = (def, prom) => (def.tramos || []).filter(t => t.valor > 0 && prom >= t.desde).sort((a, b) => b.desde - a.desde)[0];
  const techo = (def, t) => { const s = (def.tramos || []).filter(x => x.desde > t.desde).sort((a, b) => a.desde - b.desde)[0]; return s ? s.desde - 0.01 : 24; };
  /** La empresa saca el promedio de horas por pozo: en un mes puede haber dos lugares con promedios, tramos y cuadrillas distintas.
      Reparte el importe del recibo entre los lugares: partes = [{ dias, prom, desde, def }], donde prom (horas por día), desde (tramo)
      y def (tabla) vienen solo si la persona los eligió. Busca los tramos con los que el importe sale con los días del calendario
      y los promedios más parejos; si no llega o se pasa, ajusta los días. pref = la tabla con la que cerraron otros recibos. */
  SS.repartirBono = (c, defs, partes, pref) => {
    const tablas = defs.filter(b => b.tramos && b.tramos.length && !esMontaje(b.nombre));
    if (!partes.length || !tablas.length || partes.some(x => !(x.dias > 0) && !(x.prom > 0))) return null;
    let mejor = null;
    (partes.every(x => x.def) ? [null] : tablas).forEach(cuad => {
      const ps = partes.map(x => {
        const def = x.def || cuad, d = (x.dias > 0 ? x.dias : 1) / tasa(def);
        const ts = x.prom > 0 ? [nivel(def, x.prom)].filter(Boolean) : def.tramos.filter(t => t.valor > 0 && (x.desde == null || t.desde === x.desde));
        return { def, ops: ts.map(t => ({ t, w: d * t.valor, lo: x.prom || t.desde, hi: x.prom || techo(def, t) })), d };
      });
      if (ps.some(x => !x.ops.length)) return;
      const probar = ops => {
        const suma = f => ops.reduce((a, o) => a + o.w * f(o), 0), lo = suma(o => o.lo), hi = suma(o => o.hi);
        const k = c.monto < lo ? c.monto / lo : c.monto > hi ? c.monto / hi : 1, meta = c.monto / k;
        let a = 0, b = 24; const en = (o, x) => Math.min(o.hi, Math.max(o.lo, x));
        for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (suma(o => en(o, m)) < meta) a = m; else b = m; }
        const pr = ops.map(o => en(o, b)), hs = pr.reduce((t, x, i) => t + x * ps[i].d * k, 0);
        const libres = pr.filter((_, i) => !(partes[i].prom > 0));   // el promedio que puso la persona no tiene por qué parecerse a los otros
        let costo = Math.abs(Math.log(k)) * 15 + (libres.length ? Math.max(...libres) - Math.min(...libres) : 0) * 0.5 + (cuad && pref && cuad.id !== pref ? 1.5 : 0);
        ops.forEach((o, i) => { if (o.t.hasta > 0) costo += Math.max(0, pr[i] - o.t.hasta - 0.01) / ops.length; });   // casi 24 h por día no es creíble
        if (c.cantidad > 0) costo += Math.abs(hs - c.cantidad) / c.cantidad * 20;
        if (!mejor || costo < mejor.costo - 1e-9) mejor = { costo, k, partes: ops.map((o, i) => ({ def: ps[i].def, tramo: o.t, prom: pr[i], dias: ps[i].d * tasa(ps[i].def) * k, cantidad: Math.round(pr[i] * ps[i].d * k * 1e5) / 1e5 })) };
      };
      if (ps.length <= 4) { const rec = (i, a) => i === ps.length ? probar(a) : ps[i].ops.forEach(o => rec(i + 1, a.concat([o]))); rec(0, []); }
      else for (let n = 0; n < Math.max(...ps.map(x => x.ops.length)); n++) probar(ps.map(x => x.ops[Math.min(n, x.ops.length - 1)]));
    });
    return mejor;
  };
  /** Cuando el recibo trae las horas y ninguna cuadrilla sola da el importe, puede haber dos tandas con cuadrillas o tramos distintos.
      Con las horas y el importe hay una sola forma de repartirlas entre cada par de valores: queda la que cierra al peso, con las
      horas en un decimal, y cuyo promedio por día es creíble con los días del calendario. Mismo formato que repartirBono. */
  SS.dosTandas = (c, defs, partes) => {
    if (!(c.cantidad > 0) || partes.length !== 2 || partes.some(x => !(x.dias > 0))) return null;
    const reales = defs.filter(b => b.tramos && b.tramos.length && !esMontaje(b.nombre) && !estimada(b)), tablas = reales.concat(SS.cuadrillasQueFaltan(reales));
    const ops = partes.map(x => (x.def ? [x.def] : tablas).flatMap(def => (x.prom > 0 ? [nivel(def, x.prom)].filter(Boolean) : def.tramos.filter(t => t.valor > 0 && (x.desde == null || t.desde === x.desde))).map(t => ({ def, t }))));
    let mejor = null;
    ops[0].forEach(a => ops[1].forEach(b => {
      if (a.t.valor === b.t.valor) return;
      const h = Math.round((c.monto - c.cantidad * b.t.valor) / (a.t.valor - b.t.valor) * 10) / 10, hs = [h, r2(c.cantidad - h)];
      if (!(hs[0] > 0 && hs[1] > 0) || Math.abs(hs[0] * a.t.valor + hs[1] * b.t.valor - c.monto) > Math.max(2, c.cantidad * 0.05)) return;
      let costo = 0;
      const rs = [a, b].map((o, i) => {
        const eq = hs[i] * tasa(o.def), cal = eq / partes[i].dias, prom = partes[i].prom || Math.min(techo(o.def, o.t), Math.max(o.t.desde, cal)), dias = eq / prom;
        costo += Math.abs(Math.log(dias / partes[i].dias)); return { def: o.def, tramo: o.t, prom, dias, cantidad: hs[i] };
      });
      if (rs.some((r, i) => Math.abs(r.dias - partes[i].dias) > Math.max(1, partes[i].dias * 0.25))) return;
      if (!mejor || costo < mejor.costo) mejor = { costo, partes: rs, exacto: true };
    }));
    return mejor;
  };
  const diasPozo = mes => (SS.D().dias || []).filter(d => d.fecha.slice(0, 7) === mes && (['pozo', 'subida', 'bajada'].includes(d.clase) || (d.alojamiento && d.alojamiento !== 'casa')));
  // la operadora no se muestra: "Ypf laje 46" queda "Laje 46" (si solo dice la operadora, se deja como está)
  const lugarDe = d => { const l = String(d.lugar || '').trim(), c = l.replace(/\bypf\b[\s\-–·:,]*/ig, '').trim() || l; return c.charAt(0).toUpperCase() + c.slice(1); };
  const corridos = ns => { const r = []; ns.forEach(n => { const u = r[r.length - 1]; if (u && n === u[1] + 1) u[1] = n; else r.push([n, n]); }); return r; };
  const enTexto = rs => rs.map(([a, b]) => a === b ? a : a + ' al ' + b).join(', ');
  /** Lugares cargados en los días de pozo de un mes, con sus fechas: [{ lugar, fechas: '16 al 18, 25 al 27', dias: [16, 17, …] }] ('' = sin lugar). */
  const lugares = mes => {
    const g = {};
    diasPozo(mes).slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(d => { const l = lugarDe(d); (g[l] = g[l] || []).push(Number(d.fecha.slice(8))); });
    return Object.keys(g).map(l => ({ lugar: l, dias: g[l], fechas: enTexto(corridos(g[l])) }));
  };
  SS.lugaresDelMes = mes => lugares(mes).filter(x => x.lugar).map(x => x.lugar + ' (' + x.fechas + ')').join(' · ');
  /** Las tablas se llaman solo por la cantidad de gente ("Cuadrilla de 16"): el lugar sale de los días cargados, no de la operadora. */
  const corto = n => String(n || '').replace(/^Productividad cuadrilla (\d+)\b.*$/i, 'Cuadrilla de $1');
  const nCuadrilla = b => Number((/^Cuadrilla de (\d+)$/.exec(b.nombre) || [])[1]) || 0;
  /** Tablas de las cuadrillas que faltan (una persona menos, una más y las del medio), estimadas con la relación que hay entre
      las tablas cargadas: con una persona menos, cada hora vale alrededor de un 15 % más. */
  SS.cuadrillasQueFaltan = defs => {
    const hay = (defs || []).filter(b => nCuadrilla(b) && (b.tramos || []).length).sort((a, b) => nCuadrilla(a) - nCuadrilla(b)); if (!hay.length) return [];
    const rs = []; hay.forEach((b, i) => { const c = hay[i + 1]; if (c && nCuadrilla(c) === nCuadrilla(b) + 1) b.tramos.forEach(t => { const u = c.tramos.find(x => x.desde === t.desde); if (u && u.valor > 0) rs.push(t.valor / u.valor); }); });
    const razon = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 1.15, out = [];
    for (let n = Math.max(1, nCuadrilla(hay[0]) - 1); n <= nCuadrilla(hay[hay.length - 1]) + 1; n++) {
      if (hay.some(b => nCuadrilla(b) === n)) continue;
      const base = hay.slice().sort((a, b) => Math.abs(nCuadrilla(a) - n) - Math.abs(nCuadrilla(b) - n))[0], k = Math.pow(razon, nCuadrilla(base) - n);
      out.push(Object.assign({}, base, { id: 2601600 + n, nombre: 'Cuadrilla de ' + n, como: ('Estimada con la de ' + nCuadrilla(base) + ': corregila cuando tengas la tabla.' + (tasa(base) === 2 ? ' Mi turno cobra la mitad' : '')), tramos: base.tramos.map(t => Object.assign({}, t, { valor: Math.round(t.valor * k) })) }));
    }
    return out;
  };
  /** Los bonos para elegir en una lista: primero las cuadrillas en orden (con las que faltan) y después el resto. */
  SS.bonosParaElegir = defs => { const cs = defs.filter(nCuadrilla).concat(SS.cuadrillasQueFaltan(defs)).sort((a, b) => nCuadrilla(a) - nCuadrilla(b)); return cs.concat(defs.filter(b => !nCuadrilla(b))); };
  const estimada = b => /^Estimada/i.test((b && b.como) || '');
  const ELEGIDA = 'Cuadrilla elegida por vos';
  /** Con un valor por hora que no es de ninguna tabla solo se anota cuántos eran: la cuenta sigue siendo la del recibo. */
  const eranDe = b => Number((/^Cuadrilla de (\d+), elegida por vos$/.exec((b && b.nota) || '') || [])[1]) || 0;
  SS.nombresBonos = () => {
    const pf = (SS.estado.datos || {}).perfil;
    if (!pf || !(pf.misBonos || []).some(b => corto(b.nombre) !== b.nombre)) return false;
    pf.misBonos = pf.misBonos.map(b => Object.assign({}, b, { nombre: corto(b.nombre) }));
    return true;
  };
  SS.limpiarBonos = async () => { if (SS.nombresBonos()) { SS.guardarDatos(); await SS.api('guardarPerfil', { misBonos: SS.D().perfil.misBonos }); } };
  /** Días de bombeo posibles de un mes según el calendario: los días de pozo, y los de subida y bajada en proporción a sus horas.
      Con una lista de números de día, solo esos. */
  SS.diasBombeo = (mes, solo) => {
    const m = t => { const [a, b] = String(t).split(':').map(Number); return a + (b || 0) / 60; };
    const t = diasPozo(mes).filter(d => !solo || solo.includes(Number(d.fecha.slice(8)))).reduce((s, d) => {
      const h = (d.tramos || []).filter(x => x.tipo !== 'descanso').reduce((a, x) => { const i = m(x.desde); let f = m(x.hasta); if (f <= i) f += 24; return a + f - i; }, 0);
      return s + Math.min(1, h / 16);
    }, 0);
    return Math.round(t * 2) / 2;
  };
  const valorU = (def, b) => SSMotor.valorBono(def, b.promedio !== '' && b.promedio != null ? Number(b.promedio) : b.cantidad);
  /** Lo que guarda la nota de un bono deducido: el lugar con sus fechas y los días de bombeo (de ahí sale el promedio por día).
      Antes de separar por lugar se guardaba uno solo por mes ("Deducido con … en …"). */
  const leerNota = b => {
    const t = (b && b.nota) || '', m = /^(?:Deducido|Elegido) en (.+): [\d.,]+ h por día, ([\d.,]+) días$/.exec(t);
    if (m) return { lugar: m[1], dias: SS.numAR(m[2]) };
    const v = /^Deducido con (?:[\d.,]+ h por día, )?([\d.,]+) días de bombeo(?: en (.+))?$/.exec(t);
    return v && { viejo: true, dias: SS.numAR(v[1]), en: v[2] ? v[2].split(' y ') : null };
  };
  const etiqueta = x => (x.lugar || 'Sin lugar').slice(0, Math.max(8, 40 - x.fechas.length)).trim() + (x.fechas ? ' (' + x.fechas + ')' : '');
  const n1 = n => SS.fmtN(Math.round(n * 10) / 10);
  /** De qué sale cada bono cargado en un mes, en texto (para el control del recibo). */
  SS.bonosDeMes = (mes, montaje) => {
    const pf = SS.D().perfil || {}; let conLugar = false;
    const ls = (pf.bonos || []).filter(b => b.mes === mes).map(b => {
      const def = (pf.misBonos || []).find(x => 'u:' + x.id === b.tipo); if (!def || esMontaje(def.nombre) !== !!montaje) return '';
      const n = leerNota(b), t = (def.tramos || []).find(x => x.desde === Number(b.promedio)); if (n && n.lugar) conLugar = true;
      const porDia = montaje ? t && SS.montajePorDias(def) ? ` · se tomó que duró ${SS.duracion(t)}` : '' : n && n.dias > 0 ? ` · promedio ${n1(b.cantidad * tasa(def) / n.dias)} h bombeadas por día (deducido)` : t && def.tramos.length > 1 ? ` · tramo de ${rango(t)} h por día` : '';
      return `${n && n.lugar ? n.lugar + ' · ' : ''}${montaje ? '' : corto(def.nombre) + ': '}${SS.fmtN(r2(b.cantidad))}${montaje ? SS.montajePorDias(def) ? (b.cantidad === 1 ? ' día' : ' días') : '' : SS.bonoPorEtapa(def) ? ' etapas' : ' h'} × ${fmtPesos(valorU(def, b))}${porDia}${!montaje && eranDe(b) ? ` · cuadrilla de ${eranDe(b)}` : ''}${!montaje && estimada(def) ? ' · valor estimado' : ''}`;
    }).filter(Boolean);
    const l = !montaje && !conLugar && SS.lugaresDelMes(mes);
    return l ? ls.concat(['Lugar: ' + l]) : ls;
  };

  /** Las tablas que vienen en el enlace. */
  function leerEnlace(cod) {
    if (!cod) return [];
    const ls = JSON.parse(decodeURIComponent(escape(atob(cod.replace(/-/g, '+').replace(/_/g, '/')))));
    if (!Array.isArray(ls) || !ls.every(b => b && b.id && b.nombre)) throw new Error('formato');
    return ls;
  }
  const rango = t => t ? SS.fmtN(t.desde) + (t.hasta === '' || t.hasta == null ? ' o más' : ' a ' + SS.fmtN(t.hasta)) : '';

  SS.pantallas.bonos = async p => {
    let nuevas;
    try { nuevas = leerEnlace(p.d); } catch (_) { SS.toast('El enlace de los bonos no es válido', true); location.hash = 'perfil'; return; }
    const v = SS.pintar('bonos', 'Mis bonos cobrados', 'De qué salió cada bono de tus recibos', '<div id="bnc"><div class="esqueleto" style="height:340px"></div></div>');
    let recs = [];
    try { recs = await SS.api('recibos'); } catch (e) { SS.toast(e.message, true); }
    const cont = v.querySelector('#bnc'); if (!cont) return;
    SS.nombresBonos();
    let perfil = SS.D().perfil || {}; const mios = perfil.misBonos || [];
    let agregar = nuevas.filter(n => !mios.some(b => b.id === n.id)).map(n => Object.assign({}, n, { nombre: corto(n.nombre) }));
    const defs = mios.concat(agregar);
    const defDe = b => defs.find(x => 'u:' + x.id === b.tipo), nombreDe = b => (defDe(b) || { nombre: b.tipo }).nombre;
    const valorDe = b => { const def = defDe(b); return def ? r2(b.cantidad * valorU(def, b)) : 0; };
    // si a esta persona le pagan por etapas (y no tiene tablas de horas), lo que no cierra no se reparte en horas
    const porEtapa = defs.some(SS.bonoPorEtapa) && !defs.some(b => b.tramos && b.tramos.length && !esMontaje(b.nombre));
    const defEtapa = valor => ({ id: 8e9 + Math.round(valor), nombre: 'Etapas a ' + fmtPesos(valor), unidad: 'etapas de fractura', como: (defs.find(SS.bonoPorEtapa) || {}).como || '', criterio: '', valor, tramos: [] });
    const filas = [];
    recs.filter(r => !SS.esSAC(r.periodo)).sort((a, b) => b.periodo.localeCompare(a.periodo)).forEach(r => {
      SS.bonosDelRecibo(r.datos).forEach(c => {
        const ops = SS.deducirBono(c, defs);
        const tipo = esMontaje(c.nombre), deEse = (perfil.bonos || []).filter(b => b.mes === r.periodo && esMontaje(nombreDe(b)) === tipo);
        let ya = deEse.length > 0 && Math.abs(deEse.reduce((t, b) => t + valorDe(b), 0) - c.monto) <= Math.max(2, c.monto * 0.001);
        // montaje con un valor que no está en ninguna tabla (cambió en el año): se deduce de importe ÷ cantidad
        if (tipo && !ops.length && !ya && c.cantidad > 0) { const valor = r2(c.monto / c.cantidad); ops.push({ def: { id: 9e9 + Math.round(valor * 100), nombre: 'Montaje / desmontaje ' + fmtPesos(valor), unidad: 'montajes', como: 'Deducido de tus recibos', criterio: '', valor, tramos: [] }, tramo: null, cantidad: c.cantidad, nueva: true }); }
        // productividad con las horas del recibo y un valor redondo que no está en ninguna tabla: es un valor nuevo
        if (!tipo && !ops.length && c.cantidad > 0) { const valor = Math.round(c.monto / c.cantidad); if (valor > 0 && Math.abs(c.monto - valor * c.cantidad) < 0.05) ops.push({ def: porEtapa ? defEtapa(valor) : { id: 8e9 + valor, nombre: 'Productividad ' + fmtPesos(valor) + ' la hora', unidad: 'horas de bombeo', como: 'Deducido de tus recibos', criterio: '', valor, tramos: [] }, tramo: null, cantidad: c.cantidad, nueva: !defs.some(b => b.id === 8e9 + valor) }); }
        // un montaje guardado con un valor suelto pasa a la escala por días que duró
        if (tipo && ya && ops.length && ops[0].tramo && !deEse.some(b => ops.some(o => 'u:' + o.def.id === b.tipo && o.tramo && o.tramo.desde === Number(b.promedio)))) ya = false;
        // la persona eligió otra cuadrilla que la que explica el importe: se respeta y la diferencia queda a la vista
        let eleg = null, cu = 0;
        if (!tipo && ops.length && !ops[0].tramo && deEse.length === 1) { cu = eranDe(deEse[0]); if (!cu && deEse[0].nota === ELEGIDA) { cu = nCuadrilla(defDe(deEse[0]) || { nombre: '' }); ya = false; } }
        else if (!tipo && ops.length && deEse.length === 1 && (deEse[0].nota || '') === ELEGIDA) { const def = defDe(deEse[0]), tr = def && (def.tramos || []).find(t => t.desde === Number(deEse[0].promedio)); if (tr) { eleg = { def, tramo: tr, cantidad: c.cantidad > 0 ? c.cantidad : deEse[0].cantidad }; ya = true; } }
        filas.push({ mes: r.periodo, c, tipo, ops, ya, eleg, cu, guardado: ya ? deEse : [], est: !tipo && !ops.length && !porEtapa });
      });
    });
    const volver = '<a class="btn sec" href="#perfil?ver=bonos">Mis tablas de bonos</a>';
    if (!filas.length || !defs.length) {
      cont.innerHTML = `<div class="${defs.length ? '' : 'bn-ini'}"><section class="c"><h3>${defs.length ? 'No hay bonos en tus recibos' : '¿Cómo te pagan los bonos?'}</h3><p class="sub">${defs.length ? 'Ningún recibo cargado trae un renglón de bono.' : 'Elegí la que se parezca. Te hago unas preguntas y con eso la app explica lo que te pagaron cada mes.'}</p>${defs.length ? volver : `<div class="ch-ops">${[['horas', '⏱ Por horas de bombeo'], ['etapas', '💥 Por etapas de fractura'], ['otro', '💬 De otra manera']].map(([k, t]) => `<a class="ch-op" href="#perfil?ver=bonos&nuevo=${k}"><b>${t}</b></a>`).join('')}</div>`}</section>${defs.length || SS.esAdmin() ? '' : `<section class="c"><h3>Pedir mi tabla de bono según mi categoría al administrador</h3><p class="sub">Mandás un recibo en PDF. Se verifican tu categoría y tu empresa, y te cargan la tabla, los básicos y los horarios.</p><p class="sub hb-est" hidden></p><button type="button" class="btn ancho" data-pedir>Solicitar</button></section>`}</div>`;
      const pb = cont.querySelector('[data-pedir]');
      if (pb) {
        const est = x => { const e = cont.querySelector('.hb-est'); if (!e) return; e.innerHTML = SS.pedidoTxt(x); e.hidden = !e.innerHTML; pb.textContent = x && x.estado === 'pendiente' ? 'Cambiar el recibo enviado' : 'Solicitar'; };
        est(SS.estado.pedido); SS.miPedido(true).then(est); pb.onclick = () => SS.pedirTablas();
      }
      return;
    }
    const conDias = [...new Set(filas.filter(f => !f.tipo).map(f => f.mes))];
    if (conDias.length) { try { await SS.diasDeMeses(conDias); } catch (e) { SS.toast(e.message, true); } }
    if (!cont.isConnected) return;
    // los que no dan justo se estiman con los días de bombeo del calendario; se prefiere la tabla con la que cerraron otros meses
    const votos = {}; filas.forEach(f => { if (!f.tipo && f.ops.length === 1) votos[f.ops[0].def.id] = (votos[f.ops[0].def.id] || 0) + 1; });
    const pref = Number(Object.keys(votos).sort((a, b) => votos[b] - votos[a])[0]) || null;
    // un mes que no cierra justo se reparte por lugar: f.partes, cada una con su cuenta en .r
    const armar = f => {
      const ls = [];
      lugares(f.mes).forEach(x => {
        const rs = corridos(x.dias);
        if (f.sep && f.sep[x.lugar] && rs.length > 1) rs.forEach(r => { const dias = x.dias.filter(d => d >= r[0] && d <= r[1]); ls.push({ lugar: x.lugar, fechas: enTexto([r]), nums: dias, junta: true }); });
        else ls.push({ lugar: x.lugar, fechas: x.fechas, nums: x.dias, separa: rs.length > 1 });
      });
      if (!ls.length) return [{ lugar: '', fechas: '', dias: 0, on: true }];
      return ls.map(x => Object.assign(x, { dias: SS.diasBombeo(f.mes, x.nums), on: true }));
    };
    const calcular = f => {
      const act = f.partes.filter(x => x.on), ex = SS.dosTandas(f.c, defs, act), r = ex || SS.repartirBono(f.c, defs, act, pref);
      f.exacto = !!ex;
      f.partes.forEach(x => { x.r = null; }); if (r) act.forEach((x, i) => { x.r = r.partes[i]; });
      f.listo = !!r;
    };
    // con las horas del recibo se busca qué dos tandas de fechas explican el importe (pueden ser del mismo lugar).
    // solo = los lugares con bombeo que ya se sabían; si no hay ninguna cuenta justa, queda un promedio por lugar
    const deducir = (f, solo) => {
      const va = x => !solo || !solo.length || solo.includes(x.lugar), prender = () => { if (f.partes.some(va)) f.partes.forEach(x => { x.on = va(x); }); calcular(f); };
      f.sep = {}; f.partes = armar(f); prender();
      if (!(f.c.cantidad > 0)) return;
      const junto = f.partes; f.sep = {}; junto.filter(x => x.separa && va(x)).forEach(x => { f.sep[x.lugar] = true; });
      const ps = armar(f), us = ps.filter(va); let mejor = null;
      us.forEach((x, i) => us.slice(i + 1).forEach(y => { const r = SS.dosTandas(f.c, defs, [x, y]), costo = r && r.costo + (us.length - 2) * 0.15; if (r && (!mejor || costo < mejor.costo)) mejor = { costo, x, y }; }));
      if (mejor) { f.partes = ps; ps.forEach(x => { x.on = x === mejor.x || x === mejor.y; }); calcular(f); } else { f.sep = {}; f.partes = junto; calcular(f); }
    };
    filas.filter(f => !f.tipo).forEach(f => {
      const g = f.guardado, ns = g.map(leerNota), lug = lugares(f.mes);
      // si el recibo ahora trae las horas y la cuenta da justo, eso vale más que lo que se había deducido
      if (ns.some(Boolean)) { if (f.c.cantidad > 0 && f.ops.length) { f.ya = false; f.est = false; } else f.est = true; }
      if (!f.est) return;
      const vieja = ns[0] && ns[0].viejo ? ns[0] : null, enV = vieja ? lug.filter(x => !vieja.en || vieja.en.includes(x.lugar)) : [];
      // lo que se guardó con un solo promedio para varios lugares se vuelve a deducir, ahora separado
      if (f.ya && vieja && enV.length > 1) f.ya = false;
      if (f.ya) {
        // lo guardado se muestra tal cual; al tocar "Cambiar" se rearma con el calendario
        f.partes = g.map((b, i) => {
          const def = defDe(b), n = ns[i] || { dias: 0 }, m = n.lugar ? /^(.*?)(?: \(([^()]*)\))?$/.exec(n.lugar) : null, x = vieja && enV[0];
          return { lugar: m ? m[1] : x ? x.lugar : '', fechas: m ? m[2] || '' : x ? x.fechas : '', dias: n.dias, on: true, mano: /^Elegido en /.test(b.nota || ''), r: { def, tramo: (def.tramos || []).find(t => t.desde === Number(b.promedio)) || null, cantidad: b.cantidad, dias: n.dias, prom: n.dias > 0 ? b.cantidad * tasa(def) / n.dias : 0 } };
        });
        // el promedio que se muestra siempre es del tramo que se pagó: si no coincide, lo que se ajusta son los días
        f.partes.forEach(({ r }) => { if (!r.tramo || !(r.dias > 0)) return; const p = Math.min(techo(r.def, r.tramo), Math.max(r.tramo.desde, r.prom)); if (Math.abs(p - r.prom) > 0.1) { r.prom = p; r.dias = r.cantidad * tasa(r.def) / p; } });
        lug.filter(x => !f.partes.some(y => (y.lugar || 'Sin lugar') === (x.lugar || 'Sin lugar'))).forEach(x => f.partes.push({ lugar: x.lugar, fechas: x.fechas, on: false }));
        f.listo = true;
        // lo que dedujo la app sin que cierren las horas del recibo se revisa: si ahora hay una cuenta justa, se propone esa
        const hg = g.reduce((t, b) => t + b.cantidad, 0);
        f.exacto = g.length === 2 && f.c.cantidad > 0 && Math.abs(hg - f.c.cantidad) < 0.05;
        if (f.c.cantidad > 0 && !f.exacto && !g.some(b => /^Elegido en /.test(b.nota || ''))) {
          const antes = { partes: f.partes, sep: f.sep, listo: true }; deducir(f, f.partes.filter(x => x.on).map(x => x.lugar));
          if (f.exacto) f.ya = false; else Object.assign(f, antes);
        }
      } else {
        deducir(f);
        if (vieja && enV.length) { f.partes.forEach(x => { x.on = enV.some(y => y.lugar === x.lugar); }); calcular(f); }
      }
    });
    // cómo estaba cada bono al abrir la pantalla (o al guardarlo): es lo que vuelve con "Cancelar"
    const copia = f => Object.assign({}, f, f.partes ? { partes: f.partes.map(x => Object.assign({}, x)) } : {}), base = new Map(), sumadas = new Set();
    const fijar = f => base.set(f, copia(f));
    const firma = f => JSON.stringify([!!f.ya, !!f.editar, f.cu || 0, f.sep || {}, [f.eleg, ...f.ops].map(o => o ? [o.def.id, o.def.valor, o.tramo ? o.tramo.desde : null, o.cantidad] : 0), (f.partes || []).map(x => [x.lugar, x.fechas, !!x.on, x.r ? [x.r.def.id, x.r.tramo ? x.r.tramo.desde : null, x.r.cantidad, x.r.prom] : 0])]);
    const cambiado = f => firma(f) !== firma(base.get(f));
    const deshacer = f => { Object.keys(f).forEach(k => { delete f[k]; }); Object.assign(f, copia(base.get(f))); };
    filas.forEach(fijar);
    const editar = f => {
      const antes = f.partes; f.editar = true;
      const cuantas = {}; antes.filter(x => x.on).forEach(x => { cuantas[x.lugar] = (cuantas[x.lugar] || 0) + 1; });
      f.sep = {}; Object.keys(cuantas).forEach(l => { if (cuantas[l] > 1) f.sep[l] = true; });
      const dia = lugares(f.mes).length > 0;
      f.partes = armar(f).map(x => {
        const y = antes.find(a => a.lugar === x.lugar && a.fechas === x.fechas) || antes.find(a => (a.lugar || 'Sin lugar') === (x.lugar || 'Sin lugar'));
        if (y && y.r) { x.mano = y.mano; x.def = y.r.def; x.prom = Math.round(y.r.prom * 10) / 10; x.suave = true; } else if (dia) x.on = false;
        return x;
      });
      if (!f.partes.some(x => x.on)) f.partes.forEach(x => { x.on = true; });
      calcular(f);
    };

    // cada cuadro dice de dónde sale: del recibo, de una deducción o de lo que cargó la persona. Al tocarlo se explica.
    const ORIGEN = { r: 'Recibo', d: 'Deducido', c: 'Cargado por vos' };
    const dato = (o, k, val, sub, exp) => `<button type="button" class="bn-d o-${o}" data-exp="${esc(exp || '')}"><em>${ORIGEN[o]}</em><span>${k}</span><b class="num">${val}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
    const nCuad = d => String(d.nombre).replace(/^Cuadrilla de /, '');
    const delRecibo = (c, f) => `<div class="bn-tit"><b>🧾 Lo que dice el recibo</b></div><div class="bn-g dos">${dato('r', esc(c.nombre), fmtPesos(c.monto), 'importe', 'Es el importe que figura en ese renglón del recibo.')}${c.cantidad > 0 ? dato('r', 'Cantidad', SS.fmtN(c.cantidad), esMontaje(c.nombre) ? '' : 'horas', 'Es la cantidad que figura en el recibo.') : `<a class="bn-d vacio" href="#recibo?m=${f.mes}"><span>Cantidad</span><b>Falta</b><small>Volvé a subir el PDF</small></a>`}</div>`;
    const tira = (o, id) => o.tramo && o.def.tramos.length > 1 ? `<div class="bn-tr" aria-label="Tabla de ${esc(o.def.nombre)}">${o.def.tramos.map(t => `<${id ? `button type="button" data-tramo="${id}|${t.desde}" aria-pressed="${t.desde === o.tramo.desde}"` : 'div'}${t.desde === o.tramo.desde ? ' class="on"' : ''}><small>${rango(t)} h</small><b class="num">${fmtPesos(t.valor)}</b></${id ? 'button' : 'div'}>`).join('')}</div>` : '';
    const cuentaDe = (o, f, x) => {
      const val = o.tramo ? o.tramo.valor : o.def.valor, eq = o.eq || o.cantidad * tasa(o.def), mitad = o.eq ? tasaCuad() === 2 : tasa(o.def) === 2;
      return `<div class="bn-g">${dato('d', 'Horas bombeadas', o.prom ? n1(o.prom) + ' h' : o.tramo ? rango(o.tramo) + ' h' : '–', 'por día, en promedio', o.prom ? `${n1(eq)} h bombeadas ÷ ${n1(o.dias)} días. ${o.tramo || !o.eq ? 'Con ese promedio se elige el tramo.' : 'Es el promedio con los días que cargaste en el calendario.'}` : 'Es el tramo de tu tabla con el que el importe da justo.')}${dato(o.cu ? 'c' : 'd', 'Cuadrilla', o.tramo ? esc(nCuad(o.def)) : o.cu || (o.eq ? '?' : '–'), o.cu || /^Cuadrilla de/.test(o.def.nombre) ? 'personas' : o.eq ? 'elegila arriba' : '', o.cu ? 'Es la cantidad que elegiste.' : x && x.def ? 'Es la tabla que elegiste.' : f.exacto ? 'Es la cuadrilla con la que cierran las horas y el importe del recibo.' : f.est ? 'Es la tabla que mejor explica el importe. Si eran otra cantidad, cambiala.' : o.tramo ? 'Es la única tabla con la que el importe da justo.' : 'Es un valor que no está en tus tablas: sale de dividir el importe por las horas del recibo.')}${f.c.cantidad > 0 && !f.est ? dato('r', 'Tus horas', n1(o.cantidad) + ' h', 'las que te pagan', 'Es la cantidad que figura en el recibo.') : dato('d', 'Tus horas', n1(o.cantidad) + ' h', 'las que te pagan', `${fmtPesos(o.cantidad * val)} ÷ ${fmtPesos(val)} por hora.`)}${mitad ? dato('d', 'Total bombeado', n1(eq) + ' h', 'entre los dos turnos', 'Tus horas por 2, porque cada turno cobra la mitad.') : ''}${o.dias ? dato(f.est ? 'd' : 'c', 'Días', n1(o.dias), f.est ? 'con bombeo' : 'de pozo', f.est ? (x && x.nums ? `En el calendario cargaste ${n1(x.dias)} días ahí (la subida y la bajada cuentan por sus horas). ` : '') + 'Se ajustan para que la cuenta dé lo que te pagaron.' : 'Son los días de pozo que cargaste en el calendario.') : ''}${o.tramo ? dato(estimada(o.def) ? 'd' : 'c', 'Valor hora', fmtPesos(val), (estimada(o.def) ? 'estimado · ' : '') + 'tramo ' + rango(o.tramo), estimada(o.def) ? 'No tenés cargada esa tabla: lo estimé con la relación entre las otras cuadrillas.' : 'Sale de tu tabla de ' + o.def.nombre + '.') : dato('d', 'Valor hora', fmtPesos(val), 'no está en tus tablas', 'Importe ÷ horas del recibo.')}</div><p class="bn-info" hidden></p>`;
    };
    const cuentaEtapa = (o, f) => {
      const x2 = tasa(o.def), delR = f.c.cantidad > 0 && Math.abs(f.c.cantidad - o.cantidad) < 0.01;
      return `<div class="bn-g">${dato(delR ? 'r' : 'd', 'Tus etapas', n1(o.cantidad), 'las que te pagan', delR ? 'Es la cantidad que figura en el recibo.' : `${fmtPesos(f.c.monto)} ÷ ${fmtPesos(o.def.valor)} por etapa.`)}${x2 === 2 ? dato('d', 'Total de etapas', n1(o.cantidad * 2), 'entre los dos turnos', 'Tus etapas por 2, porque cada turno cobra la mitad.') : ''}${o.dias ? dato('d', 'Por día', n1(o.cantidad / o.dias), 'etapas para vos', `${n1(o.cantidad)} etapas ÷ ${n1(o.dias)} días de pozo cargados en el calendario.`) + dato('c', 'Días', n1(o.dias), 'de pozo', 'Son los días de pozo que cargaste en el calendario.') : ''}${dato('c', 'Valor etapa', fmtPesos(o.def.valor), 'fijo', 'Es el valor que cargaste en ' + o.def.nombre + '.')}</div><p class="bn-info" hidden></p>`;
    };
    const LOSDATOS = '<div class="bn-tit"><b>🧩 Los datos de esa cuenta</b><small>tocá uno para saber de dónde sale</small></div>';
    const enDos = (a, b) => `<div class="bn-dos">${a}<div>${LOSDATOS}${b}</div></div>`;
    // la misma cuenta contada en orden, con palabras
    const pasos = (o, f, x) => {
      const val = o.tramo ? o.tramo.valor : o.def.valor, li = [], crew = o.cu || nCuadrilla(o.def), eq = o.eq || o.cantidad * tasa(o.def), mitad = o.eq ? tasaCuad() === 2 : tasa(o.def) === 2;
      if (SS.bonoPorEtapa(o.def)) {
        if (mitad) li.push(`Entre los dos turnos hicieron <b>${n1(o.cantidad * 2)} etapas</b>. Tu turno cobra la mitad: <b>${n1(o.cantidad)}</b>.`); else li.push(`Te pagaron <b>${n1(o.cantidad)} etapas</b>.`);
        li.push(`Cada etapa vale <b>${fmtPesos(val)}</b>.`);
      } else {
        if (o.prom && o.dias) li.push(`${x && x.fechas ? 'Del ' + esc(x.fechas.replace(/, /g, ' y del ')) + ' se' : 'Se'} bombearon <b>${n1(eq)} horas</b> en ${n1(o.dias)} ${n1(o.dias) === '1' ? 'día' : 'días'}. Son <b>${n1(o.prom)} h por día</b> en promedio.`);
        if (mitad) li.push(`Las horas se reparten entre los dos turnos. Para vos quedan <b>${n1(o.cantidad)} horas</b>.`); else li.push(`Te pagan <b>${n1(o.cantidad)} horas</b>.`);
        li.push(o.tramo ? `${crew ? `Eran <b>${crew} personas</b> y el` : 'El'} promedio entra en el tramo de ${rango(o.tramo)} h por día. Ahí cada hora vale <b>${fmtPesos(val)}</b>${estimada(o.def) ? ' (valor estimado)' : ''}.` : `${crew ? `Eran <b>${crew} personas</b>. ` : ''}Cada hora la pagaron <b>${fmtPesos(val)}</b>: sale de dividir el importe por las horas del recibo.`);
      }
      li.push(`Se multiplica: <b>${SS.fmtN(r2(o.cantidad))} ${SS.bonoPorEtapa(o.def) ? 'etapas' : 'h'} × ${fmtPesos(val)} = ${fmtPesos(o.cantidad * val)}</b>.`);
      return `<div class="bn-pasos"><b>Paso a paso</b><ol>${li.map(t => `<li><span>${t}</span></li>`).join('')}</ol></div>`;
    };
    const chipsCuad = (id, o) => SS.bonosParaElegir(defs).filter(b => !esMontaje(b.nombre) && (b.tramos || []).length).map(b => `<button type="button" class="chip${o && o.def.id === b.id ? ' on' : ''}" data-cuad="${id}|${b.id}" aria-pressed="${!!(o && o.def.id === b.id)}">${esc(nCuad(b))}</button>`).join('');
    const noCoincide = f => { const e = f.eleg, da = e.cantidad * e.tramo.valor, dif = r2(da - f.c.monto); return `<p class="bn-ojo">⚠ Con ${esc(nCuad(e.def))} personas serían ${fmtPesos(da)} y te pagaron ${fmtPesos(f.c.monto)}: ${dif > 0 ? 'faltan' : 'pagaron de más'} ${fmtPesos(Math.abs(dif))}. Lo que pagaron es justo la tabla de ${esc(nCuad(f.ops[0].def))}.${estimada(e.def) ? ' Los valores de la cuadrilla de ' + esc(nCuad(e.def)) + ' son estimados.' : ''}</p>`; };
    // horas pagadas a un valor que no es de ninguna cuadrilla: igual se deduce el promedio por día y se puede elegir cuántos eran
    const tablasCuad = () => SS.bonosParaElegir(defs).filter(b => nCuadrilla(b) && (b.tramos || []).length);
    const tasaCuad = () => { const b = tablasCuad()[0]; return b ? tasa(b) : 1; };
    const sinTabla = f => !f.tipo && f.ops.length > 0 && !f.ops[0].tramo && f.c.cantidad > 0 && !SS.bonoPorEtapa(f.ops[0].def) && tablasCuad().length > 0;
    const tablaDe = f => f.cu ? tablasCuad().find(b => nCuadrilla(b) === f.cu) : null;
    const parecida = (f, o) => {
      const b = tablaDe(f);
      if (b) {
        const v = f.ops[0].def.valor, ts = b.tramos.filter(t => t.valor > 0).sort((a, c) => a.valor - c.valor), abajo = ts.filter(t => t.valor <= v).pop(), arriba = ts.find(t => t.valor > v);
        // los dos tramos vecinos y, entre medio, la flecha hacia lo que pagaron
        const caja = t => t ? `<div class="bn-ref-t"><small>${rango(t)} h</small><b class="num">${fmtPesos(t.valor)}</b></div>` : '';
        return `<div class="bn-ref"><div class="bn-ref-f">${caja(abajo)}<div class="bn-ref-m"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17M5 13.5l7 7 7-7"/></svg><b class="num">${fmtPesos(v)}</b></div>${caja(arriba)}</div><p>No es de ningún tramo, usaron otra referencia.</p></div>`;
      }
      const val = f.ops[0].def.valor, m = o.prom ? tablasCuad().map(b => ({ b, t: nivel(b, o.prom) })).filter(x => x.t).sort((a, b) => Math.abs(a.t.valor - val) - Math.abs(b.t.valor - val))[0] : null;
      return `<p class="bn-dice">La cuadrilla no se puede deducir: ${fmtPesos(val)} la hora no es de ninguna de tus tablas.${m ? ` Con ${n1(o.prom)} h por día, el valor más parecido es el de ${esc(nCuad(m.b))} personas (${fmtPesos(m.t.valor)}${estimada(m.b) ? ', estimado' : ''}).` : ''} Elegí cuántos eran y te muestro la diferencia.</p>`;
    };
    const estadoDe = f => f.eleg ? '<span class="bn-est mal">No coincide con el recibo</span>' : !f.est && !f.ops.length ? f.ya ? '<span class="bn-est ok">Cargado por vos</span>' : '<span class="bn-est mal">Sin explicar</span>' : f.est ? f.exacto ? '<span class="bn-est ok">Cierra justo</span>' : f.listo ? '<span class="bn-est ap">Aproximado</span>' : '<span class="bn-est mal">Sin explicar</span>' : '<span class="bn-est ok">Cierra justo</span>';
    const productividad = (f, i) => {
      const estado = estadoDe(f);
      let h = `<div class="bn-sec" data-sec="${i}"><div class="bn-st"><b>Productividad</b>${estado}<b class="num bn-m">${fmtPesos(f.c.monto)}</b></div>`;
      const tit = `<div class="bn-tit"><b>🔎 ${f.est ? 'La deducción' : 'De dónde sale'}</b>${f.est && f.partes.length > 1 ? `<small>cada ${f.partes.every(x => x.lugar === f.partes[0].lugar) ? 'tanda' : 'lugar'} tiene su propio promedio</small>` : ''}</div>`;
      if (f.est || !f.ops.length) h += delRecibo(f.c, f) + tit;
      if (!f.est) {
        if (!f.ops.length) {
          const e = defs.find(SS.bonoPorEtapa);
          return h + `<div class="bn-parte">${f.ya ? `<p class="bn-cta">${esc(SS.bonosDeMes(f.mes)[0] || '')}</p>` : `<p class="sub bn-nota">Con ${fmtPesos(e.valor)} por etapa darían ${n1(f.c.monto / e.valor)} etapas, que no es un número justo. ¿Cuánto pagaban la etapa ese mes?</p><div class="ch-in"><input class="in num monto" inputmode="decimal" data-etv="${i}" placeholder="Valor de la etapa" aria-label="Valor de la etapa ese mes"><button type="button" class="btn" data-etok="${i}">Probar</button></div>`}</div></div>`;
        }
        const o = Object.assign({}, f.eleg || f.ops[0]), l = lugares(f.mes), d = SS.diasBombeo(f.mes), pr = d > 0 ? o.cantidad * tasa(o.def) / d : 0;
        const suelto = sinTabla(f);
        if (suelto) { o.eq = (f.c.cantidad || o.cantidad) * tasaCuad(); o.prom = d > 0 ? o.eq / d : 0; } else if (o.tramo && pr >= o.tramo.desde && pr <= techo(o.def, o.tramo)) o.prom = pr;
        o.dias = d; if (suelto) o.cu = f.cu;
        const tc = suelto && tablaDe(f);
        return h + `<div class="bn-2"><div class="bn-parte">${delRecibo(f.c, f)}${pasos(o, f)}${f.eleg ? noCoincide(f) : suelto ? parecida(f, o) : ''}</div><div class="bn-parte">${tit}<div class="bn-lugs">${l.length ? l.map(x => `<span class="bn-lug">📍 ${esc(x.lugar || 'Sin lugar cargado')} <small>${x.fechas}</small></span>`).join('') : '<span class="sub">No tenés días de pozo cargados ese mes.</span>'}</div>${suelto || (f.ops[0].tramo && nCuadrilla(f.ops[0].def)) ? `<div class="bn-cu"><span>¿Cuántos eran?</span>${suelto ? `<button type="button" class="chip${tc ? '' : ' on'}" data-cuad="${i}|x|0" aria-pressed="${!tc}">No sé</button>` : ''}${chipsCuad(i + '|x', tc ? { def: tc } : o)}</div>` : ''}${tc ? tira({ def: tc, tramo: {} }) : tira(o)}${LOSDATOS}${SS.bonoPorEtapa(o.def) ? cuentaEtapa(o, f) : cuentaDe(o, f, f.eleg ? { def: o.def } : null)}</div></div></div>`;
      }
      const ed = f.editar || !f.ya, n = f.partes.filter(x => x.on).length;
      if (f.partes.length > 1) h += '<div class="bn-2">';
      f.partes.forEach((x, j) => {
        const id = i + '|' + j, o = x.r;
        h += `<div class="bn-parte${x.on ? '' : ' no'}"><div class="bn-ph"><span class="bn-lug">📍 <b>${esc(x.lugar || 'Sin lugar cargado')}</b> <small>${x.fechas}</small></span>${ed && f.partes.length > 1 ? `<button type="button" class="chip${x.on ? ' on' : ''}" data-lug="${id}" aria-pressed="${x.on}">${x.on ? '✓ Se bombeó' : 'No se bombeó'}</button>` : x.on ? '' : '<small>sin bono</small>'}${ed && x.on && (x.separa || x.junta) ? `<button type="button" class="chip" data-sep="${id}">${x.separa ? 'Separar por fechas' : 'Juntar fechas'}</button>` : ''}</div>`;
        if (x.on) {
          if (ed) h += `<div class="bn-ed"><label class="bn-hs"><span>Horas bombeadas por día en este pozo</span><input class="in num" inputmode="decimal" data-prom="${id}" value="${o ? n1(o.prom) : ''}" placeholder="Ej: 17,1" aria-label="Horas bombeadas por día"></label>
            <input type="range" min="10" max="24" step="0.1" data-rg="${id}" value="${o ? Math.round(o.prom * 10) / 10 : 17}" aria-label="Mover las horas por día">
            <div class="bn-cu" data-res="c${id}"><span>¿Cuántos eran?</span>${chipsCuad(id, o)}</div></div>`;
          h += `<div data-res="r${id}">${o ? `${tira(o, ed ? id : '')}${enDos(pasos(o, f, x), cuentaDe(o, f, x))}${ed && x.nums && o.dias > x.dias + 0.5 ? `<p class="bn-ojo">⚠ Para llegar a lo que te pagaron harían falta ${n1(o.dias)} días de bombeo, y ahí tenés cargados ${n1(x.dias)}.</p>` : ''}` : '<p class="sub bn-nota">Escribí cuántas horas se bombearon por día y la app busca el tramo.</p>'}</div>`;
        }
        h += '</div>';
      });
      if (f.partes.length > 1) h += '</div>';
      const tot = f.partes.filter(x => x.on && x.r).map(x => x.r.cantidad * (x.r.tramo ? x.r.tramo.valor : 0));
      h += `<div data-res="t${i}">${f.listo && n > 1 ? `<p class="bn-cta">${tot.map(x => fmtPesos(x)).join(' + ')} = <b>${fmtPesos(tot.reduce((a, b) => a + b, 0))}</b></p>` : ''}${ed && f.partes.some(x => x.on && (x.prom || x.desde != null || x.def)) ? `<button type="button" class="btn sec chico" data-auto="${i}">↺ Que lo deduzca la app</button>` : ''}</div>`;
      const hd = f.partes.reduce((t, x) => t + (x.on && x.r ? x.r.cantidad : 0), 0);
      if (f.c.cantidad > 0 && hd && Math.abs(hd - f.c.cantidad) > f.c.cantidad * 0.02) h += `<p class="bn-ojo">⚠ El recibo dice ${SS.fmtN(f.c.cantidad)} h y con tus tablas darían ${n1(hd)} h. Te pagaron ${fmtPesos(f.c.monto / f.c.cantidad)} por hora en promedio: ${defs.some(b => !esMontaje(b.nombre) && (b.tramos || []).some(t => t.valor >= f.c.monto / f.c.cantidad)) ? 'probá con otra cuadrilla o separando las fechas.' : 'falta cargar la tabla de esa cuadrilla.'}</p>`;
      h += `<p class="sub bn-nota">${f.exacto ? 'El recibo trae un solo renglón. Con sus horas y su importe, este reparto entre las dos tandas cierra justo.' : n > 1 ? 'El recibo trae un solo importe, así que el reparto entre lugares es una deducción. Si sabés las horas de un pozo, ponelas y la app acomoda el otro.' : 'Las horas salen de lo que te pagaron, porque el recibo no da justo con la tabla.'}</p>`;
      return h + '</div>';
    };
    const montaje = f => {
      const g = f.ya && f.guardado.length === 1 && f.ops.find(o => o.tramo && 'u:' + o.def.id === f.guardado[0].tipo && o.tramo.desde === Number(f.guardado[0].promedio));
      if (g && f.ops[0] !== g) f.ops = [g].concat(f.ops.filter(o => o !== g));
      const d = f.ops[0];
      if (d && SS.montajePorDias(d.def)) {
        const varias = f.ops.filter(o => o.def === d.def), i = filas.indexOf(f), dias = d.cantidad === 1 ? '1 día' : SS.fmtN(d.cantidad) + ' días';
        const escala = d.def.tramos.map(t => { const o = varias.find(x => x.tramo === t), on = t === d.tramo, tag = varias.length > 1 && o; return `<${tag ? `button type="button" data-mon="${i}|${t.desde}" aria-pressed="${on}"` : 'div'}${on ? ' class="on"' : ''}><small>${SS.duracion(t)}</small><b class="num">${fmtPesos(t.valor)}</b></${tag ? 'button' : 'div'}>`; }).join('');
        return `<div class="bn-sec"><div class="bn-st"><b>Montaje / desmontaje</b><span class="bn-est ok">Cierra justo</span><b class="num bn-m">${fmtPesos(f.c.monto)}</b></div>
          <div class="bn-2"><div class="bn-parte">${delRecibo(f.c, f)}<p class="bn-cta">${dias} × ${fmtPesos(d.tramo.valor)} = <b>${fmtPesos(d.cantidad * d.tramo.valor)}</b></p>
          <p class="bn-dice">Quiere decir que se tomó que el montaje o desmontaje duró <b>${SS.duracion(d.tramo)}</b>, y a vos te pagaron ${dias}.${varias.length > 1 ? ' El recibo guardado no trae la cantidad y hay más de una forma de llegar al importe: si duró otra cosa, tocala arriba.' : ''}</p></div>
          <div class="bn-parte"><div class="bn-tit"><b>🔎 De dónde sale</b><small>el valor por día depende de cuánto duró</small></div><div class="bn-tr mon">${escala}</div>
          <div class="bn-g">${dato('d', 'Duración', SS.duracion(d.tramo), 'del montaje o desmontaje', 'Es la única duración de tu escala que paga ' + fmtPesos(d.tramo.valor) + ' por día.')}${dato(f.c.cantidad > 0 ? 'r' : 'd', 'Te pagaron', dias, '', f.c.cantidad > 0 ? 'Es la cantidad que figura en el recibo.' : `${fmtPesos(f.c.monto)} ÷ ${fmtPesos(d.tramo.valor)} por día.`)}${dato('c', 'Valor por día', fmtPesos(d.tramo.valor), 'de tu escala', 'Sale de la escala de ' + d.def.nombre + '.')}</div><p class="bn-info" hidden></p></div></div></div>`;
      }
      const o = f.ops[0] || (f.guardado[0] && defDe(f.guardado[0]) ? { def: defDe(f.guardado[0]), cantidad: f.guardado[0].cantidad } : null);
      return `<div class="bn-sec"><div class="bn-st"><b>Montaje / desmontaje</b>${o ? '<span class="bn-est ok">Cierra justo</span>' : '<span class="bn-est mal">Sin explicar</span>'}<b class="num bn-m">${fmtPesos(f.c.monto)}</b></div>
        ${delRecibo(f.c, f)}<div class="bn-tit"><b>🔎 De dónde sale</b></div>${o ? `<p class="bn-cta">${SS.fmtN(o.cantidad)} × ${fmtPesos(o.def.valor)} = <b>${fmtPesos(o.cantidad * o.def.valor)}</b></p>` : '<p class="sub bn-nota">Ningún valor de tus tablas da ese importe.</p>'}</div>`;
    };
    /** Lo importante de un bono en tres datos, para la tarjeta del mes. */
    const datosDe = f => {
      if (f.tipo) { const o = f.ops[0] || (f.guardado[0] && defDe(f.guardado[0]) ? { def: defDe(f.guardado[0]), cantidad: f.guardado[0].cantidad } : null); if (!o) return []; const t = o.tramo, porDia = SS.montajePorDias(o.def); return [[porDia ? 'Días' : 'Cantidad', SS.fmtN(o.cantidad)], [porDia ? 'Valor por día' : 'Valor', fmtPesos(t ? t.valor : o.def.valor)], ...(porDia && t ? [['Duración', SS.duracion(t)]] : [])]; }
      const os = f.est ? f.partes.filter(x => x.on && x.r).map(x => x.r) : f.eleg || f.ops[0] ? [f.eleg || f.ops[0]] : []; if (!os.length) return [];
      const uni = ls => [...new Set(ls)], h = os.reduce((t, o) => t + o.cantidad, 0), cu = f.cu ? [f.cu] : uni(os.map(o => nCuadrilla(o.def)).filter(Boolean)), et = SS.bonoPorEtapa(os[0].def);
      return [[et ? 'Etapas' : 'Tus horas', n1(h) + (et ? '' : ' h')], [et ? 'Valor etapa' : 'Valor hora', uni(os.map(o => fmtPesos(o.tramo ? o.tramo.valor : o.def.valor))).join(' y ')], ...(et ? [] : [['Cuadrilla', cu.length ? cu.join(' y ') + ' personas' : 'Sin elegir']])];
    };
    const estadoMontaje = f => f.ops.length || f.guardado.length ? '<span class="bn-est ok">Cierra justo</span>' : '<span class="bn-est mal">Sin explicar</span>';
    const cobradoEn = m => esc(nombreMes(SS.masMeses(m, SS.desfasePago())).toLowerCase());
    let abierto = p.m && filas.some(f => f.mes === p.m) ? p.m : '';   // el mes con el detalle a la vista
    const abrir = m => { abierto = m; const h = '#bonos' + (m ? '?m=' + m : ''); if (location.hash !== h) history[m && !/\?m=/.test(location.hash) ? 'pushState' : 'replaceState'](null, '', h); pintar(); window.scrollTo(0, 0); const t = cont.querySelector(m ? '.bn-volver' : '[data-ver]'); if (t && m) t.focus({ preventScroll: true }); };
    let foco = '';   // origen resaltado con los botones de arriba
    const pendiente = f => (!f.ya || f.editar) && (f.est ? f.listo : f.ops.length > 0);
    const detalle = (m, meses) => {
      const fs = filas.filter(f => f.mes === m), t = fs.reduce((a, f) => a + f.c.monto, 0), i = meses.indexOf(m), ir = (x, txt, c) => x ? `<button type="button" class="btn sec chico ${c}" data-ver="${x}">${txt(esc(nombreMes(x)))}</button>` : '<span></span>';
      const frase = fs.map(f => { const o = f.tipo ? f.ops[0] : !f.est && !f.eleg && f.ops[0]; const de = f.tipo ? 'montaje' : 'productividad'; return `<b>${fmtPesos(f.c.monto)}</b> de ${de}` + (o ? ` (${SS.fmtN(r2(o.cantidad))} ${f.tipo ? SS.montajePorDias(o.def) ? (o.cantidad === 1 ? 'día' : 'días') : '' : SS.bonoPorEtapa(o.def) ? 'etapas' : 'horas'} a ${fmtPesos(o.tramo ? o.tramo.valor : o.def.valor)})`.replace('  ', ' ') : !f.tipo && f.c.cantidad > 0 ? ` (${SS.fmtN(f.c.cantidad)} horas${f.exacto ? ', en dos tandas' : ''})` : ''); }).join(' y ');
      return `<div class="bn-det${foco ? ' foco-' + foco : ''}"><div class="bn-nav"><button type="button" class="btn sec chico bn-volver" data-volver>‹ Todos los meses</button><span class="bn-nav2">${ir(meses[i + 1], x => '‹ ' + x, 'ant')}${ir(meses[i - 1], x => x + ' ›', 'sig')}</span></div>
        <section class="c bn-mes" data-mes="${m}"><div class="bn-cab"><div><h3>${esc(nombreMes(m))}</h3><span class="sub">Cobrado en el recibo de ${cobradoEn(m)}</span></div><div class="bn-tot"><b class="num">${fmtPesos(t)}</b><a href="#recibo?m=${m}">Ver recibo</a></div></div>
          <p class="bn-frase">Te pagaron ${frase}.</p>
          <div class="bn-guia">${fs.some(f => !f.tipo) && !porEtapa ? '<details class="bn-como"><summary>¿Cómo se paga la productividad?</summary><p>Depende de tres cosas:</p><ul><li><b>Cuánto se bombeó por día.</b> Es el promedio de horas del pozo. Cuanto más alto, más vale cada hora.</li><li><b>Cuántos eran.</b> Con menos gente en la cuadrilla, cada hora vale más.</li><li><b>Tus horas.</b> Si hay dos turnos, a cada uno le toca la mitad de lo bombeado.</li></ul><p>Con las dos primeras se busca el valor de la hora en la tabla. Después se multiplica por tus horas.</p></details>' : ''}
          <div class="bn-ley" role="group" aria-label="Resaltar según de dónde sale el dato"><span>Tocá para resaltar:</span>${Object.keys(ORIGEN).map(k => `<button type="button" class="o-${k}${foco === k ? ' on' : ''}" data-foco="${k}" aria-pressed="${foco === k}"><i></i>${k === 'r' ? 'Figura en el recibo' : k === 'd' ? 'Deducido por la app' : 'Cargado por vos'}</button>`).join('')}</div></div>
          ${fs.map(f => f.tipo ? montaje(f) : productividad(f, filas.indexOf(f))).join('')}<div class="bn-pie">${fs.some(pendiente) || fs.some(cambiado) ? `<button type="button" class="btn chico bn-cancelar" data-cancelar="${m}">Cancelar</button>` : fs.some(f => f.est && f.ya) ? `<button type="button" class="btn sec chico" data-cambiar="${filas.indexOf(fs.find(f => f.est && f.ya))}">Cambiar</button>` : ''}${fs.some(pendiente) ? `<button type="button" class="btn chico" data-ok="${m}">Guardar ${esc(nombreMes(m).split(' ')[0].toLowerCase())}</button>` : fs.every(f => f.ya) ? '<span class="bn-listo">✓ Guardado</span>' : '<span class="sub">Sin explicar</span>'}</div></section></div>`;
    };
    // el signo $ no se separa del número al cortar el renglón
    const pegar = h => h.replace(/\$ (?=\d)/g, '$$\u00a0');
    const pintar = () => {
      const tt = abierto ? ['Bonos de ' + nombreMes(abierto).toLowerCase(), 'De dónde sale cada peso'] : ['Mis bonos cobrados', 'De qué salió cada bono de tus recibos'];
      document.querySelectorAll('.cab-t').forEach(x => { const a = x.querySelector('b'), b = x.querySelector('small'); if (a) a.textContent = tt[0]; if (b) b.textContent = tt[1]; });
      const pend = filas.filter(pendiente), sin = filas.filter(f => !f.ya && !pendiente(f)).length;
      const pr = filas.filter(f => !f.tipo), mo = filas.filter(f => f.tipo), sum = (a, g) => a.reduce((t, f) => t + g(f), 0);
      const tp = sum(pr, f => f.c.monto), tm = sum(mo, f => f.c.monto), hs = sum(pr, f => f.est ? sum(f.partes, x => x.on && x.r ? x.r.cantidad : 0) : (f.ops[0] || (f.guardado || [])[0] || { cantidad: 0 }).cantidad);
      const meses = [...new Set(filas.map(f => f.mes))], max = Math.max(...meses.map(m => sum(filas.filter(f => f.mes === m), f => f.c.monto)));
      const kpi = (k, val, s) => `<section class="c kpi"><span class="k">${k}</span><div class="kv num">${val}</div><div class="ks">${s}</div></section>`;
      if (abierto) { cont.innerHTML = pegar(detalle(abierto, meses)); return; }
      const conPend = new Set(pend.map(f => f.mes)).size;
      cont.innerHTML = pegar(`<div class="bn-top">${volver}${sin ? `<span class="sub">${sin} sin explicar: no se ${sin === 1 ? 'guarda' : 'guardan'}.</span>` : ''}${conPend || agregar.length ? `<button class="btn chico" data-ok>${conPend > 1 ? 'Guardar los ' + conPend + ' meses' : conPend ? 'Guardar el mes que falta' : 'Guardar las tablas'}</button>` : '<span class="sub bn-listo">✓ Todo guardado</span>'}</div>
        <div class="bn-kpis">${kpi('Total en bonos', fmtPesos(tp + tm), 'En ' + meses.length + (meses.length === 1 ? ' mes' : ' meses') + ' · bruto')}${kpi('Productividad', fmtPesos(tp), pr.length + (pr.length === 1 ? ' bono' : ' bonos'))}${kpi('Montaje / desmontaje', fmtPesos(tm), mo.length + (mo.length === 1 ? ' bono' : ' bonos'))}${porEtapa ? kpi('Etapas cobradas', n1(hs), hs ? 'A ' + fmtPesos(tp / hs) + ' cada una en promedio' : 'Sin etapas') : kpi('Horas de bombeo', n1(hs) + ' h', hs ? 'A ' + fmtPesos(tp / hs) + ' por hora en promedio' : 'Sin horas')}</div>
        <div class="bn-lista">${meses.map(m => { const fs = filas.filter(f => f.mes === m), t = sum(fs, f => f.c.monto), falta = fs.some(pendiente); return `<section class="c bn-tj" data-ver="${m}"><div class="bn-cab"><div><h3>${esc(nombreMes(m))}</h3><span class="sub">Cobrado en ${cobradoEn(m)}</span></div><b class="num bn-tt">${fmtPesos(t)}</b></div>
          <div class="bn-bar"><i style="width:${Math.max(1, Math.round(t / max * 100))}%"></i></div>
          ${fs.map(f => `<div class="bn-tb"><div class="bn-st"><b>${f.tipo ? 'Montaje / desmontaje' : 'Productividad'}</b>${f.tipo ? estadoMontaje(f) : estadoDe(f)}<b class="num bn-m">${fmtPesos(f.c.monto)}</b></div>${(ds => ds.length ? `<div class="bn-ds">${ds.map(([k, x]) => `<div><small>${k}</small><b class="num">${esc(x)}</b></div>`).join('')}</div>` : '')(datosDe(f))}</div>`).join('')}
          <div class="bn-pie">${falta ? '<span class="bn-falta">Falta guardar</span>' : ''}<button type="button" class="btn sec chico" data-ver="${m}" aria-label="Ver detalle de ${esc(nombreMes(m).toLowerCase())}">Ver detalle ›</button></div></section>`; }).join('')}</div>`);
    };
    pintar();
    const repintar = () => {
      const y = window.scrollY, a = document.activeElement, k = a && cont.contains(a) && ['rg', 'prom', 'cuad', 'tramo', 'lug', 'foco'].find(n => a.dataset[n] != null), val = k && a.dataset[k];
      pintar(); window.scrollTo(0, y);
      const n = k && [...cont.querySelectorAll('[data-' + k + ']')].find(x => x.dataset[k] === val); if (n) n.focus({ preventScroll: true });
    };
    const parte = id => { const [i, j] = id.split('|'); return [filas[i], filas[i].partes[j], Number(i)]; };
    // al abrir un mes guardado los promedios vienen de la deducción anterior: apenas se cambia algo, los que no se tocaron se vuelven a deducir
    const tocar = f => f.partes.forEach(y => { if (y.suave) { y.prom = 0; y.suave = false; } });
    // mientras se mueve la barra solo cambian los resultados, así no se corta el arrastre
    const enVivo = (f, i, activo) => {
      const viva = cont.querySelector(`[data-sec="${i}"]`), t = document.createElement('div'); t.innerHTML = pegar(productividad(f, i));
      viva.querySelectorAll('[data-res]').forEach(x => { const n = t.querySelector(`[data-res="${x.dataset.res}"]`); if (n) x.innerHTML = n.innerHTML; });
      ['rg', 'prom'].forEach(k => viva.querySelectorAll(`[data-${k}]`).forEach(x => { const n = t.querySelector(`[data-${k}="${x.dataset[k]}"]`); if (n && x !== activo) x.value = n.getAttribute('value'); }));
    };
    cont.addEventListener('input', e => {
      if (e.target.dataset.rg == null) return;
      const [f, x, i] = parte(e.target.dataset.rg); tocar(f); x.mano = true; x.prom = Number(e.target.value); x.desde = null; calcular(f); enVivo(f, i, e.target);
    });
    cont.addEventListener('change', e => {
      const ds = e.target.dataset;
      if (ds.rg != null) return repintar();
      if (ds.prom != null) { const [f, x] = parte(ds.prom), n = SS.numAR(e.target.value); if (!(n >= 10 && n <= 24)) { SS.toast('Escribí las horas por día, de 10 a 24', true); return; } tocar(f); x.mano = true; x.prom = n; x.desde = null; calcular(f); repintar(); }
    });
    cont.addEventListener('click', e => {
      const t = s => e.target.closest('[data-' + s + ']');
      if (t('volver')) return abrir('');
      if (!e.target.closest('a')) { const ve = t('ver'); if (ve) return abrir(ve.dataset.ver); }
      const fo = t('foco'); if (fo) { foco = foco === fo.dataset.foco ? '' : fo.dataset.foco; return repintar(); }
      const ex = t('exp');
      if (ex) {
        const g = ex.parentNode, inf = g.nextElementSibling && g.nextElementSibling.classList.contains('bn-info') ? g.nextElementSibling : g.insertAdjacentElement('afterend', Object.assign(document.createElement('p'), { className: 'bn-info', hidden: true }));
        const abre = !ex.classList.contains('sel'); g.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
        ex.classList.toggle('sel', abre); inf.hidden = !abre; inf.textContent = ex.dataset.exp; return;
      }
      const mo = t('mon');
      if (mo) { const [i, d] = mo.dataset.mon.split('|'), f = filas[i], o = f.ops.find(x => x.tramo && x.tramo.desde === Number(d)); if (o === f.ops[0]) return; f.ops = [o].concat(f.ops.filter(x => x !== o)); f.ya = false; return repintar(); }
      const eo = t('etok');
      if (eo) {
        const f = filas[eo.dataset.etok], x = SS.numAR(cont.querySelector(`[data-etv="${eo.dataset.etok}"]`).value); if (!(x > 0)) return SS.toast('Escribí el valor de la etapa', true);
        const q = Math.round(f.c.monto / x * 2) / 2; if (!q || Math.abs(f.c.monto - q * x) > 0.6) return SS.toast(`Con ${fmtPesos(x)} darían ${SS.fmtN(r2(f.c.monto / x))} etapas. Probá con otro valor.`, true);
        const def = defs.find(b => SS.bonoPorEtapa(b) && b.valor === x) || defEtapa(x);
        f.ops = [{ def, tramo: null, cantidad: q, nueva: !defs.includes(def) }]; return repintar();
      }
      const cb = t('cambiar'); if (cb) { editar(filas[cb.dataset.cambiar]); return repintar(); }
      const au = t('auto'); if (au) { const f = filas[au.dataset.auto]; if (f.partes.every(x => x.on)) deducir(f); else { f.partes.forEach(x => { x.prom = 0; x.desde = null; x.def = null; x.mano = false; }); calcular(f); } return repintar(); }
      const cu = t('cuad');
      if (cu) {
        // una cuadrilla que no estaba en tus tablas se suma con los valores estimados
        const id = cu.dataset.cuad.split('|')[2], fx = cu.dataset.cuad.split('|')[1] === 'x' && filas[cu.dataset.cuad.split('|')[0]];
        if (fx && sinTabla(fx)) { const b = tablasCuad().find(x => String(x.id) === id), n = b ? nCuadrilla(b) : 0; if (n === fx.cu) return; fx.cu = n; fx.ya = false; return repintar(); }
        if (!defs.some(b => String(b.id) === id)) { const n = SS.cuadrillasQueFaltan(defs).find(b => String(b.id) === id); if (n) { defs.push(n); sumadas.add(n); } }
        if (cu.dataset.cuad.split('|')[1] === 'x') {
          const f = filas[cu.dataset.cuad.split('|')[0]], o = f.ops[0], def = defs.find(b => String(b.id) === id), tramo = def && def.tramos.find(q => q.desde === o.tramo.desde);
          if (!def || (f.eleg || o).def === def) return;
          if (def !== o.def && !tramo) return SS.toast('Esa tabla no tiene el tramo de ' + rango(o.tramo) + ' h', true);
          f.eleg = def === o.def ? null : { def, tramo, cantidad: o.cantidad }; f.ya = false; return repintar();
        }
      }
      if (cu) { const [f, x] = parte(cu.dataset.cuad); tocar(f); x.mano = true; x.def = defs.find(b => String(b.id) === cu.dataset.cuad.split('|')[2]); calcular(f); return repintar(); }
      const tr = t('tramo'); if (tr) { const [f, x] = parte(tr.dataset.tramo); if (x.r) x.def = x.r.def; tocar(f); x.mano = true; x.desde = Number(tr.dataset.tramo.split('|')[2]); x.prom = 0; calcular(f); return repintar(); }
      const sp = t('sep');
      if (sp) {
        const [f, x] = parte(sp.dataset.sep), antes = f.partes; f.sep = Object.assign({}, f.sep, { [x.lugar]: !!x.separa });
        f.partes = armar(f).map(n => { const v = antes.find(a => a.lugar === n.lugar); return Object.assign(n, v ? { on: v.on, def: v.def, prom: n.lugar === x.lugar ? 0 : v.prom, desde: n.lugar === x.lugar ? null : v.desde } : {}); });
        calcular(f); return repintar();
      }
      const ca = e.target.closest('[data-cancelar]');
      if (ca) {
        const del = filas.filter(f => f.mes === ca.dataset.cancelar && cambiado(f)); if (!del.length) return abrir('');   // sin cambios: vuelve a los meses
        del.forEach(deshacer);
        // las tablas estimadas que se sumaron al probar una cuadrilla se sacan si ya no las usa ningún mes
        sumadas.forEach(d => { if (!filas.some(f => (f.eleg && f.eleg.def === d) || (f.partes || []).some(x => x.def === d || (x.r && x.r.def === d)))) { const i = defs.indexOf(d); if (i >= 0) defs.splice(i, 1); sumadas.delete(d); } });
        SS.toast('Listo, quedó como estaba'); repintar(); const n = cont.querySelector('.bn-pie button'); if (n) n.focus({ preventScroll: true }); return;
      }
      const l = t('lug');
      if (l) {
        const [f, x] = parte(l.dataset.lug);
        if (x.on && f.partes.filter(y => y.on).length === 1) return SS.toast('Dejá al menos un lugar', true);
        // al sumar o sacar un lugar cambia el reparto: lo que se dedujo antes ya no vale
        x.on = !x.on; f.partes.forEach(y => { y.prom = 0; y.desde = null; y.mano = false; }); calcular(f); return repintar();
      }
      const ok = e.target.closest('[data-ok]'); if (!ok) return;
      const van = filas.filter(f => pendiente(f) && (!ok.dataset.ok || f.mes === ok.dataset.ok)), sel = van.map(f => f.est ? { f, ls: f.partes.filter(x => x.on && x.r).map(x => ({ o: x.r, nota: `${x.mano ? 'Elegido' : 'Deducido'} en ${etiqueta(x)}: ${n1(x.r.prom)} h por día, ${SS.fmtN(r2(x.r.dias))} días` })) } : { f, ls: [{ o: f.eleg || f.ops[0], nota: f.eleg ? ELEGIDA : f.cu && !f.tipo ? `Cuadrilla de ${f.cu}, elegida por vos` : 'Según el recibo' }] });
      const cn = cont.querySelector('[data-cancelar]'); if (cn) cn.disabled = true;   // mientras guarda no se puede deshacer
      SS.conBoton(ok, async () => {
        try {
        // lo que había de ese tipo de bono en ese mes se reemplaza, así no se suma dos veces
        const quedan = (perfil.bonos || []).filter(b => !van.some(f => f.mes === b.mes && f.tipo === esMontaje(nombreDe(b))));
        const bonos = quedan.concat(...sel.map(({ f, ls }) => ls.map(({ o, nota }) => ({ mes: f.mes, tipo: 'u:' + o.def.id, cantidad: o.cantidad, promedio: o.tramo ? o.tramo.desde : '', nota }))));
        if (bonos.length > 60) throw new Error('Se pueden guardar hasta 60 bonos. Borrá alguno viejo y probá de nuevo.');
        const nuevos = van.filter(f => !f.est && !f.eleg && f.ops[0].nueva).map(f => f.ops[0].def)
          .concat(sel.flatMap(({ ls }) => ls.map(x => x.o.def)).filter(b => estimada(b) && !defs.some(x => x.id === b.id))).filter((b, i, a) => a.findIndex(x => x.id === b.id) === i);
        // con la escala por días cargada, los valores sueltos de montaje que ya no usa ningún mes no hacen falta
        const escala = defs.some(SS.montajePorDias), sobra = b => escala && esMontaje(b.nombre) && !SS.montajePorDias(b) && !bonos.some(x => x.tipo === 'u:' + b.id);
        for (let i = defs.length - 1; i >= 0; i--) if (sobra(defs[i])) defs.splice(i, 1);
        const cambios = { misBonos: defs.concat(nuevos), bonos };
        if (cambios.misBonos.length > 10) throw new Error('Tenés más de 10 bonos en Mi perfil. Borrá alguno que no uses y probá de nuevo.');
        const pf = await SS.api('guardarPerfil', cambios);
        SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.misBonos ? pf : cambios); SS.guardarDatos();
        perfil = SS.D().perfil; defs.push(...nuevos); agregar = [];
        van.forEach(f => { f.ya = true; f.editar = false; fijar(f); }); sumadas.clear();
        SS.toast(sel.length ? sel.length + (sel.length === 1 ? ' bono guardado' : ' bonos guardados') : 'Tablas guardadas');
        if (!cont.isConnected) return;
        history.replaceState(null, '', '#bonos' + (abierto ? '?m=' + abierto : '')); repintar();
        } finally { if (cn) cn.disabled = false; }
      });
    });
  };
})();
