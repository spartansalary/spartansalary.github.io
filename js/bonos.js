/* Spartan Salary · bonos según tus recibos: con la tabla de cada bono (Mi perfil → Mis bonos) deduce de qué tramo y cuántas unidades
   salió lo que pagó cada recibo, y completa los bonos de esos meses.
   Las tablas pueden llegar en un enlace privado: #bonos?d=<base64url de [misBonos]>. Lo que va después de # no llega a ningún servidor. */
(function () {
  const { esc, nombreMes, fmtPesos } = SS;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const esMontaje = t => /MONTAJE/.test(norm(t));
  const r2 = n => Math.round(n * 100) / 100;

  /** Renglones de bonos de un recibo guardado (sin la paz social, que es fija). */
  SS.bonosDelRecibo = d => ((d && d.conceptos) || []).filter(c => c.g !== 'desc' && c.g !== 'tot' && c.monto > 0 && /\bBONO\b/.test(norm(c.nombre)) && !/PAZ\s*SOCIAL/.test(norm(c.nombre)));

  /** Tramos y valores que explican un importe. Con la cantidad del recibo, tiene que dar cantidad × valor. Sin la cantidad,
      importe ÷ valor tiene que dar un número con un solo decimal (o entero, si el bono es de valor fijo). */
  SS.deducirBono = (c, defs) => {
    const out = [];
    defs.filter(b => esMontaje(b.nombre) === esMontaje(c.nombre)).forEach(b => {
      const tabla = b.tramos && b.tramos.length;
      (tabla ? b.tramos : [{ valor: b.valor }]).forEach(t => {
        if (!(t.valor > 0)) return;
        const paso = tabla ? 10 : 1, n = Math.round(c.monto / t.valor * paso) / paso;
        // en un bono fijo la cantidad del recibo puede venir en 1 aunque se pague medio o doble: manda el importe
        const cant = tabla && c.cantidad > 0 ? c.cantidad : n, dif = Math.abs(c.monto - cant * t.valor);
        // el promedio por día no puede ser mayor que el total del mes: 6 h no entran en el tramo de 20
        if (cant > 0 && !(tabla && cant < t.desde) && dif <= (tabla && c.cantidad > 0 ? 2 : 0.6)) out.push({ def: b, tramo: tabla ? t : null, cantidad: cant, dif });
      });
    });
    return out.sort((a, b) => a.dif - b.dif);
  };

  const tasa = b => /mitad/i.test(b.como || '') ? 2 : 1;   // si el turno cobra la mitad, se bombeó el doble de lo que se paga
  /** Sin una cuenta exacta, el tramo más probable de cada tabla: con los días de bombeo del mes, el promedio por día que
      resulta de importe ÷ valor tiene que caer en ese mismo tramo. pref = la tabla con la que cerraron otros recibos. */
  SS.estimarBono = (c, defs, dias, pref) => {
    const out = [];
    if (!(dias > 0)) return out;
    defs.filter(b => b.tramos && b.tramos.length && !esMontaje(b.nombre)).forEach(b => b.tramos.forEach(t => {
      if (!(t.valor > 0)) return;
      const cant = Math.round(c.monto / t.valor * 1e5) / 1e5, prom = cant * tasa(b) / dias, h = t.hasta === '' || t.hasta == null ? Infinity : t.hasta;
      let lejos = prom < t.desde ? t.desde - prom : prom > h ? prom - h : 0;
      if (c.cantidad > 0) lejos += Math.abs(cant - c.cantidad) / c.cantidad * 20;
      if (lejos > 6) return;
      out.push({ def: b, tramo: t, cantidad: cant, prom: r2(prom), lejos, est: true, dias, orden: lejos - (b.id === pref ? 1 : 0) });
    }));
    return out.sort((a, b) => a.orden - b.orden).slice(0, 6);
  };
  const diasPozo = mes => (SS.D().dias || []).filter(d => d.fecha.slice(0, 7) === mes && (['pozo', 'subida', 'bajada'].includes(d.clase) || (d.alojamiento && d.alojamiento !== 'casa')));
  // la operadora no se muestra: "Ypf laje 46" queda "Laje 46" (si solo dice la operadora, se deja como está)
  const lugarDe = d => { const l = String(d.lugar || '').trim(), c = l.replace(/\bypf\b[\s\-–·:,]*/ig, '').trim() || l; return c.charAt(0).toUpperCase() + c.slice(1); };
  /** Lugares cargados en los días de pozo de un mes, con sus fechas: [{ lugar, fechas: '16 al 18, 25 al 27' }] ('' = sin lugar). */
  const lugares = mes => {
    const g = {};
    diasPozo(mes).slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(d => { const l = lugarDe(d); (g[l] = g[l] || []).push(Number(d.fecha.slice(8))); });
    return Object.keys(g).map(l => {
      const r = []; g[l].forEach(n => { const u = r[r.length - 1]; if (u && n === u[1] + 1) u[1] = n; else r.push([n, n]); });
      return { lugar: l, fechas: r.map(([a, b]) => a === b ? a : a + ' al ' + b).join(', ') };
    });
  };
  SS.lugaresDelMes = mes => lugares(mes).filter(x => x.lugar).map(x => x.lugar + ' (' + x.fechas + ')').join(' · ');
  /** Las tablas se llaman solo por la cantidad de gente ("Cuadrilla de 16"): el lugar sale de los días cargados, no de la operadora. */
  const corto = n => String(n || '').replace(/^Productividad cuadrilla (\d+)\b.*$/i, 'Cuadrilla de $1');
  SS.nombresBonos = () => {
    const pf = (SS.estado.datos || {}).perfil;
    if (!pf || !(pf.misBonos || []).some(b => corto(b.nombre) !== b.nombre)) return false;
    pf.misBonos = pf.misBonos.map(b => Object.assign({}, b, { nombre: corto(b.nombre) }));
    return true;
  };
  SS.limpiarBonos = async () => { if (SS.nombresBonos()) { SS.guardarDatos(); await SS.api('guardarPerfil', { misBonos: SS.D().perfil.misBonos }); } };
  /** Días de bombeo posibles de un mes según el calendario: los días de pozo, y los de subida y bajada en proporción a sus horas.
      Con una lista de lugares, solo los días en esos lugares. */
  SS.diasBombeo = (mes, solo) => {
    const m = t => { const [a, b] = String(t).split(':').map(Number); return a + (b || 0) / 60; };
    const t = diasPozo(mes).filter(d => !solo || solo.includes(lugarDe(d))).reduce((s, d) => {
      const h = (d.tramos || []).filter(x => x.tipo !== 'descanso').reduce((a, x) => { const i = m(x.desde); let f = m(x.hasta); if (f <= i) f += 24; return a + f - i; }, 0);
      return s + Math.min(1, h / 16);
    }, 0);
    return Math.round(t * 2) / 2;
  };
  const valorU = (def, b) => SSMotor.valorBono(def, b.promedio !== '' && b.promedio != null ? Number(b.promedio) : b.cantidad);
  /** Lo que guarda la nota de un bono aproximado: los días de bombeo (de ahí sale el promedio por día) y los lugares. */
  const leerNota = b => { const m = /^Deducido con (?:[\d.,]+ h por día, )?([\d.,]+) días de bombeo(?: en (.+))?$/.exec((b && b.nota) || ''); return m && { dias: SS.numAR(m[1]), en: m[2] || '' }; };
  const n1 = n => SS.fmtN(Math.round(n * 10) / 10);
  /** De qué sale cada bono cargado en un mes, en texto (para el control del recibo). */
  SS.bonosDeMes = (mes, montaje) => {
    const pf = SS.D().perfil || {};
    return (pf.bonos || []).filter(b => b.mes === mes).map(b => {
      const def = (pf.misBonos || []).find(x => 'u:' + x.id === b.tipo); if (!def || esMontaje(def.nombre) !== !!montaje) return '';
      const n = leerNota(b), t = (def.tramos || []).find(x => x.desde === Number(b.promedio));
      const porDia = montaje ? '' : n && n.dias > 0 ? ` · promedio ${n1(b.cantidad * tasa(def) / n.dias)} h bombeadas por día (aproximado)` : t && def.tramos.length > 1 ? ` · tramo de ${rango(t)} h por día` : '';
      return `${montaje ? '' : corto(def.nombre) + ': '}${SS.fmtN(r2(b.cantidad))}${montaje ? '' : ' h'} × ${fmtPesos(valorU(def, b))}${porDia}`;
    }).filter(Boolean);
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
    const filas = [];
    recs.filter(r => !SS.esSAC(r.periodo)).sort((a, b) => b.periodo.localeCompare(a.periodo)).forEach(r => {
      SS.bonosDelRecibo(r.datos).forEach(c => {
        const ops = SS.deducirBono(c, defs);
        const tipo = esMontaje(c.nombre), deEse = (perfil.bonos || []).filter(b => b.mes === r.periodo && esMontaje(nombreDe(b)) === tipo);
        const ya = deEse.length > 0 && Math.abs(deEse.reduce((t, b) => t + valorDe(b), 0) - c.monto) <= Math.max(2, c.monto * 0.001);
        // montaje con un valor que no está en ninguna tabla (cambió en el año): se deduce de importe ÷ cantidad
        if (tipo && !ops.length && !ya && c.cantidad > 0) { const valor = r2(c.monto / c.cantidad); ops.push({ def: { id: 9e9 + Math.round(valor * 100), nombre: 'Montaje / desmontaje ' + fmtPesos(valor), unidad: 'montajes', como: 'Deducido de tus recibos', criterio: '', valor, tramos: [] }, tramo: null, cantidad: c.cantidad, nueva: true }); }
        filas.push({ mes: r.periodo, c, tipo, ops, ya, guardado: ya ? deEse : [], est: !tipo && !ops.length });
      });
    });
    const volver = '<a class="btn sec" href="#perfil?ver=bonos">Mis tablas de bonos</a>';
    if (!filas.length || !defs.length) {
      cont.innerHTML = `<section class="c"><h3>${defs.length ? 'No hay bonos en tus recibos' : 'Primero cargá la tabla de tu bono'}</h3><p class="sub">${defs.length ? 'Ningún recibo cargado trae un renglón de bono.' : 'En Mi perfil → Mis bonos cargá cuánto pagan por cada tramo. Con eso la app deduce lo que te pagaron cada mes.'}</p>${volver}</section>`;
      return;
    }
    const conDias = [...new Set(filas.filter(f => !f.tipo).map(f => f.mes))];
    if (conDias.length) { try { await SS.diasDeMeses(conDias); } catch (e) { SS.toast(e.message, true); } }
    if (!cont.isConnected) return;
    // los que no dan justo se estiman con los días de bombeo del calendario; se prefiere la tabla con la que cerraron otros meses
    const votos = {}; filas.forEach(f => { if (!f.tipo && f.ops.length === 1) votos[f.ops[0].def.id] = (votos[f.ops[0].def.id] || 0) + 1; });
    const pref = Number(Object.keys(votos).sort((a, b) => votos[b] - votos[a])[0]) || null;
    // con el promedio de horas por día se sabe el tramo de cada tabla, y los días salen de la cuenta; sin él, se parte de los días del calendario
    const diasDe = f => { const o = f.ops[f.sel || 0]; if (f.prom && o) f.dias = r2(o.cantidad * tasa(o.def) / f.prom); };
    const estimar = f => {
      const antes = (f.ops[f.sel || 0] || {}).def; f.sel = 0;
      if (!f.prom) { f.ops = SS.estimarBono(f.c, defs, f.dias, pref); return; }
      f.ops = defs.filter(b => !esMontaje(b.nombre)).map(b => { const t = (b.tramos || []).filter(x => x.valor > 0 && f.prom >= x.desde).sort((a, b) => b.desde - a.desde)[0]; return t && { def: b, tramo: t, cantidad: Math.round(f.c.monto / t.valor * 1e5) / 1e5, est: true }; }).filter(Boolean);
      const j = f.ops.findIndex(o => antes ? o.def.id === antes.id : o.def.id === pref); if (j > 0) f.sel = j;
      diasDe(f);
    };
    filas.filter(f => !f.tipo).forEach(f => {
      f.lug = lugares(f.mes); f.solo = f.lug.map(x => x.lugar);
      const g = f.guardado[0], m = leerNota(g);
      if (m) { f.est = true; f.dias = m.dias; if (m.en) { const e = m.en.split(' y '), s = f.solo.filter(x => e.includes(x)); if (s.length) f.solo = s; } }
      else f.dias = SS.diasBombeo(f.mes);
      if (!f.est) return;
      if (f.ya && g) {
        // lo guardado se muestra tal cual, y al tocar "Cambiar" se puede volver a deducir
        const def = defDe(g), t = def && (def.tramos || []).find(x => x.desde === Number(g.promedio));
        if (def) f.ops = [{ def, tramo: t || null, cantidad: g.cantidad, dias: f.dias, prom: r2(g.cantidad * tasa(def) / f.dias), est: true }];
      } else estimar(f);
    });

    const dato = (k, val, sub) => `<div class="bn-d"><span>${k}</span><b class="num">${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const productividad = (f, i) => {
      const o = f.ops[f.sel || 0], lug = f.lug || [];
      const lugTxt = lug.length ? lug.map(x => `<span class="bn-lug${f.est && !f.solo.includes(x.lugar) ? ' no' : ''}">📍 ${esc(x.lugar || 'Sin lugar cargado')} <small>${x.fechas}</small></span>`).join('') : '<span class="sub">No tenés días de pozo cargados ese mes.</span>';
      const estado = !o ? '<span class="bn-est mal">Sin explicar</span>' : f.est ? '<span class="bn-est ap">Aproximado</span>' : '<span class="bn-est ok">Cierra justo</span>';
      let h = `<div class="bn-sec"><div class="bn-st"><b>Productividad</b>${estado}<b class="num bn-m">${fmtPesos(f.c.monto)}</b></div><div class="bn-lugs">${lugTxt}</div>`;
      if (f.editar || (f.est && !f.ya)) {
        h += `<div class="bn-ed">${lug.length > 1 ? `<span class="k">¿En qué lugares se bombeó con tu cuadrilla?</span><div class="chips">${lug.map((x, j) => `<button type="button" class="chip${f.solo.includes(x.lugar) ? ' on' : ''}" data-lug="${i}|${j}" aria-pressed="${f.solo.includes(x.lugar)}">${esc(x.lugar || 'Sin lugar')} · ${x.fechas}</button>`).join('')}</div>` : ''}
          <div class="bn-ed2"><label class="campo"><span>Horas bombeadas por día</span><input class="in num" inputmode="decimal" data-prom="${i}" value="${o ? n1(f.prom || o.cantidad * tasa(o.def) / f.dias) : ''}" placeholder="Ej: 17,1"></label>
          <label class="campo"><span>Cuadrilla y tramo</span><select class="in" data-op="${i}"${f.ops.length ? '' : ' disabled'}>${f.ops.map((x, j) => `<option value="${j}"${j === (f.sel || 0) ? ' selected' : ''}>${esc(x.def.nombre)} · ${rango(x.tramo)} h · ${fmtPesos(x.tramo.valor)}</option>`).join('') || '<option>Ningún tramo coincide</option>'}</select></label></div></div>`;
      }
      if (!o) return h + `<p class="sub bn-nota">Escribí cuántas horas se bombearon por día en promedio y la app busca el tramo.</p></div>`;
      const val = o.tramo ? o.tramo.valor : o.def.valor, eq = o.cantidad * tasa(o.def);
      let prom = f.prom || (f.dias > 0 ? eq / f.dias : 0);
      const fuera = o.tramo && prom && (prom < o.tramo.desde || (o.tramo.hasta !== '' && o.tramo.hasta != null && prom > o.tramo.hasta + .01));
      if (!f.est && fuera) prom = 0;   // cerró justo: manda el tramo de la tabla, no los días del calendario
      h += `<div class="bn-g">${dato('Horas bombeadas', prom ? n1(prom) + ' h' : o.tramo ? rango(o.tramo) + ' h' : '–', 'por día, en promedio')}${dato('Cuadrilla', esc(String(o.def.nombre).replace(/^Cuadrilla de /, '')), /^Cuadrilla de/.test(o.def.nombre) ? 'personas' : '')}${dato('Tus horas', n1(o.cantidad) + ' h', 'las que te pagan')}${tasa(o.def) === 2 ? dato('Total bombeado', n1(eq) + ' h', 'entre los dos turnos') : ''}${dato('Días', n1(f.dias || 0), f.est ? 'con bombeo' : 'de pozo')}${dato('Valor hora', fmtPesos(val), o.tramo ? 'tramo ' + rango(o.tramo) : '')}</div>`;
      if (o.tramo && o.def.tramos.length > 1) h += `<div class="bn-tr" aria-label="Tabla de ${esc(o.def.nombre)}">${o.def.tramos.map(t => `<div${t === o.tramo || t.desde === o.tramo.desde ? ' class="on"' : ''}><small>${rango(t)} h</small><b class="num">${fmtPesos(t.valor)}</b></div>`).join('')}</div>`;
      h += `<p class="bn-cta">${SS.fmtN(r2(o.cantidad))} h × ${fmtPesos(val)} = <b>${fmtPesos(o.cantidad * val)}</b></p>`;
      if (f.est) h += `<p class="sub bn-nota">Las horas salen de lo que te pagaron, porque el recibo no da justo con la tabla.${fuera ? ` El promedio por día queda cerca del tramo, no adentro: revisá los lugares o las horas.` : ''}</p>`;
      if (f.est && f.ya && !f.editar) h += `<button type="button" class="btn sec chico" data-cambiar="${i}">Cambiar horas por día, lugar o cuadrilla</button>`;
      return h + '</div>';
    };
    const montaje = f => {
      const o = f.ops[0] || (f.guardado[0] && defDe(f.guardado[0]) ? { def: defDe(f.guardado[0]), cantidad: f.guardado[0].cantidad } : null);
      return `<div class="bn-sec"><div class="bn-st"><b>Montaje / desmontaje</b>${o ? '<span class="bn-est ok">Cierra justo</span>' : '<span class="bn-est mal">Sin explicar</span>'}<b class="num bn-m">${fmtPesos(f.c.monto)}</b></div>
        ${o ? `<p class="bn-cta">${SS.fmtN(o.cantidad)} × ${fmtPesos(o.def.valor)} = <b>${fmtPesos(o.cantidad * o.def.valor)}</b></p>` : '<p class="sub bn-nota">Ningún valor de tus tablas da ese importe.</p>'}</div>`;
    };
    const pendiente = f => (!f.ya || f.editar) && f.ops.length > 0;
    const pintar = () => {
      const pend = filas.filter(pendiente), sin = filas.filter(f => !f.ops.length && !f.ya).length;
      const pr = filas.filter(f => !f.tipo), mo = filas.filter(f => f.tipo), sum = (a, g) => a.reduce((t, f) => t + g(f), 0);
      const tp = sum(pr, f => f.c.monto), tm = sum(mo, f => f.c.monto), hs = sum(pr, f => (f.ops[f.sel || 0] || {}).cantidad || 0);
      const meses = [...new Set(filas.map(f => f.mes))], max = Math.max(...meses.map(m => sum(filas.filter(f => f.mes === m), f => f.c.monto)));
      const kpi = (k, val, s) => `<section class="c kpi"><span class="k">${k}</span><div class="kv num">${val}</div><div class="ks">${s}</div></section>`;
      const conPend = new Set(pend.map(f => f.mes)).size;
      cont.innerHTML = `<div class="bn-top">${volver}${sin ? `<span class="sub">${sin} sin explicar: no se ${sin === 1 ? 'guarda' : 'guardan'}.</span>` : ''}${conPend > 1 || (agregar.length && !conPend) ? `<button class="btn chico" data-ok>${conPend ? 'Guardar los ' + conPend + ' meses' : 'Guardar las tablas'}</button>` : conPend ? '' : '<span class="sub bn-listo">✓ Todo guardado</span>'}</div>
        <div class="bn-kpis">${kpi('Total en bonos', fmtPesos(tp + tm), 'En ' + meses.length + (meses.length === 1 ? ' mes' : ' meses') + ' · bruto')}${kpi('Productividad', fmtPesos(tp), pr.length + (pr.length === 1 ? ' bono' : ' bonos'))}${kpi('Montaje / desmontaje', fmtPesos(tm), mo.length + (mo.length === 1 ? ' bono' : ' bonos'))}${kpi('Horas de bombeo', n1(hs) + ' h', hs ? 'A ' + fmtPesos(tp / hs) + ' por hora en promedio' : 'Sin horas')}</div>
        <div class="bn-meses">${meses.map(m => { const fs = filas.filter(f => f.mes === m), t = sum(fs, f => f.c.monto); return `<section class="c bn-mes" data-mes="${m}"><div class="bn-cab"><div><h3>${esc(nombreMes(m))}</h3><span class="sub">Cobrado en el recibo de ${esc(nombreMes(SS.masMeses(m, SS.desfasePago())).toLowerCase())}</span></div><div class="bn-tot"><b class="num">${fmtPesos(t)}</b><a href="#recibo?m=${m}">Ver recibo</a></div></div>
          <div class="bn-bar"><i style="width:${Math.max(1, Math.round(t / max * 100))}%"></i></div>${fs.map(f => f.tipo ? montaje(f) : productividad(f, filas.indexOf(f))).join('')}${fs.some(pendiente) ? `<div class="bn-pie">${fs.some(f => f.editar) ? `<button type="button" class="btn sec chico" data-cancelar="${m}">Cancelar</button>` : ''}<button type="button" class="btn chico" data-ok="${m}">Guardar ${esc(nombreMes(m).split(' ')[0].toLowerCase())}</button></div>` : ''}</section>`; }).join('')}</div>`;
    };
    pintar();
    const repintar = () => { const y = window.scrollY; pintar(); window.scrollTo(0, y); };
    cont.addEventListener('change', e => {
      const ds = e.target.dataset;
      if (ds.op != null) { const f = filas[ds.op]; f.sel = Number(e.target.value); diasDe(f); repintar(); }
      if (ds.prom != null) { const f = filas[ds.prom], n = SS.numAR(e.target.value); if (!(n > 0 && n <= 24)) { SS.toast('Escribí las horas por día, de 1 a 24', true); return; } f.prom = n; estimar(f); repintar(); }
    });
    cont.addEventListener('click', e => {
      const cb = e.target.closest('[data-cambiar]');
      if (cb) {
        const f = filas[cb.dataset.cambiar], a = f.ops[0]; f.antes = { ops: f.ops, dias: f.dias, solo: f.solo, prom: f.prom, sel: 0 }; f.editar = true; estimar(f);
        const j = f.ops.findIndex(o => a && o.def.id === a.def.id && a.tramo && o.tramo.desde === a.tramo.desde); if (j > 0) f.sel = j;
        return repintar();
      }
      const ca = e.target.closest('[data-cancelar]');
      if (ca) { filas.filter(f => f.mes === ca.dataset.cancelar && f.editar).forEach(f => { Object.assign(f, f.antes); f.editar = false; }); return repintar(); }
      const l = e.target.closest('[data-lug]');
      if (l) {
        const [i, j] = l.dataset.lug.split('|').map(Number), f = filas[i], x = f.lug[j].lugar;
        const s = f.solo.includes(x) ? f.solo.filter(y => y !== x) : f.solo.concat([x]);
        if (!s.length) return SS.toast('Dejá al menos un lugar', true);
        f.solo = s; f.prom = 0; f.dias = SS.diasBombeo(f.mes, s); estimar(f); return repintar();
      }
      const ok = e.target.closest('[data-ok]'); if (!ok) return;
      const van = filas.filter(f => pendiente(f) && (!ok.dataset.ok || f.mes === ok.dataset.ok)), sel = van.map(f => Object.assign({ op: f.ops[f.sel || 0] }, f));
      SS.conBoton(ok, async () => {
        // lo que había de ese tipo de bono en ese mes se reemplaza, así no se suma dos veces
        const quedan = (perfil.bonos || []).filter(b => !sel.some(f => f.mes === b.mes && f.tipo === esMontaje(nombreDe(b))));
        const nota = f => ('Deducido con ' + n1(f.op.cantidad * tasa(f.op.def) / f.dias) + ' h por día, ' + SS.fmtN(r2(f.dias)) + ' días de bombeo' + (f.solo.length < f.lug.length ? ' en ' + f.solo.join(' y ') : '')).slice(0, 80);
        const bonos = quedan.concat(sel.map(f => ({ mes: f.mes, tipo: 'u:' + f.op.def.id, cantidad: f.op.cantidad, promedio: f.op.tramo ? f.op.tramo.desde : '', nota: f.est ? nota(f) : 'Según el recibo' })));
        const nuevos = sel.filter(f => f.op.nueva).map(f => f.op.def).filter((b, i, a) => a.findIndex(x => x.id === b.id) === i);
        const cambios = { misBonos: defs.concat(nuevos), bonos };
        if (cambios.misBonos.length > 10) throw new Error('Tenés más de 10 bonos en Mi perfil. Borrá alguno que no uses y probá de nuevo.');
        const pf = await SS.api('guardarPerfil', cambios);
        SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.misBonos ? pf : cambios); SS.guardarDatos();
        perfil = SS.D().perfil; defs.push(...nuevos); agregar = [];
        van.forEach((f, i) => { f.ops = [sel[i].op]; f.sel = 0; f.ya = true; f.editar = false; });
        SS.toast(sel.length ? sel.length + (sel.length === 1 ? ' bono guardado' : ' bonos guardados') : 'Tablas guardadas');
        if (!cont.isConnected) return;
        history.replaceState(null, '', '#bonos'); repintar();
      });
    });
  };
})();
