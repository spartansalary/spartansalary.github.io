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
  /** Dónde estuviste ese mes: los lugares que cargaste en los días de pozo, con sus fechas. */
  SS.lugaresDelMes = mes => {
    const g = {};
    diasPozo(mes).slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(d => { const l = String(d.lugar || '').trim(); if (l) (g[l] = g[l] || []).push(Number(d.fecha.slice(8))); });
    return Object.keys(g).map(l => {
      const r = []; g[l].forEach(n => { const u = r[r.length - 1]; if (u && n === u[1] + 1) u[1] = n; else r.push([n, n]); });
      return l + ' (' + r.map(([a, b]) => a === b ? a : a + ' al ' + b).join(', ') + ')';
    }).join(' · ');
  };
  /** Las tablas se llaman solo por la cantidad de gente ("Cuadrilla de 16"): el lugar sale de los días cargados, no de la operadora. */
  SS.limpiarBonos = async () => {
    const pf = SS.D().perfil || {}, corto = n => String(n || '').replace(/^Productividad cuadrilla (\d+)\b.*$/i, 'Cuadrilla de $1');
    if (!(pf.misBonos || []).some(b => corto(b.nombre) !== b.nombre)) return;
    pf.misBonos = pf.misBonos.map(b => Object.assign({}, b, { nombre: corto(b.nombre) })); SS.guardarDatos();
    await SS.api('guardarPerfil', { misBonos: pf.misBonos });
  };
  /** Días de bombeo posibles de un mes según el calendario: los días de pozo, y los de subida y bajada en proporción a sus horas. */
  SS.diasBombeo = mes => {
    const m = t => { const [a, b] = String(t).split(':').map(Number); return a + (b || 0) / 60; };
    const t = diasPozo(mes).reduce((s, d) => {
      const h = (d.tramos || []).filter(x => x.tipo !== 'descanso').reduce((a, x) => { const i = m(x.desde); let f = m(x.hasta); if (f <= i) f += 24; return a + f - i; }, 0);
      return s + Math.min(1, h / 16);
    }, 0);
    return Math.round(t * 2) / 2;
  };
  /** De qué sale cada bono cargado en un mes, en texto (para el control del recibo). */
  SS.bonosDeMes = (mes, montaje) => {
    const pf = SS.D().perfil || {};
    return (pf.bonos || []).filter(b => b.mes === mes).map(b => {
      const def = (pf.misBonos || []).find(x => 'u:' + x.id === b.tipo); if (!def || esMontaje(def.nombre) !== !!montaje) return '';
      const v = SSMotor.valorBono(def, b.promedio !== '' && b.promedio != null ? Number(b.promedio) : b.cantidad);
      return `${def.nombre}: ${SS.fmtN(r2(b.cantidad))} × ${fmtPesos(v)}${/^Deducido/.test(b.nota || '') ? ' · ' + b.nota.charAt(0).toLowerCase() + b.nota.slice(1) : ''}`;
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
  const texto = o => `<b>${esc(o.def.nombre)}</b> · ${SS.fmtN(o.cantidad)} ${esc(o.def.unidad || 'unidades')} × ${fmtPesos(o.tramo ? o.tramo.valor : o.def.valor)}${o.tramo ? ` <small>(tramo de ${rango(o.tramo)})</small>` : ''}`;

  SS.pantallas.bonos = async p => {
    let nuevas;
    try { nuevas = leerEnlace(p.d); } catch (_) { SS.toast('El enlace de los bonos no es válido', true); location.hash = 'perfil'; return; }
    const v = SS.pintar('bonos', 'Bonos según tus recibos', 'De qué salió cada bono que cobraste', '<div id="bnc"><div class="esqueleto" style="height:340px"></div></div>');
    let recs = [];
    try { recs = await SS.api('recibos'); } catch (e) { SS.toast(e.message, true); }
    const cont = v.querySelector('#bnc'); if (!cont) return;
    const perfil = SS.D().perfil || {}, mios = perfil.misBonos || [];
    const agregar = nuevas.filter(n => !mios.some(b => b.id === n.id));
    const defs = mios.concat(agregar);
    const nombreDe = b => (defs.find(x => 'u:' + x.id === b.tipo) || { nombre: b.tipo }).nombre;
    const valorDe = b => { const def = defs.find(x => 'u:' + x.id === b.tipo); return def ? r2(b.cantidad * SSMotor.valorBono(def, b.promedio !== '' && b.promedio != null ? Number(b.promedio) : b.cantidad)) : 0; };
    const filas = [];
    recs.filter(r => !SS.esSAC(r.periodo)).sort((a, b) => a.periodo.localeCompare(b.periodo)).forEach(r => {
      SS.bonosDelRecibo(r.datos).forEach(c => {
        const ops = SS.deducirBono(c, defs);
        const tipo = esMontaje(c.nombre), deEse = (perfil.bonos || []).filter(b => b.mes === r.periodo && esMontaje(nombreDe(b)) === tipo);
        const ya = deEse.length > 0 && Math.abs(deEse.reduce((t, b) => t + valorDe(b), 0) - c.monto) <= Math.max(2, c.monto * 0.001);
        // montaje con un valor que no está en ninguna tabla (cambió en el año): se deduce de importe ÷ cantidad
        if (tipo && !ops.length && !ya && c.cantidad > 0) { const valor = r2(c.monto / c.cantidad); ops.push({ def: { id: 9e9 + Math.round(valor * 100), nombre: 'Montaje / desmontaje ' + fmtPesos(valor), unidad: 'montajes', como: 'Deducido de tus recibos', criterio: '', valor, tramos: [] }, tramo: null, cantidad: c.cantidad, nueva: true }); }
        filas.push({ mes: r.periodo, c, tipo, ops, ya });
      });
    });
    const volver = '<a class="btn sec" href="#perfil">Volver a mi perfil</a>';
    if (!filas.length || !defs.length) {
      cont.innerHTML = `<section class="c"><h3>${defs.length ? 'No hay bonos en tus recibos' : 'Primero cargá la tabla de tu bono'}</h3><p class="sub">${defs.length ? 'Ningún recibo cargado trae un renglón de bono.' : 'En Mi perfil → Mis bonos cargá cuánto pagan por cada tramo. Con eso la app deduce lo que te pagaron cada mes.'}</p>${volver}</section>`;
      return;
    }
    // los que no dan justo se estiman con los días de bombeo del calendario; se prefiere la tabla con la que cerraron otros meses
    const faltan = filas.filter(f => !f.ya && !f.ops.length && !f.tipo), conDias = filas.filter(f => !f.tipo);
    if (conDias.length) { try { await SS.diasDeMeses([...new Set(conDias.map(f => f.mes))]); } catch (e) { SS.toast(e.message, true); } }
    const votos = {}; filas.forEach(f => { if (!f.tipo && f.ops.length === 1) votos[f.ops[0].def.id] = (votos[f.ops[0].def.id] || 0) + 1; });
    const pref = Number(Object.keys(votos).sort((a, b) => votos[b] - votos[a])[0]) || null;
    faltan.forEach(f => { f.dias = SS.diasBombeo(f.mes); f.est = true; f.ops = SS.estimarBono(f.c, defs, f.dias, pref); });
    const cuenta = o => `${SS.fmtN(r2(o.cantidad))} ${esc(o.def.unidad || 'unidades')} × ${fmtPesos(o.tramo ? o.tramo.valor : o.def.valor)}`;
    const detalle = (f, i) => {
      if (f.ya && !f.ops.length) return SS.bonosDeMes(f.mes, f.tipo).map(esc).join('<br>');
      const o = f.ops[f.sel || 0];
      const dias = f.est ? `<label class="bn-dias"><span>Días con bombeo</span><input class="in num" inputmode="decimal" data-dias="${i}" value="${String(f.dias).replace('.', ',')}"></label>` : '';
      if (!o) return dias + (f.est ? 'Con esos días no sale ningún tramo de tus tablas. Probá con otra cantidad de días.' : 'Ningún valor de tus tablas da ese importe.');
      const lista = f.ops.length > 1 ? `<select class="in" data-op="${i}">${f.ops.map((x, j) => `<option value="${j}"${j === (f.sel || 0) ? ' selected' : ''}>${esc(x.def.nombre)} · ${cuenta(x)}${x.tramo ? ' (' + rango(x.tramo) + ')' : ''}</option>`).join('')}</select>` : '';
      return dias + (lista || texto(o)) + (f.est ? `<small class="bn-exp">${fmtPesos(f.c.monto)} ÷ ${fmtPesos(o.tramo.valor)} = ${SS.fmtN(r2(o.cantidad))} h tuyas${tasa(o.def) === 2 ? ` (${SS.fmtN(r2(o.cantidad * 2))} h bombeadas entre los dos turnos)` : ''}. En ${SS.fmtN(o.dias)} días son ${SS.fmtN(o.prom)} h por día${o.lejos > 0 ? `, cerca del tramo de ${rango(o.tramo)}` : `, dentro del tramo de ${rango(o.tramo)}`}.</small>` : '');
    };
    const fila = (f, i) => `<b>Horas de ${esc(nombreMes(f.mes).toLowerCase())}</b>${f.ya ? ' <span class="pl-aviso" style="color:var(--acc)">Ya está cargado</span>' : f.est ? ' <span class="pl-aviso">Deducción aproximada</span>' : f.ops.length > 1 ? ' <span class="pl-aviso">Hay más de una opción: elegí cuál</span>' : ''}
        <div class="pl-cmp"><span class="k">Recibo</span><div>${esc(f.c.nombre)}${f.c.cantidad ? ' · ' + SS.fmtN(f.c.cantidad) : ''} · <b class="num">${fmtPesos(f.c.monto, true)}</b></div></div>
        ${f.tipo ? '' : `<div class="pl-cmp"><span class="k">Lugar</span><div>${esc(SS.lugaresDelMes(f.mes)) || '<span class="sub">Sin lugar cargado en los días de pozo</span>'}</div></div>`}
        <div class="pl-cmp"><span class="k">Sale de</span><div>${detalle(f, i)}</div></div>`;
    const pend = filas.filter(f => !f.ya), exactos = pend.filter(f => !f.est).length;
    cont.innerHTML = `<section class="c">
      <p class="sub" style="margin-top:0">${pend.length ? `<b>${exactos}</b> ${exactos === 1 ? 'sale justo' : 'salen justo'} de tus tablas y <b>${pend.length - exactos}</b> ${pend.length - exactos === 1 ? 'es una deducción aproximada' : 'son deducciones aproximadas'} con tus días de pozo. En las aproximadas la app toma el importe del recibo, así que no sirven para controlar si te pagaron bien ese bono.` : '<b>Listo, todos los bonos de tus recibos están cargados.</b>'}</p>
      <div class="pl-lista">${filas.map((f, i) => `<div class="pl-fila${f.est ? ' pl-dudoso' : ''}"><input type="checkbox" data-i="${i}"${f.ya || !f.ops.length ? ' disabled' : ''}${f.ya || (f.ops.length && (f.est || f.ops.length === 1)) ? ' checked' : ''} aria-label="Completar el bono de ${esc(nombreMes(f.mes))}"><div style="min-width:0;flex:1" data-det="${i}">${fila(f, i)}</div></div>`).join('')}</div>
      <div class="acciones">${volver}${pend.length || agregar.length ? `<button class="btn" data-ok>${pend.length ? 'Completar los marcados' : 'Guardar las tablas'}</button>` : ''}</div></section>`;
    const repintar = i => { const f = filas[i], c = cont.querySelector(`[data-i="${i}"]`); cont.querySelector(`[data-det="${i}"]`).innerHTML = fila(f, i); c.disabled = !f.ops.length; c.checked = !!f.ops.length; };
    cont.addEventListener('change', e => {
      const ds = e.target.dataset;
      if (ds.op != null) { filas[ds.op].sel = Number(e.target.value); repintar(Number(ds.op)); }
      if (ds.dias != null) { const f = filas[ds.dias], n = SS.numAR(e.target.value); if (!(n > 0 && n <= 31)) { SS.toast('Escribí los días, de 1 a 31', true); return; } f.dias = n; f.sel = 0; f.ops = SS.estimarBono(f.c, defs, n, pref); repintar(Number(ds.dias)); }
    });
    if (!pend.length && !agregar.length) return;
    cont.querySelector('[data-ok]').addEventListener('click', ev => {
      const sel = [...cont.querySelectorAll('[data-i]:checked:not(:disabled)')].map(x => { const f = filas[Number(x.dataset.i)]; return Object.assign({ op: f.ops[f.sel || 0] }, f); });
      if (!sel.length && !agregar.length) return SS.toast('No marcaste ningún bono', true);
      SS.conBoton(ev.currentTarget, async () => {
        // lo que había de ese tipo de bono en ese mes se reemplaza, así no se suma dos veces
        const quedan = (perfil.bonos || []).filter(b => !sel.some(f => f.mes === b.mes && f.tipo === esMontaje(nombreDe(b))));
        const bonos = quedan.concat(sel.map(f => ({ mes: f.mes, tipo: 'u:' + f.op.def.id, cantidad: f.op.cantidad, promedio: f.op.tramo ? f.op.tramo.desde : '', nota: f.est ? 'Deducido con ' + SS.fmtN(f.dias) + ' días de bombeo' : 'Según el recibo' })));
        const nuevos = sel.filter(f => f.op.nueva).map(f => f.op.def).filter((b, i, a) => a.findIndex(x => x.id === b.id) === i);
        const cambios = { misBonos: defs.concat(nuevos), bonos };
        if (cambios.misBonos.length > 10) throw new Error('Tenés más de 10 bonos en Mi perfil. Borrá alguno que no uses y probá de nuevo.');
        const pf = await SS.api('guardarPerfil', cambios);
        SS.D().perfil = Object.assign({}, SS.D().perfil, pf && pf.misBonos ? pf : cambios); SS.guardarDatos();
        SS.toast(sel.length ? sel.length + (sel.length === 1 ? ' bono completado' : ' bonos completados') : 'Tablas guardadas');
        history.replaceState(null, '', '#bonos'); SS.ir();
      });
    });
  };
})();
